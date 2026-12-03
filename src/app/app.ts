import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, effect, inject, Injector, signal, untracked, viewChild,
} from '@angular/core';
import type { ElementRef, OnDestroy } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { Direction, Frame, SimState } from './app.models';
import { advance, frameFor, start, STATIONS } from './simulation.mjs';
import { spokenRadio } from './radio-speech';
import { NOTES_KEY, NOTE_LIMIT, readNotes, removeTrainingNote } from './training-notes';
import type { NotesData, RunHistory } from './training-notes';
import { SharedNotes } from './shared-notes';

type Playback = { message: string; station: string };
type ActiveTurn = { state: SimState; title: string; context: string; playback?: Playback; command: string };
type Turn = (ActiveTurn & ({ kind: 'pilot'; model: string } | { kind: 'listen' }))
  | { kind: 'done'; title: string };
type NoteFocus = { step: number | null; title: string };
type AuthMode = 'login' | 'register';

function authCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code : undefined;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnDestroy {
  readonly turn = signal<Turn | null>(null);
  readonly audio = signal(false);
  readonly revealed = signal(false);
  readonly result = signal({ correct: 0, wrong: 0 });
  readonly problem = signal('');
  readonly notesPanel = signal(false);
  readonly notes = signal<NotesData>(readNotes(null));
  readonly noteFocus = signal<NoteFocus | null>(null);
  readonly noteGate = signal<NoteFocus | null>(null);
  readonly noteGateStatus = signal<'checking' | 'unapproved' | 'error'>('checking');
  readonly noteDraft = signal('');
  readonly noteStatus = signal('');
  readonly notesError = signal('');
  readonly noteLimit = NOTE_LIMIT;
  readonly cloud = new SharedNotes();
  readonly shownNotes = computed(() => this.cloud.account() ? this.cloud.board() : this.notes());
  readonly noteBusy = signal(false);
  readonly boardBusy = signal(false);
  readonly authBusy = signal(false);
  readonly authError = signal('');
  readonly authMessage = signal('');
  readonly authMode = signal<AuthMode>('login');
  private readonly accessRetry = signal(0);
  readonly sharedActionError = signal('');

  private cloudRunOwner: string | null = null;
  private pendingNote: { id: string; text: string; createdAt: string; owner: string } | null = null;

  private run: RunHistory | null = null;
  private idCounter = 0;
  private readonly dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

  private readonly injector = inject(Injector);
  private readonly nextAction = viewChild<ElementRef<HTMLButtonElement>>('nextAction');
  private readonly noteButton = viewChild<ElementRef<HTMLButtonElement>>('noteButton');
  private readonly noteInput = viewChild<ElementRef<HTMLTextAreaElement>>('noteInput');
  private readonly gateHeading = viewChild<ElementRef<HTMLHeadingElement>>('gateHeading');
  private readonly notesButton = viewChild<ElementRef<HTMLButtonElement>>('notesButton');
  private readonly notesHeading = viewChild<ElementRef<HTMLHeadingElement>>('notesHeading');
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.loadNotes();
    effect(onCleanup => {
      const focus = this.noteGate();
      if (!focus || !this.cloud.ready()) return;
      const account = this.cloud.account();
      this.accessRetry();
      if (!account) return;
      let active = true;
      onCleanup(() => { active = false; });
      const isCurrent = () => active && this.noteGate() === focus && this.cloud.account()?.id === account.id;
      this.noteGateStatus.set('checking');
      void untracked(async () => {
        try {
          const access = this.cloud.access() ?? await this.cloud.loadAccess(account.id);
          if (!isCurrent()) return;
          if (access) this.showComposer(focus);
          else this.noteGateStatus.set('unapproved');
        } catch {
          if (isCurrent()) this.noteGateStatus.set('error');
        }
      });
    });
  }

  begin(direction: Direction): void {
    this.clearComposer();
    this.cloudRunOwner = null;
    this.result.set({ correct: 0, wrong: 0 });
    const seed = Math.random().toString(36).slice(2) || Date.now().toString(36);
    this.run = { id: this.newId(), direction, status: 'running', steps: [] };
    this.enter(start({ direction, lang: 'de', mode: 'oral', preset: 'random', seed }));
  }

  reset(): void {
    if (this.noteBusy()) return;
    this.stopSpeech();
    if (this.run?.status === 'running') {
      this.run = { ...this.run, status: 'stopped' };
      this.syncRun();
    }
    this.run = null;
    this.cloudRunOwner = null;
    this.clearComposer();
    this.turn.set(null);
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
      steps[steps.length - 1] = { ...steps[steps.length - 1], rating: correct ? 'correct' : 'wrong' };
      this.run = { ...run, steps };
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
    if (!turn || turn.kind === 'done' || !turn.playback || !this.audio()
      || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.stopSpeech();
    const utterance = new SpeechSynthesisUtterance(spokenRadio(turn.playback.message, 'de'));
    utterance.lang = 'de-DE';
    utterance.rate = 0.94;
    this.currentUtterance = utterance;
    const release = () => {
      if (this.currentUtterance === utterance) this.currentUtterance = null;
    };
    utterance.onend = release;
    utterance.onerror = release;
    window.speechSynthesis.speak(utterance);
  }

  openNotesPanel(): void {
    this.loadNotes();
    this.noteStatus.set('');
    this.notesPanel.set(true);
    this.resetAuthForm();
    this.sharedActionError.set('');
    this.cloud.open();
    this.focusNotesHeading();
  }

  closeNotesPanel(): void {
    this.cloud.close();
    this.notesPanel.set(false);
    afterNextRender(() => this.notesButton()?.nativeElement.focus(), { injector: this.injector });
  }

  switchAuthMode(password: HTMLInputElement): void {
    if (this.authBusy()) return;
    password.value = '';
    this.authMode.update(mode => mode === 'login' ? 'register' : 'login');
    this.authError.set('');
    this.authMessage.set('');
  }

  async submitAuth(event: Event, email: string, password: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (this.authBusy() || !this.cloud.ready() || this.cloud.account()) return;
    const mode = this.authMode();
    const value = password.value;
    password.value = '';
    this.authBusy.set(true);
    this.authError.set('');
    this.authMessage.set('');
    this.noteStatus.set('');
    try {
      if (mode === 'login') {
        await this.cloud.signIn(email, value);
      } else {
        const signedIn = await this.cloud.register(email, value);
        this.authMode.set('login');
        if (!signedIn) {
          this.authMessage.set('Falls du eine Bestätigungs-E-Mail bekommst, öffne den Link und melde dich danach hier an. Für gemeinsame Notizen muss der Betreiber dein Konto freischalten.');
        }
      }
    } catch (error) {
      const code = authCode(error);
      if (code === 'email_not_confirmed') {
        this.authError.set('Bestätige zuerst deine E-Mail-Adresse und melde dich dann erneut an.');
      } else if (code === 'signup_disabled') {
        this.authError.set('Die Selbstregistrierung ist für diesen Trainer deaktiviert. Bitte den Betreiber um ein Konto.');
      } else if (code === 'weak_password') {
        this.authError.set('Dieses Passwort erfüllt die Anforderungen nicht. Wähle ein längeres, einzigartiges Passwort.');
      } else if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
        this.authError.set('Zu viele Anfragen. Warte kurz und versuche es erneut.');
      } else {
        this.authError.set(mode === 'login' ? 'Anmeldung fehlgeschlagen. Prüfe E-Mail, Passwort und Verbindung.'
          : 'Registrierung fehlgeschlagen. Prüfe deine Eingaben und versuche es erneut.');
      }
    } finally { this.authBusy.set(false); }
  }

  private resetAuthForm(): void {
    this.authMode.set('login');
    this.authError.set('');
    this.authMessage.set('');
  }

  async signOut(): Promise<void> {
    if (this.authBusy() || this.boardBusy()) return;
    this.authBusy.set(true);
    this.resetAuthForm();
    this.noteStatus.set('');
    this.sharedActionError.set('');
    try { await this.cloud.signOut(); }
    catch { this.authError.set('Abmelden war nicht möglich. Bitte erneut versuchen.'); }
    finally { this.authBusy.set(false); }
  }

  async importLocalNotes(): Promise<void> {
    const account = this.cloud.account();
    if (!account || !this.cloud.access() || this.boardBusy() || this.authBusy()) return;
    this.boardBusy.set(true);
    this.sharedActionError.set('');
    this.noteStatus.set('');
    try {
      const count = await this.cloud.importLocal(this.notes(), account.id);
      if (this.cloud.account()?.id === account.id) {
        this.noteStatus.set(`${count} lokale Notiz(en) abgeglichen. Die lokalen Kopien bleiben erhalten.`);
      }
    } catch {
      this.sharedActionError.set('Nicht alle lokalen Notizen konnten geteilt werden. Du kannst den Vorgang wiederholen.');
    } finally { this.boardBusy.set(false); }
  }

  openNote(): void {
    const turn = this.turn();
    if (!turn || !this.run || this.noteBusy() || this.authBusy() || this.noteGate()) return;
    if (this.noteFocus()) {
      this.closeNote();
      return;
    }
    this.noteStatus.set('');
    this.notesError.set('');
    const focus = { step: turn.kind === 'done' ? null : this.run.steps.length, title: turn.title };
    if (this.cloud.account() && this.cloud.access()) this.showComposer(focus);
    else this.requestNoteAccess(focus);
  }

  cancelNoteAccess(): void {
    if (this.authBusy()) return;
    this.clearComposer();
    this.focusNoteButton();
  }

  retryNoteAccess(): void { this.accessRetry.update(value => value + 1); }

  private requestNoteAccess(focus: NoteFocus): void {
    this.stopSpeech();
    this.resetAuthForm();
    this.noteFocus.set(null);
    this.noteGateStatus.set('checking');
    this.noteGate.set(focus);
    afterNextRender(() => this.gateHeading()?.nativeElement.focus(), { injector: this.injector });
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
    if (!text || text.length > NOTE_LIMIT || !run || !focus || this.noteBusy() || !this.cloud.ready()) return;
    const account = this.cloud.account();
    if (!account) {
      this.requestNoteAccess(focus);
      return;
    }
    if (!this.pendingNote || this.pendingNote.text !== text || this.pendingNote.owner !== account.id) {
      this.pendingNote = { id: this.newId(), text, createdAt: new Date().toISOString(), owner: account.id };
    }
    const { id, createdAt } = this.pendingNote;
    const note = { id, createdAt, text, runId: run.id, step: focus.step };
    this.noteBusy.set(true);
    this.notesError.set('');
    this.noteStatus.set('');
    try {
      let access = this.cloud.access();
      if (!access) {
        try { access = await this.cloud.loadAccess(account.id); }
        catch {
          this.notesError.set('Die Freigabe konnte nicht geprüft werden. Dein Text bleibt im Feld. Bitte erneut versuchen.');
          return;
        }
      }
      if (!access) {
        this.requestNoteAccess(focus);
        return;
      }
      await this.cloud.save(note, run, account.id);
      this.cloudRunOwner = account.id;
      this.syncRun();
      this.clearComposer();
      this.noteStatus.set('Gemeinsame Notiz gespeichert.');
      this.focusNoteButton();
    } catch {
      this.notesError.set('Die gemeinsame Notiz konnte nicht gespeichert werden. Dein Text bleibt im Feld.');
    } finally { this.noteBusy.set(false); }
  }

  async deleteNote(id: string): Promise<void> {
    if (this.boardBusy() || this.authBusy()) return;
    if (this.cloud.account()) {
      if (!this.cloud.canDelete(id)) return;
      this.boardBusy.set(true);
      this.sharedActionError.set('');
      this.noteStatus.set('');
      try {
        await this.cloud.remove(id);
        this.noteStatus.set('Gemeinsame Notiz abgehakt und gelöscht.');
        this.focusNotesHeading();
      } catch { this.sharedActionError.set('Die gemeinsame Notiz konnte nicht gelöscht werden.'); }
      finally { this.boardBusy.set(false); }
      return;
    }
    if (this.changeNotes(data => removeTrainingNote(data, id), 'Die Notiz konnte nicht gelöscht werden.')) {
      this.noteStatus.set('Notiz abgehakt und gelöscht.');
      this.focusNotesHeading();
    }
  }

  runFor(id: string): RunHistory | undefined { return this.shownNotes().runs.find(run => run.id === id); }

  formatNoteDate(value: string): string { return this.dateFormat.format(new Date(value)); }

  ngOnDestroy(): void { this.stopSpeech(); this.cloud.destroy(); }

  private loadNotes(): void {
    try {
      this.notes.set(readNotes(window.localStorage.getItem(NOTES_KEY)));
      this.notesError.set('');
    } catch {
      this.notesError.set('Die gespeicherten Notizen sind in diesem Browser gerade nicht verfügbar.');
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
    this.noteStatus.set('');
  }

  private focusNoteButton(): void {
    afterNextRender(() => this.noteButton()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
  }

  private focusNotesHeading(): void {
    afterNextRender(() => this.notesHeading()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
  }

  private newId(): string {
    return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++this.idCounter}-${Math.random().toString(36).slice(2)}`;
  }

  private recordTurn(turn: Turn | null): void {
    const run = this.run;
    if (!run) return;
    if (turn && turn.kind !== 'done') {
      this.run = {
        ...run, steps: [...run.steps, {
          title: turn.title, context: turn.context,
          atc: turn.playback?.message ?? '', station: turn.playback?.station ?? '',
          model: turn.kind === 'pilot' ? turn.model : '', rating: null,
        }]
      };
    } else {
      this.run = { ...run, status: turn ? 'completed' : 'stopped' };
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
    if (!next) this.problem.set('Die Simulation konnte nicht fortgesetzt werden. Starte einen neuen Flug.');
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
      const playback = frame.atc ? {
        message: frame.atc,
        station: STATIONS[frame.atcStation ?? state.station],
      } : undefined;

      if (frame.kind === 'radio') {
        const model = frame.model;
        if (!model) return null;
        return {
          kind: 'pilot', state, playback, model, command: 'send',
          title: frame.title,
          context: this.pilotContext(state, frame),
        };
      }

      let command: string;
      if (frame.kind === 'tune') {
        command = 'tune';
      } else {
        // Engine choices are ordered by the normal procedure. A rejected choice
        // never runs (e.g. claiming sight without contact or landing unstably).
        const next = frame.choices?.find(choice => !choice.reject);
        if (!next) return null;
        command = next.id;
        if (next.tx) {
          return {
            kind: 'pilot', state, playback, title: frame.title, command, model: next.tx,
            context: frame.prompt.replace(/^Aus dem Cockpit: /, ''),
          };
        }
        const alreadyHeardAtis = state.node === 'atis' && state.flight.config.direction === 'arrival';
        if (playback && !alreadyHeardAtis) {
          return { kind: 'listen', state, playback, title: frame.title, command, context: '' };
        }
      }
      const nextState = advance(state, command);
      if (nextState === state) return null;
      state = nextState;
    }
    return null;
  }

  private pilotContext(state: SimState, frame: Frame): string {
    const { flight } = state;
    const profile = flight.profile;
    const altitude = state.altitude || flight.altitude;
    switch (state.node) {
      case 'aCall': return 'Du hast die ATIS bereits abgehört und stellst den ersten Funkkontakt zum Turm her.';
      case 'aRequest': return 'Der Turm hat geantwortet. Jetzt folgt deine feste Anflugmeldung.';
      case 'aOutsidePoint':
      case 'aReportPoint':
      case 'aEchoReport':
      case 'dReportFirst':
      case 'dReportLast': return `Du erreichst ${state.position.split(' · ')[0]} auf ${altitude} Fuß.`;
      case 'aIntermediate': return frame.prompt;
      case 'aFinalAgain': return frame.prompt;
      case 'aPlace':
      case 'dCrossSight':
      case 'dOffer': return frame.prompt;
      case 'aFinalReport': return 'Du bist im Endanflug.';
      case 'aPilotGo': return frame.prompt;
      case 'aSvfrRequest': return frame.prompt;
      case 'aGroundCall': return state.position;
      case 'aGroundRequest': return frame.prompt;
      case 'dCall': return `Du rufst Köln Bonn ${STATIONS[state.station]} mit ${flight.callsign}.`;
      case 'dRequest': return `${flight.aircraft} am Vorfeld ${profile.apron} · VFR nach ${profile.place} über ${profile.name}.`;
      case 'dMonitorFIS': return 'Nach dem Frequenzwechsel nur mithören. Langen Information nicht rufen.';
      case 'dCrossCall':
      case 'dReady': return state.position;
      case 'dTakeoff': return frame.title === 'Unverständlicher Funkspruch' ? frame.prompt : state.position.startsWith('Auf Abflugpunkt') ? 'Du stehst auf dem Abflugpunkt.' : '';
      case 'aPattern': return frame.prompt.startsWith('Im Simulator kannst du')
        ? 'Aus deiner Position ist ein stabiler Direktanflug nicht möglich.' : '';
      default: return frame.title === 'Unverständlicher Funkspruch' || !frame.atc ? frame.prompt : '';
    }
  }

  private stopSpeech(): void {
    if (this.currentUtterance && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.currentUtterance = null;
  }

  private focusNextAction(): void {
    afterNextRender(() => this.nextAction()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
  }
}
