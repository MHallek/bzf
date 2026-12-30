import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { ElementRef, OnDestroy } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FunctionsHttpError } from '@supabase/supabase-js';
import type { Direction, Frame, Lang, SimState } from './app.models';
import { advance, frameFor, start, STATIONS } from './training/simulation.mjs';
import { spokenRadio } from './training/radio-speech';
import { NOTES_KEY, NOTE_LIMIT, readNotes, removeTrainingNote } from './notes/training-notes';
import type { NotesData, RunHistory } from './notes/training-notes';
import { SharedNotes } from './notes/shared-notes';
import { AuthService } from './account/auth.service';
import { AuthDialog } from './account/auth-dialog';
import { AccountDialog } from './account/account-dialog';
import { AdminUserManagement } from './admin/admin-user-management';
import { AppPresence } from './admin/app-presence';
import { isAdminRole, profileColor } from './account/account-profile';
import type { DashboardScope } from './notes/shared-notes';
import { progressMetrics } from './progress/progress-metrics';
import type { PracticeEvent } from './progress/progress-metrics';
import { ProgressSummary } from './progress/progress-summary';
import { TheoryView } from './theory/theory-view';
import { TranslationView } from './translation/translation-view';

type Playback = { message: string; station: string; lang: Lang };
type ActiveTurn = {
  state: SimState;
  title: string;
  context: string;
  playback?: Playback;
  command: string;
};
type Turn =
  | (ActiveTurn & ({ kind: 'pilot'; model: string } | { kind: 'listen' }))
  | { kind: 'done'; title: string };
type NoteFocus = { step: number | null; title: string };

function takeOwnerEmailConfirmation(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const params = new URLSearchParams(url.hash.slice(1));
  if (!params.has('bzf_email_confirm')) return null;
  const candidate = params.get('bzf_email_confirm') ?? '';
  // This is not a Supabase sign-in link. Keep the proof in memory only.
  params.delete('bzf_email_confirm');
  url.hash = params.toString();
  window.history.replaceState(window.history.state, '', url.href);
  return /^[a-f0-9]{64}$/.test(candidate) ? candidate : null;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NgTemplateOutlet, ProgressSummary, AuthDialog, AccountDialog, AdminUserManagement, TheoryView, TranslationView],
  templateUrl: './app.html',
  styleUrls: ['./app.scss', './progress/progress-dashboard.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnDestroy {
  readonly turn = signal<Turn | null>(null);
  readonly theoryOpen = signal(false);
  readonly translationOpen = signal(false);
  readonly radioLanguage = signal<Lang>('de');
  readonly audio = signal(false);
  readonly revealed = signal(false);
  readonly result = signal({ correct: 0, wrong: 0 });
  readonly problem = signal('');
  readonly panel = signal<DashboardScope | null>(null);
  readonly headerPanel = signal<'auth' | 'account' | null>(null);
  readonly adminFilter = signal('');
  readonly adminView = signal<'progress' | 'users'>('progress');
  readonly adminRefreshRevision = signal(0);
  readonly editingId = signal<string | null>(null);
  readonly editDraft = signal('');
  readonly notes = signal<NotesData>(readNotes(null));
  readonly noteFocus = signal<NoteFocus | null>(null);
  readonly noteGate = signal<NoteFocus | null>(null);
  readonly noteGateStatus = signal<'checking' | 'unapproved' | 'error'>('checking');
  readonly noteDraft = signal('');
  readonly notesError = signal('');
  readonly noteLimit = NOTE_LIMIT;
  readonly emailConfirmation = signal(takeOwnerEmailConfirmation());
  readonly emailConfirmationBusy = signal(false);
  readonly emailConfirmationError = signal('');
  readonly auth = inject(AuthService);
  readonly cloud = inject(SharedNotes);
  readonly presence = inject(AppPresence);
  private readonly logoutBusy = signal(false);
  readonly authBusy = computed(() => this.auth.busy() || this.logoutBusy());
  readonly logoutError = signal('');
  readonly isAdmin = computed(() => isAdminRole(this.auth.access()));
  readonly shownNotes = computed(() => (this.auth.account() ? this.cloud.board() : this.notes()));
  readonly filteredNotes = computed(() => {
    const all = this.shownNotes().notes;
    const uid = this.panel() === 'admin' ? this.adminFilter() : '';
    return uid ? all.filter((note) => this.cloud.authorId(note.id) === uid) : all;
  });
  readonly noteRuns = computed(() => {
    type Note = NotesData['notes'][number];
    const groups = new Map<string, Note[]>();
    const histories = new Map(this.shownNotes().runs.map((run) => [run.id, run] as const));
    const byRecent = (a: Note, b: Note) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    for (const note of [...this.filteredNotes()].sort(byRecent)) {
      const key = note.runId ? `run:${note.runId}` : `note:${note.id}`;
      const group = groups.get(key);
      if (group) group.push(note);
      else groups.set(key, [note]);
    }
    return Array.from(groups, ([key, notes]) => {
      const lastNoteAt = notes[0].createdAt;
      const history = histories.get(notes[0].runId);
      const notesByStep = new Map<number, Note[]>();
      const unassignedNotes: Note[] = [];
      for (const note of [...notes].reverse()) {
        const step = note.step;
        if (
          !history ||
          typeof step !== 'number' ||
          !Number.isInteger(step) ||
          step < 1 ||
          step > history.steps.length
        ) {
          unassignedNotes.push(note);
          continue;
        }
        const entries = notesByStep.get(step);
        if (entries) entries.push(note);
        else notesByStep.set(step, [note]);
      }
      return { key, lastNoteAt, history, notes, notesByStep, unassignedNotes };
    });
  });
  readonly profiles = computed(() =>
    [...this.cloud.profiles()].sort(
      (a, b) => a.display_name.localeCompare(b.display_name, 'de') || a.color_slot - b.color_slot,
    ),
  );
  private readonly profileMap = computed(
    () => new Map(this.profiles().map((profile) => [profile.user_id, profile])),
  );
  readonly metrics = computed(() => {
    const t = this.cloud.loadedAt();
    if (t === null) return null;
    const uid = this.panel() === 'admin' ? this.adminFilter() : '';
    const all = this.cloud.events();
    return progressMetrics(uid ? all.filter((event) => event.user_id === uid) : all, t);
  });
  readonly adminUsers = computed(() => {
    const at = this.cloud.loadedAt();
    if (!this.isAdmin() || this.panel() !== 'admin' || at === null) return [];
    const notes = new Map<string, number>();
    const byUser = new Map<string, PracticeEvent[]>();
    for (const event of this.cloud.events()) {
      const own = byUser.get(event.user_id) ?? [];
      own.push(event);
      byUser.set(event.user_id, own);
    }
    for (const note of this.cloud.board().notes) {
      const id = this.cloud.authorId(note.id);
      if (id) notes.set(id, (notes.get(id) ?? 0) + 1);
    }
    return this.profiles().map((profile) => ({
      profile,
      notes: notes.get(profile.user_id) ?? 0,
      progress: progressMetrics(byUser.get(profile.user_id) ?? [], at),
    }));
  });
  readonly numberFormat = new Intl.NumberFormat('de-DE');
  readonly profileColor = profileColor;
  readonly noteBusy = signal(false);
  readonly boardBusy = signal(false);
  readonly homeBusy = computed(() => this.noteBusy() || this.authBusy() || this.boardBusy());
  private readonly accessRetry = signal(0);
  readonly sharedActionError = signal('');

  private cloudRunOwner: string | null = null;
  private pendingNote: { id: string; text: string; createdAt: string; owner: string } | null = null;

  private run: RunHistory | null = null;
  private readonly practiceCounts = new Map<string, number>();
  private idCounter = 0;
  private readonly dateFormat = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  });

  private readonly injector = inject(Injector);
  private readonly nextAction = viewChild<ElementRef<HTMLButtonElement>>('nextAction');
  private readonly leaveDialog = viewChild<ElementRef<HTMLDialogElement>>('leaveDialog');
  private readonly noteButton = viewChild<ElementRef<HTMLButtonElement>>('noteButton');
  private readonly noteInput = viewChild<ElementRef<HTMLTextAreaElement>>('noteInput');
  private readonly gateHeading = viewChild<ElementRef<HTMLHeadingElement>>('gateHeading');
  private readonly notesButton = viewChild<ElementRef<HTMLButtonElement>>('notesButton');
  private readonly notesHeading = viewChild<ElementRef<HTMLHeadingElement>>('notesHeading');
  private readonly noteLogin = viewChild<AuthDialog>('noteLogin');
  private readonly headerButton = viewChild<ElementRef<HTMLButtonElement>>('headerButton');
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.loadNotes();
    effect(() =>
      this.presence.showAdmin(
        this.panel() === 'admin' && !this.headerPanel() && this.adminView() === 'users',
      ),
    );
    effect(() => {
      const filter = this.adminFilter();
      if (
        this.panel() === 'admin' &&
        filter &&
        this.cloud.loadedAt() !== null &&
        !this.profileMap().has(filter)
      ) {
        this.adminFilter.set('');
      }
    });
    let previousAccount: string | null = null;
    effect(() => {
      const id = this.auth.account()?.id ?? null;
      untracked(() => {
        if (previousAccount && previousAccount !== id) {
          this.clearComposer();
          this.editingId.set(null);
          this.editDraft.set('');
          this.sharedActionError.set('');
          if (this.headerPanel() === 'account') this.closeHeaderPanel();
          if (this.panel() === 'admin') this.openNotesPanel('mine');
        }
        if (id && this.headerPanel() === 'auth') this.closeHeaderPanel();
        previousAccount = id;
      });
    });
    effect((onCleanup) => {
      const focus = this.noteGate();
      if (!focus || !this.auth.ready()) return;
      const account = this.auth.account();
      this.accessRetry();
      if (!account) return;
      let active = true;
      onCleanup(() => {
        active = false;
      });
      const isCurrent = () =>
        active && this.noteGate() === focus && this.auth.account()?.id === account.id;
      this.noteGateStatus.set('checking');
      void untracked(async () => {
        try {
          const access = this.auth.access() ?? (await this.auth.loadAccess(account.id));
          if (!isCurrent()) return;
          if (access) this.showComposer(focus);
          else this.noteGateStatus.set('unapproved');
        } catch {
          if (isCurrent()) this.noteGateStatus.set('error');
        }
      });
    });
  }

  setRadioLanguage(value: string): void {
    if (value === 'de' || value === 'en') this.radioLanguage.set(value);
  }

  begin(direction: Direction): void {
    this.clearComposer();
    this.cloudRunOwner = null;
    this.result.set({ correct: 0, wrong: 0 });
    this.practiceCounts.clear();
    const seed = Math.random().toString(36).slice(2) || Date.now().toString(36);
    this.run = { id: this.newId(), direction, status: 'running', steps: [] };
    const lang = this.radioLanguage();
    this.enter(start({ direction, lang, mode: 'oral', preset: 'random', seed }));
  }

  cancelEmailConfirmation(): void {
    if (this.emailConfirmationBusy() || this.authBusy()) return;
    this.emailConfirmation.set(null);
    this.emailConfirmationError.set('');
  }

  async submitEmailConfirmation(event: Event, input: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (!input.value || this.emailConfirmationBusy() || this.authBusy()) return;
    const password = input.value;
    input.value = '';
    await this.confirmOwnerEmailChange(password);
    if (this.emailConfirmationError() && input.isConnected) input.focus();
  }

  readonly signInForEmailConfirmation = async (email: string, password: string): Promise<void> => {
    await this.auth.signIn(email, password);
    // The login just proved the password. The server still checks the age of that proof.
    await this.confirmOwnerEmailChange();
  };

  private async confirmOwnerEmailChange(password?: string): Promise<void> {
    const client = this.auth.client;
    const token = this.emailConfirmation();
    const uid = this.auth.account()?.id;
    if (
      !client ||
      !token ||
      !uid ||
      this.auth.recovering() ||
      this.emailConfirmationBusy() ||
      this.authBusy()
    )
      return;
    this.emailConfirmationBusy.set(true);
    this.emailConfirmationError.set('');
    try {
      const { data, error } = await client.functions.invoke<{ ok?: boolean }>('bzf-admin-email', {
        body:
          password === undefined
            ? { action: 'confirm', token }
            : { action: 'confirm', token, password },
      });
      if (error || data?.ok !== true) throw error ?? new Error('Email change not confirmed');
      this.emailConfirmation.set(null);
      if (this.auth.account()?.id === uid) {
        this.auth.showNotice('E-Mail geändert');
        this.focusNextAction();
        // Read the live Auth user; do not overwrite a different browser session.
        void this.auth.syncAccountEmail();
      }
    } catch (error) {
      let code: unknown;
      if (error instanceof FunctionsHttpError) {
        try {
          code = (await error.context.json())?.code;
        } catch {
          /* generic fallback below */
        }
      }
      if (this.emailConfirmation() !== token || this.auth.account()?.id !== uid) return;
      if (code === 'wrong_password') {
        this.emailConfirmationError.set('Das Passwort stimmt nicht.');
      } else if (code === 'reauth_required') {
        this.emailConfirmationError.set('Bestätige den Wechsel mit deinem aktuellen Passwort.');
      } else if (code === 'reauth_rate_limit') {
        this.emailConfirmationError.set('Zu viele Versuche. Warte kurz und versuche es erneut.');
      } else if (code === 'session_expired') {
        this.emailConfirmationError.set('Deine Sitzung ist abgelaufen. Melde dich erneut an.');
      } else if (code === 'mfa_required') {
        this.emailConfirmationError.set(
          'Für dieses Konto muss auch der zweite Anmeldefaktor bestätigt sein.',
        );
      } else if (
        code === 'invalid_link' ||
        code === 'email_conflict' ||
        code === 'email_unavailable'
      ) {
        this.emailConfirmationError.set(
          'Der Link gilt für ein anderes Konto, ist nicht mehr gültig oder die Adresse ist nicht mehr verfügbar.',
        );
      } else {
        this.emailConfirmationError.set(
          'Die Bestätigung konnte nicht abgeschlossen werden. Versuche es erneut oder wende dich an den Owner.',
        );
      }
    } finally {
      this.emailConfirmationBusy.set(false);
    }
  }

  openTheory(): void {
    this.theoryOpen.set(true);
  }

  openTranslation(): void {
    this.translationOpen.set(true);
  }

  goHome(): void {
    if (this.emailConfirmation()) {
      this.cancelEmailConfirmation();
      return;
    }
    if (this.homeBusy()) return;
    if (this.run?.status === 'running') {
      const dialog = this.leaveDialog()?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
      return;
    }
    this.returnToHome();
  }

  confirmLeave(): void {
    if (this.homeBusy()) return;
    const dialog = this.leaveDialog()?.nativeElement;
    if (!dialog?.open) return;
    dialog.close();
    this.returnToHome();
  }

  private returnToHome(): void {
    this.theoryOpen.set(false);
    this.translationOpen.set(false);
    this.stopSpeech();
    this.headerPanel.set(null);
    if (this.panel()) this.closeNotesPanel(false);
    if (this.run?.status === 'running') {
      this.run = { ...this.run, status: 'stopped' };
      this.syncRun();
    }
    this.run = null;
    this.cloudRunOwner = null;
    this.clearComposer();
    this.turn.set(null);
    this.result.set({ correct: 0, wrong: 0 });
    this.problem.set('');
    this.revealed.set(false);
    this.focusNextAction();
  }

  show(): void {
    if (this.turn()?.kind !== 'pilot' || this.revealed()) return;
    this.revealed.set(true);
    this.focusNextAction();
  }

  rate(correct: boolean): void {
    const turn = this.turn();
    if (turn?.kind !== 'pilot' || !this.revealed()) return;
    this.result.update(({ correct: right, wrong }) => ({
      correct: right + (correct ? 1 : 0),
      wrong: wrong + (correct ? 0 : 1),
    }));
    const run = this.run;
    if (run && run.steps.length) {
      const steps = [...run.steps];
      steps[steps.length - 1] = {
        ...steps[steps.length - 1],
        rating: correct ? 'correct' : 'wrong',
      };
      this.run = { ...run, steps };
      const uid = this.auth.account()?.id;
      if (uid && !this.auth.trainingBlocked()) {
        this.practiceCounts.set(uid, (this.practiceCounts.get(uid) ?? 0) + 1);
        this.cloud.recordProgress({
          user_id: uid,
          run_id: run.id,
          direction: run.direction,
          event_no: steps.length,
          outcome: correct ? 'correct' : 'wrong',
          occurred_at: new Date().toISOString(),
        });
      }
    }
    // Self-assessment changes the score, never the simulated clearance.
    this.enter(advance(turn.state, turn.command));
  }

  continueListening(): void {
    const turn = this.turn();
    if (turn?.kind === 'listen') this.enter(advance(turn.state, turn.command));
  }

  toggleAudio(): void {
    if (this.audio()) {
      this.audio.set(false);
      this.stopSpeech();
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.audio.set(true);
      this.replay();
    }
  }

  replay(): void {
    const turn = this.turn();
    if (
      !turn ||
      turn.kind === 'done' ||
      !turn.playback ||
      !this.audio() ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    )
      return;
    this.stopSpeech();
    const { lang, message } = turn.playback;
    const utterance = new SpeechSynthesisUtterance(spokenRadio(message, lang));
    utterance.lang = lang === 'en' ? 'en-GB' : 'de-DE';
    utterance.rate = 0.94;
    this.currentUtterance = utterance;
    const release = () => {
      if (this.currentUtterance === utterance) this.currentUtterance = null;
    };
    utterance.onend = release;
    utterance.onerror = release;
    window.speechSynthesis.speak(utterance);
  }

  openNotesPanel(scope: DashboardScope = 'mine'): void {
    if (scope === 'admin' && !this.isAdmin()) return;
    this.loadNotes();
    this.panel.set(scope);
    this.adminFilter.set('');
    this.adminView.set('progress');
    this.editingId.set(null);
    this.editDraft.set('');
    this.sharedActionError.set('');
    this.cloud.open(scope);
    this.focusNotesHeading();
  }

  closeNotesPanel(restoreFocus = true): void {
    this.cloud.close();
    this.panel.set(null);
    this.editingId.set(null);
    this.editDraft.set('');
    if (restoreFocus) {
      afterNextRender(() => this.notesButton()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  setAdminFilter(uid: string): void {
    if (!this.isAdmin() || this.panel() !== 'admin' || (uid && !this.profileMap().has(uid))) return;
    this.adminFilter.set(uid);
    this.editingId.set(null);
    this.editDraft.set('');
  }

  refreshDashboard(): void {
    if (this.panel() === 'admin' && this.isAdmin() && this.adminView() === 'users') {
      this.adminRefreshRevision.update((value) => value + 1);
      this.presence.refreshAdmin();
    }
    void this.cloud.refresh();
  }

  setAdminView(view: 'progress' | 'users'): void {
    if (!this.isAdmin() || this.panel() !== 'admin' || this.adminView() === view) return;
    if (view === 'progress' && this.adminFilter() && !this.profileMap().has(this.adminFilter())) {
      this.setAdminFilter('');
    }
    this.adminView.set(view);
  }

  noteAuthor(id: string): { name: string; color: string } | null {
    if (
      !this.auth.account() ||
      (this.auth.access() !== 'owner' && !(this.isAdmin() && this.panel() === 'admin'))
    )
      return null;
    const uid = this.cloud.authorId(id);
    if (!uid) return null;
    const profile = this.profileMap().get(uid);
    return profile
      ? { name: profile.display_name, color: profileColor(profile.color_slot) }
      : { name: 'Ehemaliges Konto', color: '#a6b4c9' };
  }

  openHeaderPanel(): void {
    if (this.authBusy() || !this.auth.ready()) return;
    if (this.noteGate() && !this.auth.account()) {
      this.focusGateHeading();
      return;
    }
    this.stopSpeech();
    this.logoutError.set('');
    this.headerPanel.set(this.auth.account() ? 'account' : 'auth');
  }

  closeHeaderPanel(): void {
    this.headerPanel.set(null);
    afterNextRender(() => this.headerButton()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  async signOut(): Promise<void> {
    if (this.authBusy() || this.boardBusy() || this.noteBusy()) return;
    this.logoutBusy.set(true);
    this.logoutError.set('');
    this.sharedActionError.set('');
    try {
      await this.cloud.syncBeforeLogout();
      await this.auth.signOut();
      this.auth.showNotice('Abgemeldet.');
    } catch {
      this.logoutError.set('Abmelden war nicht möglich. Bitte erneut versuchen.');
    } finally {
      this.logoutBusy.set(false);
    }
  }

  async importLocalNotes(): Promise<void> {
    const account = this.auth.account();
    if (!account || !this.auth.access() || this.boardBusy() || this.authBusy()) return;
    this.boardBusy.set(true);
    this.sharedActionError.set('');
    try {
      const count = await this.cloud.importLocal(this.notes(), account.id);
      if (this.auth.account()?.id === account.id) {
        this.auth.showNotice(
          `${count} lokale Notiz(en) abgeglichen. Die lokalen Kopien bleiben erhalten.`,
        );
      }
    } catch {
      this.sharedActionError.set(
        'Nicht alle lokalen Notizen konnten übernommen werden. Du kannst den Vorgang wiederholen.',
      );
    } finally {
      this.boardBusy.set(false);
    }
  }

  openNote(): void {
    const turn = this.turn();
    if (!turn || !this.run || this.noteBusy() || this.authBusy() || this.noteGate()) return;
    if (this.noteFocus()) {
      this.closeNote();
      return;
    }
    this.notesError.set('');
    const focus = { step: turn.kind === 'done' ? null : this.run.steps.length, title: turn.title };
    if (this.auth.account() && this.auth.access()) this.showComposer(focus);
    else this.requestNoteAccess(focus);
  }

  cancelNoteAccess(): void {
    if (this.authBusy()) return;
    this.clearComposer();
    this.focusNoteButton();
  }

  retryNoteAccess(): void {
    this.accessRetry.update((value) => value + 1);
  }

  private requestNoteAccess(focus: NoteFocus): void {
    this.stopSpeech();
    this.logoutError.set('');
    this.noteFocus.set(null);
    this.noteGateStatus.set('checking');
    this.noteGate.set(focus);
    this.focusGateHeading();
  }

  private focusGateHeading(): void {
    afterNextRender(
      () => {
        const dialog = this.noteLogin();
        if (dialog) dialog.focusHeading();
        else this.gateHeading()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  private showComposer(focus: NoteFocus): void {
    this.noteGate.set(null);
    this.noteFocus.set(focus);
    afterNextRender(() => this.noteInput()?.nativeElement.focus(), { injector: this.injector });
  }

  closeNote(): void {
    if (this.noteBusy()) return;
    this.clearComposer();
    this.focusNoteButton();
  }

  async saveNote(event?: Event): Promise<void> {
    event?.preventDefault();
    const text = this.noteDraft().trim();
    const focus = this.noteFocus();
    const run = this.run;
    if (
      !text ||
      text.length > NOTE_LIMIT ||
      !run ||
      !focus ||
      this.noteBusy() ||
      !this.auth.ready()
    )
      return;
    const account = this.auth.account();
    if (!account) {
      this.requestNoteAccess(focus);
      return;
    }
    if (
      !this.pendingNote ||
      this.pendingNote.text !== text ||
      this.pendingNote.owner !== account.id
    ) {
      this.pendingNote = {
        id: this.newId(),
        text,
        createdAt: new Date().toISOString(),
        owner: account.id,
      };
    }
    const { id, createdAt } = this.pendingNote;
    const note = { id, createdAt, text, runId: run.id, step: focus.step };
    this.noteBusy.set(true);
    this.notesError.set('');
    try {
      let access;
      try {
        access = await this.auth.loadAccess(account.id);
      } catch {
        this.notesError.set(
          'Die Freigabe konnte nicht geprüft werden. Dein Text bleibt im Feld. Bitte erneut versuchen.',
        );
        return;
      }
      if (!access) {
        this.notesError.set(
          this.auth.trainingBlocked()
            ? 'Der Zugriff auf Notizen ist für dieses Konto gesperrt. Dein Text bleibt im Feld.'
            : 'Für dieses Konto ist kein Trainerprofil verfügbar. Dein Text bleibt im Feld.',
        );
        return;
      }
      await this.cloud.save(note, run, account.id);
      this.cloudRunOwner = account.id;
      this.syncRun();
      this.clearComposer();
      this.auth.showNotice('Notiz gespeichert.');
      this.focusNoteButton();
    } catch {
      this.notesError.set('Die Notiz konnte nicht gespeichert werden. Dein Text bleibt im Feld.');
    } finally {
      this.noteBusy.set(false);
    }
  }

  beginEditNote(id: string, text: string): void {
    if (!this.cloud.canDelete(id) || this.boardBusy()) return;
    this.editingId.set(id);
    this.editDraft.set(text);
    this.sharedActionError.set('');
  }

  cancelEditNote(): void {
    this.editingId.set(null);
    this.editDraft.set('');
  }

  async saveEditedNote(event: Event, id: string): Promise<void> {
    event.preventDefault();
    const body = this.editDraft().trim();
    const uid = this.auth.account()?.id;
    if (
      !uid ||
      this.editingId() !== id ||
      !this.cloud.canDelete(id) ||
      !body ||
      body.length > NOTE_LIMIT ||
      this.boardBusy()
    )
      return;
    this.boardBusy.set(true);
    this.sharedActionError.set('');
    try {
      await this.cloud.edit(id, body);
      if (this.auth.account()?.id === uid && this.editingId() === id) {
        this.cancelEditNote();
        this.auth.showNotice('Notiz aktualisiert.');
      }
    } catch {
      if (this.auth.account()?.id === uid)
        this.sharedActionError.set(
          'Die Änderung wurde nicht gespeichert. Dein Text bleibt im Feld.',
        );
    } finally {
      this.boardBusy.set(false);
    }
  }

  async deleteNote(id: string): Promise<void> {
    if (this.boardBusy() || this.authBusy()) return;
    if (this.auth.account()) {
      if (!this.cloud.canDelete(id)) return;
      this.boardBusy.set(true);
      this.sharedActionError.set('');
      try {
        await this.cloud.remove(id);
        this.auth.showNotice('Notiz gelöscht.');
        this.focusNotesHeading();
      } catch {
        this.sharedActionError.set('Die Notiz konnte nicht gelöscht werden.');
      } finally {
        this.boardBusy.set(false);
      }
      return;
    }
    if (
      this.changeNotes(
        (data) => removeTrainingNote(data, id),
        'Die Notiz konnte nicht gelöscht werden.',
      )
    ) {
      this.auth.showNotice('Notiz gelöscht.');
      this.focusNotesHeading();
    }
  }

  runFor(id: string): RunHistory | undefined {
    return this.shownNotes().runs.find((run) => run.id === id);
  }

  formatNoteDate(value: string | number): string {
    return this.dateFormat.format(new Date(value));
  }

  ngOnDestroy(): void {
    this.stopSpeech();
  }

  private loadNotes(): void {
    try {
      this.notes.set(readNotes(window.localStorage.getItem(NOTES_KEY)));
      this.notesError.set('');
    } catch {
      this.notesError.set(
        'Die gespeicherten Notizen sind in diesem Browser gerade nicht verfügbar.',
      );
    }
  }

  private changeNotes(update: (data: NotesData) => NotesData, error: string): boolean {
    try {
      const storage = window.localStorage;
      const data = readNotes(storage.getItem(NOTES_KEY));
      const next = update(data);
      if (next !== data) storage.setItem(NOTES_KEY, JSON.stringify(next));
      this.notes.set(next);
      this.notesError.set('');
      return true;
    } catch {
      this.notesError.set(error);
      return false;
    }
  }

  private syncRun(): void {
    const run = this.run;
    if (!run) return;
    if (this.cloudRunOwner) this.cloud.keepHistory(run, this.cloudRunOwner);
  }

  private clearComposer(): void {
    this.pendingNote = null;
    this.noteGate.set(null);
    this.noteFocus.set(null);
    this.noteDraft.set('');
  }

  private focusNoteButton(): void {
    afterNextRender(() => this.noteButton()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  private focusNotesHeading(): void {
    afterNextRender(() => this.notesHeading()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  private newId(): string {
    return (
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now()}-${++this.idCounter}-${Math.random().toString(36).slice(2)}`
    );
  }

  private recordTurn(turn: Turn | null): void {
    const run = this.run;
    if (!run) return;
    if (turn && turn.kind !== 'done') {
      this.run = {
        ...run,
        steps: [
          ...run.steps,
          {
            title: turn.title,
            context: turn.context,
            atc: turn.playback?.message ?? '',
            station: turn.playback?.station ?? '',
            model: turn.kind === 'pilot' ? turn.model : '',
            rating: null,
          },
        ],
      };
    } else {
      this.run = { ...run, status: turn ? 'completed' : 'stopped' };
      const uid = this.auth.account()?.id;
      const { correct, wrong } = this.result();
      const rated = correct + wrong;
      if (
        turn &&
        uid &&
        !this.auth.trainingBlocked() &&
        rated > 0 &&
        this.practiceCounts.get(uid) === rated
      ) {
        this.cloud.recordProgress({
          user_id: uid,
          run_id: run.id,
          direction: run.direction,
          event_no: 0,
          outcome: 'complete',
          occurred_at: new Date().toISOString(),
        });
      }
    }
    this.syncRun();
  }

  private enter(state: SimState): void {
    this.stopSpeech();
    this.revealed.set(false);
    this.problem.set('');
    const next = this.nextTurn(state);
    this.turn.set(next);
    this.recordTurn(next);
    if (!next)
      this.problem.set('Die Simulation konnte nicht fortgesetzt werden. Starte einen neuen Flug.');
    this.replay();
    this.focusNextAction();
  }

  private nextTurn(initial: SimState): Turn | null {
    let state = initial;
    // Roll, flight, channel changes and waiting run through the same rules engine.
    // Pause only when there is a radio message to hear or a pilot call to practise.
    for (let transitions = 0; transitions < 100; transitions += 1) {
      const frame = frameFor(state);
      if (frame.kind === 'complete') return { kind: 'done', title: frame.title };
      const station = frame.atcStation ?? state.station;
      const lang: Lang = station === 'ATIS' ? 'en' : state.flight.config.lang;
      const playback: Playback | undefined = frame.atc
        ? {
            message: frame.atc,
            station: lang === 'en' && station === 'TWR' ? 'Tower' :
              lang === 'en' && station === 'GND' ? 'Ground' : STATIONS[station],
            lang,
          }
        : undefined;

      if (frame.kind === 'radio') {
        const model = frame.model;
        if (!model) return null;
        return {
          kind: 'pilot',
          state,
          playback,
          model,
          command: 'send',
          title: frame.title,
          context: this.situationContext(state, frame),
        };
      }

      let command: string;
      if (frame.kind === 'tune') {
        command = 'tune';
      } else {
        // Engine choices are ordered by the normal procedure. A rejected choice
        // never runs (e.g. claiming sight without contact or landing unstably).
        const next = frame.choices?.find((choice) => !choice.reject);
        if (!next) return null;
        command = next.id;
        if (next.tx) {
          return {
            kind: 'pilot',
            state,
            playback,
            title: frame.title,
            command,
            model: next.tx,
            context: this.situationContext(state, frame),
          };
        }
        if (playback) {
          return { kind: 'listen', state, playback, title: frame.title, command, context: '' };
        }
      }
      const nextState = advance(state, command);
      if (nextState === state) return null;
      state = nextState;
    }
    return null;
  }

  private situationContext(state: SimState, frame: Frame): string {
    // Only show facts the pilot would know. Never display the engine's training prompts by default.
    const { flight, node, position, runway } = state;
    const altitude = state.altitude || flight.altitude;
    switch (node) {
      case 'aCall':
      case 'aGroundCall':
      case 'dCall': {
        const station = STATIONS[state.station];
        if (flight.config.lang === 'de') return `Funkstelle: ${station}`;
        const unit = node === 'aCall' ? 'Köln/Bonn Tower' : 'Köln/Bonn Ground';
        return `${unit} · ${position.split(' · ')[0]}`;
      }
      case 'aOutsidePoint':
      case 'aReportPoint':
      case 'aEchoReport':
      case 'dReportFirst':
      case 'dReportLast':
        return `${position.split(' · ')[0]} · ${altitude} ft`;
      case 'statusQuery':
      case 'aGroundRequest':
      case 'dOffer':
      case 'aPlace':
      case 'aSightReport':
      case 'dCrossSight':
      case 'aSvfrRequest':
      case 'dSvfrAsk':
      case 'aTraffic':
      case 'dTraffic':
        return frame.prompt;
      case 'aIntermediate':
      case 'aTurnReport':
      case 'aFinalReport':
        return position;
      case 'aFinalAgain':
      case 'aLater':
        return `${position} · keine Landefreigabe`;
      case 'aPilotGo':
      case 'aLandDecision':
        return 'Anflug instabil';
      case 'aDivert':
        return 'Außerhalb der Kontrollzone · keine Einflugfreigabe';
      case 'aVacatedReport':
      case 'dCrossReport':
      case 'dRejectReport':
        return `Außerhalb der Piste ${frame.runwayChecks?.[0] ?? runway}`;
      case 'dRetaxi':
        return `Aktueller Standort: ${position}`;
      case 'dGroundAtHold':
      case 'dCrossCall':
      case 'dReady':
        return position;
      case 'dRightRequest':
        return 'Nach dem Abheben · Ausflugroute rechts der Pistenachse';
      case 'aPattern':
        return frame.prompt.startsWith('Im Simulator kannst du')
          ? 'Direktanflug aus der aktuellen Lage nicht möglich.'
          : '';
      default:
        return '';
    }
  }

  private stopSpeech(): void {
    if (this.currentUtterance && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.currentUtterance = null;
  }

  private focusNextAction(): void {
    afterNextRender(() => this.nextAction()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
