import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { AuthService } from '../account/auth.service';
import { isAdminRole, PROFILE_TABLE } from '../account/account-profile';
import type { AccountRole, BzfProfile } from '../account/account-profile';
import { readNotes } from './training-notes';
import type { NotesData, RunHistory, TrainingNote } from './training-notes';
import type { PracticeEvent } from '../progress/progress-metrics';

export type DashboardScope = 'mine' | 'admin';
type Snapshot = Pick<RunHistory, 'direction' | 'status' | 'steps'>;
type Row = {
  id: string; run_id: string; author_id: string; created_at: string;
  step: number | null; body: string; history: Snapshot; revision: number;
};
const TABLE = 'bzf_shared_notes';
const EVENTS = 'bzf_training_events';
const queueKey = (uid: string) => `bzf-trainer.progress-outbox.v1.${uid}`;
const eventKey = (event: PracticeEvent) => `${event.run_id}:${event.event_no}`;

function readQueued(uid: string): PracticeEvent[] {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(queueKey(uid)) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter((x): x is PracticeEvent => x && x.user_id === uid
      && typeof x.run_id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x.run_id)
      && (x.direction === 'arrival' || x.direction === 'departure')
      && ((x.outcome === 'complete' && x.event_no === 0)
        || ((x.outcome === 'correct' || x.outcome === 'wrong') && Number.isInteger(x.event_no)
          && x.event_no >= 1 && x.event_no <= 350))
      && typeof x.occurred_at === 'string' && Number.isFinite(Date.parse(x.occurred_at)));
  } catch { return []; }
}

function writeQueued(uid: string, events: Iterable<PracticeEvent>): void {
  try {
    const data = [...events];
    if (data.length) window.localStorage.setItem(queueKey(uid), JSON.stringify(data));
    else window.localStorage.removeItem(queueKey(uid));
  } catch { /* Keep the in-memory queue if the browser blocks storage. */ }
}

async function readPages<T>(request: (from: number, to: number) => PromiseLike<{
  data: T[] | null; error: unknown;
}>, current: () => boolean, size: number): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; current(); offset += size) {
    const page = await request(offset, offset + size - 1);
    if (page.error) throw page.error;
    if (!page.data) throw new Error('missing data');
    rows.push(...page.data);
    if (page.data.length < size) break;
  }
  return rows;
}
const empty = () => readNotes(null);
function revision(run: RunHistory): number {
  return run.steps.length * 3 + (run.steps.at(-1)?.rating ? 1 : 0) + (run.status === 'running' ? 0 : 2);
}
function snapshot(run: RunHistory): Snapshot {
  return { direction: run.direction, status: run.status, steps: run.steps };
}
function insertRow(note: TrainingNote, run: RunHistory) {
  return {
    id: note.id, run_id: run.id, body: note.text, step: note.step, created_at: note.createdAt,
    history: snapshot(run), revision: revision(run),
  };
}

@Injectable({ providedIn: 'root' })
export class SharedNotes implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly client = this.auth.client;
  readonly profiles = signal<BzfProfile[]>([]);
  readonly events = signal<PracticeEvent[]>([]);
  readonly loadedAt = signal<number | null>(null);
  readonly progressWriteError = signal('');
  readonly progressPending = signal(0);
  private readonly progressQueue = new Map<string, Map<string, PracticeEvent>>();
  private progressFlight: Promise<void> | null = null;
  readonly loading = signal(false);
  readonly board = signal<NotesData>(empty());
  readonly boardError = signal('');
  readonly historyError = signal('');
  private readonly authors = signal(new Map<string, string>());
  private readonly pending = new Map<string, { owner: string; run: RunHistory }>();
  private readonly stopAuth: (() => void) | undefined;
  private readonly timer: number | undefined;
  private loadedRole: AccountRole | null = null;
  private boardScope: DashboardScope | null = null;
  private boardRequest = 0;
  private boardFlight: number | undefined;
  private flushing = false;
  private destroyed = false;

  constructor() {
    if (!this.client) return;
    const syncAccount = (uid?: string) => {
      this.resetBoard();
      const local = uid ? this.pendingEvents(uid) : null;
      this.progressPending.set(local?.size ?? 0);
      this.progressWriteError.set('');
      this.historyError.set('');
      window.setTimeout(() => {
        if (this.destroyed || this.auth.account()?.id !== uid) return;
        if (this.boardScope) void this.refresh();
        void this.flush();
        void this.flushProgress();
      }, 0);
    };
    this.stopAuth = this.auth.onAccountChange(account => syncAccount(account?.id));
    if (this.auth.account()) syncAccount(this.auth.account()?.id);
    this.timer = window.setInterval(() => {
      const uid = this.auth.account()?.id;
      if (this.boardScope && !document.hidden) void this.refresh();
      else if (uid && this.auth.trainingBlocked() && !document.hidden) {
        void this.auth.loadAccess(uid).catch(() => { /* The next refresh can retry. */ });
      }
      void this.flush();
      void this.flushProgress();
    }, 10000);
  }

  async syncBeforeLogout(): Promise<void> {
    if (!this.client || !this.progressPending()) return;
    await Promise.race([this.flushProgress(), new Promise<void>(resolve => window.setTimeout(resolve, 1500))]);
  }

  profileUpdated(): void { this.refreshAfterWrite(); }

  open(scope: DashboardScope): void {
    if (this.boardScope !== scope) this.resetBoard();
    this.boardScope = scope;
    void this.refresh();
  }

  close(): void {
    this.boardScope = null;
    this.resetBoard();
  }

  private resetBoard(): void {
    ++this.boardRequest;
    this.boardFlight = undefined;
    this.board.set(empty());
    this.authors.set(new Map());
    this.profiles.set([]);
    this.events.set([]);
    this.loadedRole = null;
    this.loadedAt.set(null);
    this.boardError.set('');
    this.loading.set(false);
  }

  async refresh(): Promise<void> {
    const client = this.client;
    const uid = this.auth.account()?.id;
    const scope = this.boardScope;
    if (!client || !uid || !scope || this.destroyed || this.boardFlight !== undefined) return;
    const request = ++this.boardRequest;
    this.boardFlight = request;
    if (this.loadedAt() === null) this.loading.set(true);
    const current = () => !this.destroyed && this.boardRequest === request && this.auth.account()?.id === uid;
    try {
      const role = await this.auth.loadAccess(uid);
      if (!current()) return;
      if (!role || (scope === 'admin' && !isAdminRole(role))) {
        this.resetBoard();
        if (!this.auth.trainingBlocked()) {
          this.boardError.set(role ? 'Dieses Konto hat keine Admin-Berechtigung.'
            : 'Für dieses Konto ist kein Trainerprofil verfügbar. Prüfe die SQL-Migration.');
        }
        return;
      }
      if (this.loadedRole !== null && this.loadedRole !== role) {
        this.resetBoard();
        void this.refresh();
        return;
      }
      const [rows, events, profiles] = await Promise.all([
        readPages<Row>((from, to) => {
          let query = client.from(TABLE).select('id,run_id,author_id,created_at,step,body,history,revision');
          if (scope === 'mine') query = query.eq('author_id', uid);
          return query.order('created_at', { ascending: false }).order('id', { ascending: false })
            .range(from, to).returns<Row[]>();
        }, current, 50),
        readPages<PracticeEvent>((from, to) => {
          let query = client.from(EVENTS).select('user_id,run_id,event_no,direction,outcome,occurred_at');
          if (scope === 'mine') query = query.eq('user_id', uid);
          return query.order('user_id').order('run_id').order('event_no')
            .range(from, to).returns<PracticeEvent[]>();
        }, current, 200),
        isAdminRole(role) ? readPages<BzfProfile>((from, to) => {
          let query = client.from(PROFILE_TABLE).select('user_id,access_level,display_name,color_slot,training_enabled');
          if (scope === 'mine') query = query.eq('user_id', uid);
          return query.order('user_id').range(from, to).returns<BzfProfile[]>();
        }, current, 100) : Promise.resolve([]),
      ]);
      if (!current()) return;
      const visibleProfiles = role === 'co_admin'
        ? profiles.filter(person => person.user_id === uid || person.access_level === 'member') : profiles;
      const visibleIds = role === 'co_admin'
        ? new Set([uid, ...visibleProfiles.map(person => person.user_id)]) : null;
      const next = empty();
      const authors = new Map<string, string>();
      const runs = new Map<string, { run: RunHistory; revision: number }>();
      for (const row of rows) {
        if (authors.has(row.id) || (visibleIds && !visibleIds.has(row.author_id))) continue;
        try {
          const runId = `${row.author_id}:${row.run_id}`;
          const data = readNotes(JSON.stringify({
            version: 1, runs: [{ ...row.history, id: runId }], notes: [
              { id: row.id, runId, createdAt: row.created_at, step: row.step, text: row.body },
            ]
          }));
          next.notes.push(...data.notes);
          if ((runs.get(runId)?.revision ?? -1) < row.revision) {
            runs.set(runId, { run: data.runs[0], revision: row.revision });
          }
          authors.set(row.id, row.author_id);
        } catch { /* A malformed row never prevents all the other notes from loading. */ }
      }
      this.authors.set(authors);
      this.board.set({ ...next, runs: [...runs.values()].map(entry => entry.run) });
      this.profiles.set(visibleProfiles);
      this.events.set(visibleIds ? events.filter(event => visibleIds.has(event.user_id)) : events);
      this.loadedRole = role;
      this.loadedAt.set(Date.now());
      this.boardError.set('');
    } catch {
      if (current()) this.boardError.set('Dashboard konnte nicht aktualisiert werden. Prüfe die Verbindung und die SQL-Migration.');
    } finally {
      if (this.boardFlight === request) {
        this.boardFlight = undefined;
        this.loading.set(false);
      }
    }
  }

  authorId(id: string): string | undefined { return this.authors().get(id); }

  canDelete(id: string): boolean {
    const role = this.auth.access();
    const author = this.authors().get(id);
    return !!role && !!author && (this.auth.account()?.id === author || role === 'owner'
      || (role === 'co_admin' && this.profiles().some(person => person.user_id === author && person.access_level === 'member')));
  }

  async save(note: TrainingNote, run: RunHistory, owner: string): Promise<void> {
    await this.insert([insertRow(note, run)], owner);
  }

  async importLocal(data: NotesData, owner: string): Promise<number> {
    const byId = new Map(data.runs.map(run => [run.id, run]));
    const rows = data.notes.flatMap(note => {
      const run = byId.get(note.runId);
      return run ? [insertRow(note, run)] : [];
    });
    // Repeating an interrupted import does not duplicate already copied notes.
    for (let i = 0; i < rows.length; i += 10) await this.insert(rows.slice(i, i + 10), owner);
    this.refreshAfterWrite();
    return rows.length;
  }

  async edit(id: string, body: string): Promise<void> {
    if (!this.client || !this.auth.account() || !this.canDelete(id)) throw new Error('no access');
    const { data, error } = await this.client.from(TABLE).update({ body }).eq('id', id).select('id');
    if (error || !data?.length) throw error ?? new Error('not updated');
    this.refreshAfterWrite();
  }

  async remove(id: string): Promise<void> {
    if (!this.client || !this.auth.account() || !this.canDelete(id)) throw new Error('no access');
    const { data, error } = await this.client.from(TABLE).delete().eq('id', id).select('id');
    if (error || !data?.length) throw error ?? new Error('not deleted');
    this.refreshAfterWrite();
  }

  recordProgress(event: PracticeEvent): void {
    const uid = this.auth.account()?.id;
    if (!this.client || !uid || uid !== event.user_id || this.destroyed || this.auth.trainingBlocked()) return;
    const queue = this.pendingEvents(uid);
    queue.set(eventKey(event), event);
    writeQueued(uid, queue.values());
    this.progressPending.set(queue.size);
    void this.flushProgress();
  }

  private pendingEvents(uid: string): Map<string, PracticeEvent> {
    const pending = this.progressQueue.get(uid) ?? new Map<string, PracticeEvent>();
    for (const event of readQueued(uid)) pending.set(eventKey(event), event);
    this.progressQueue.set(uid, pending);
    return pending;
  }

  private flushProgress(): Promise<void> {
    if (this.progressFlight) return this.progressFlight;
    const request = this.drainProgress();
    this.progressFlight = request;
    void request.then(() => { if (this.progressFlight === request) this.progressFlight = null; });
    return request;
  }

  private async drainProgress(): Promise<void> {
    const client = this.client;
    const uid = this.auth.account()?.id;
    if (!client || !uid || this.destroyed) return;
    let wrote = false;
    try {
      while (this.auth.account()?.id === uid && !this.destroyed && !this.auth.trainingBlocked()) {
        const queue = this.pendingEvents(uid);
        const batch = [...queue.values()].slice(0, 60);
        this.progressPending.set(queue.size);
        if (!batch.length) break;
        const { error } = await client.from(EVENTS).upsert(batch, {
          onConflict: 'user_id,run_id,event_no', ignoreDuplicates: true,
        });
        if (error) {
          if (error.code === '42501' && this.auth.account()?.id === uid) await this.auth.loadAccess(uid);
          throw error;
        }
        const latest = this.pendingEvents(uid);
        for (const event of batch) latest.delete(eventKey(event));
        writeQueued(uid, latest.values());
        wrote = true;
      }
      if (this.auth.account()?.id === uid) this.progressWriteError.set('');
    } catch {
      if (this.auth.account()?.id === uid) {
        this.progressWriteError.set('Fortschritt noch nicht synchronisiert. Die App versucht es erneut.');
      }
    } finally {
      if (wrote && this.boardScope && this.auth.account()?.id === uid) this.refreshAfterWrite();
    }
  }

  keepHistory(run: RunHistory, owner: string): void {
    this.pending.set(`${owner}:${run.id}`, { owner, run });
    void this.flush();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.stopAuth?.();
  }

  private async insert(rows: ReturnType<typeof insertRow>[], owner: string): Promise<void> {
    if (!this.client || this.auth.account()?.id !== owner) throw new Error('session changed');
    // Include the expected author so RLS fails closed if a different session took over in another tab.
    const { error } = await this.client.from(TABLE)
      .upsert(rows.map(row => ({ ...row, author_id: owner })), { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
  }

  private refreshAfterWrite(): void {
    ++this.boardRequest;
    this.boardFlight = undefined;
    if (this.boardScope) void this.refresh();
  }

  private async flush(): Promise<void> {
    const client = this.client;
    const uid = this.auth.account()?.id;
    if (!client || !uid || this.flushing || this.destroyed || this.auth.trainingBlocked()) return;
    this.flushing = true;
    try {
      while (!this.destroyed && this.auth.account()?.id === uid && !this.auth.trainingBlocked()) {
        const entry = [...this.pending].find(([, job]) => job.owner === uid);
        if (!entry) break;
        const [key, job] = entry;
        const rev = revision(job.run);
        const { data, error } = await client.from(TABLE).update({ history: snapshot(job.run), revision: rev })
          .eq('run_id', job.run.id).eq('author_id', uid).lt('revision', rev).select('id');
        if (error) throw error;
        if (!data?.length && this.auth.account()?.id === uid) {
          // RLS returns no updated rows during a lock. Keep the pending history for reactivation.
          if (!await this.auth.loadAccess(uid)) break;
        }
        if (this.auth.account()?.id === uid && this.pending.get(key) === job) this.pending.delete(key);
        if (this.auth.account()?.id === uid) this.historyError.set('');
      }
    } catch {
      if (this.auth.account()?.id === uid) {
        this.historyError.set('Der gemeinsame Funkverlauf konnte noch nicht aktualisiert werden. Lass die Seite für den nächsten Versuch geöffnet.');
      }
    } finally { this.flushing = false; }
  }
}
