import { signal } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { NOTES_DB } from './notes-db.config';
import { readNotes } from './training-notes';
import type { NotesData, RunHistory, TrainingNote } from './training-notes';

type Access = 'owner' | 'tester';
type Account = { id: string; email: string };
type Snapshot = Pick<RunHistory, 'direction' | 'status' | 'steps'>;
type Row = {
  id: string; run_id: string; author_id: string; created_at: string;
  step: number | null; body: string; history: Snapshot; revision: number;
};
const TABLE = 'bzf_shared_notes';
const MEMBERS = 'bzf_note_members';
const empty = () => readNotes(null);
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(NOTES_DB.url.trim())
  && /^sb_publishable_[A-Za-z0-9_-]+$/.test(NOTES_DB.publishableKey.trim());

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

export class SharedNotes {
  readonly configured = configured;
  readonly invalidConfig = !configured && !!(NOTES_DB.url || NOTES_DB.publishableKey);
  readonly ready = signal(false);
  readonly account = signal<Account | null>(null);
  readonly access = signal<Access | null>(null);
  readonly loading = signal(false);
  readonly board = signal<NotesData>(empty());
  readonly boardError = signal('');
  readonly historyError = signal('');
  private readonly authors = signal(new Map<string, string>());
  private readonly client = configured && typeof window !== 'undefined'
    ? createClient(NOTES_DB.url.trim(), NOTES_DB.publishableKey.trim(), { auth: { detectSessionInUrl: false } }) : null;
  private readonly pending = new Map<string, { owner: string; run: RunHistory }>();
  private readonly stopAuth: (() => void) | undefined;
  private readonly timer: number | undefined;
  private boardOpen = false;
  private boardRequest = 0;
  private boardFlight: number | undefined;
  private accessFlight: { owner: string; result: Promise<Access | null> } | undefined;
  private flushing = false;
  private destroyed = false;

  constructor() {
    if (!this.client) { this.ready.set(true); return; }
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if ((user?.id ?? null) !== (this.account()?.id ?? null)) {
        ++this.boardRequest;
        this.boardFlight = undefined;
        this.board.set(empty());
        this.authors.set(new Map());
        this.accessFlight = undefined;
        this.access.set(null);
        this.boardError.set('');
        this.historyError.set('');
        this.loading.set(false);
        this.account.set(user ? { id: user.id, email: user.email ?? '' } : null);
        // Supabase calls this callback while holding the auth lock; defer all DB calls.
        window.setTimeout(() => {
          if (this.boardOpen) void this.refresh();
          else if (user && this.account()?.id === user.id) {
            // Restore the role even if the user goes straight to a training run.
            void this.loadAccess(user.id).catch(() => { /* Retry when saving or opening the board. */ });
          }
          void this.flush();
        }, 0);
      }
      this.ready.set(true);
    });
    this.stopAuth = () => data.subscription.unsubscribe();
    this.timer = window.setInterval(() => {
      if (this.boardOpen && !document.hidden) void this.refresh();
      void this.flush();
    }, 5000);
  }

  async signIn(email: string, password: string): Promise<void> {
    if (!this.client) throw new Error('no client');
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }

  async register(email: string, password: string): Promise<boolean> {
    if (!this.client) throw new Error('no client');
    const { data, error } = await this.client.auth.signUp({ email: email.trim(), password });
    if (error) throw error;
    return !!data.session;
  }

  async signOut(): Promise<void> {
    if (!this.client) return;
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }

  open(): void { this.boardOpen = true; void this.refresh(); }
  close(): void { this.boardOpen = false; }

  async loadAccess(owner: string): Promise<Access | null> {
    const client = this.client;
    if (!client || this.destroyed || this.account()?.id !== owner) throw new Error('session changed');
    if (this.accessFlight?.owner === owner) return this.accessFlight.result;

    const result: Promise<Access | null> = Promise.resolve().then(async () => {
      const { data, error } = await client.from(MEMBERS).select('access_level').eq('user_id', owner).maybeSingle();
      if (this.destroyed || this.accessFlight?.result !== result || this.account()?.id !== owner) {
        throw new Error('session changed');
      }
      if (error) throw error;
      const role = data?.access_level;
      const access = role === 'owner' || role === 'tester' ? role : null;
      this.access.set(access);
      return access;
    });
    this.accessFlight = { owner, result };
    try { return await result; }
    finally { if (this.accessFlight?.result === result) this.accessFlight = undefined; }
  }

  async refresh(): Promise<void> {
    const client = this.client;
    const uid = this.account()?.id;
    if (!client || !uid || this.destroyed || this.boardFlight !== undefined) return;
    const request = ++this.boardRequest;
    this.boardFlight = request;
    if (!this.access()) this.loading.set(true);
    const current = () => !this.destroyed && this.boardRequest === request && this.account()?.id === uid;
    try {
      const role = await this.loadAccess(uid);
      if (!current()) return;
      if (!role) {
        this.board.set(empty());
        this.authors.set(new Map());
        this.boardError.set('Dieses Konto ist nicht für die gemeinsamen Notizen freigeschaltet.');
        return;
      }
      const rows: Row[] = [];
      const pageSize = 50;
      for (let offset = 0; current(); offset += pageSize) {
        const page = await client.from(TABLE).select('id,run_id,author_id,created_at,step,body,history,revision')
          .order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(offset, offset + pageSize - 1).returns<Row[]>();
        if (!current()) return;
        if (page.error) throw page.error;
        rows.push(...page.data);
        if (page.data.length < pageSize) break;
      }
      if (!current()) return;
      const next = empty();
      const authors = new Map<string, string>();
      const runs = new Map<string, { run: RunHistory; revision: number }>();
      for (const row of rows) {
        if (authors.has(row.id)) continue;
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
      this.boardError.set('');
    } catch {
      if (current()) this.boardError.set('Gemeinsame Notizen konnten nicht geladen werden. Wir versuchen es erneut.');
    } finally {
      if (this.boardFlight === request) {
        this.boardFlight = undefined;
        this.loading.set(false);
      }
    }
  }

  canDelete(id: string): boolean {
    return this.access() === 'owner' || (!!this.access() && this.account()?.id === this.authors().get(id));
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

  async remove(id: string): Promise<void> {
    if (!this.client || !this.account() || !this.canDelete(id)) throw new Error('no access');
    const { data, error } = await this.client.from(TABLE).delete().eq('id', id).select('id');
    if (error || !data?.length) throw error ?? new Error('not deleted');
    this.refreshAfterWrite();
  }

  keepHistory(run: RunHistory, owner: string): void {
    this.pending.set(`${owner}:${run.id}`, { owner, run });
    void this.flush();
  }

  destroy(): void {
    this.destroyed = true;
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.stopAuth?.();
  }

  private async insert(rows: ReturnType<typeof insertRow>[], owner: string): Promise<void> {
    if (!this.client || this.account()?.id !== owner) throw new Error('session changed');
    // Include the expected author so RLS fails closed if a different session took over in another tab.
    const { error } = await this.client.from(TABLE)
      .upsert(rows.map(row => ({ ...row, author_id: owner })), { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
  }

  private refreshAfterWrite(): void {
    ++this.boardRequest;
    this.boardFlight = undefined;
    if (this.boardOpen) void this.refresh();
  }

  private async flush(): Promise<void> {
    const client = this.client;
    const uid = this.account()?.id;
    if (!client || !uid || this.flushing || this.destroyed) return;
    this.flushing = true;
    try {
      while (!this.destroyed && this.account()?.id === uid) {
        const entry = [...this.pending].find(([, job]) => job.owner === uid);
        if (!entry) break;
        const [key, job] = entry;
        const rev = revision(job.run);
        const { error } = await client.from(TABLE).update({ history: snapshot(job.run), revision: rev })
          .eq('run_id', job.run.id).eq('author_id', uid).lt('revision', rev);
        if (error) throw error;
        if (this.pending.get(key) === job) this.pending.delete(key);
        if (this.account()?.id === uid) this.historyError.set('');
      }
    } catch {
      if (this.account()?.id === uid) {
        this.historyError.set('Der gemeinsame Funkverlauf konnte noch nicht aktualisiert werden. Lass die Seite für den nächsten Versuch geöffnet.');
      }
    } finally { this.flushing = false; }
  }
}
