import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { AuthService } from './auth.service';
import { validUsername } from './account-profile';

@Component({
  selector: 'app-auth-dialog',
  standalone: true,
  templateUrl: './auth-dialog.html',
  styleUrl: './auth-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthDialog {
  readonly inTraining = input(false);
  readonly recovery = input(false);
  readonly loginAction = input<((email: string, password: string) => Promise<void>) | null>(null);
  readonly closed = output<void>();
  protected readonly auth = inject(AuthService);
  protected readonly mode = signal<'login' | 'register' | 'forgot'>('login');
  protected readonly username = signal('');
  protected readonly emailValue = signal('');
  protected readonly error = signal('');
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');
  private readonly passwordInput = viewChild<ElementRef<HTMLInputElement>>('password');

  readonly backLabel = computed(() => {
    if (this.recovery()) return 'Abbrechen';
    if (this.mode() !== 'login') return 'Zur Anmeldung';
    return this.inTraining() ? 'Zur Übung' : 'Zurück';
  });

  constructor() { afterNextRender(() => this.focusHeading()); }

  focusHeading(): void { this.heading()?.nativeElement.focus(); }

  goBack(): void {
    if (this.auth.busy()) return;
    if (this.recovery()) {
      void this.cancelRecovery();
    } else if (this.mode() !== 'login') {
      this.switchMode('login', this.passwordInput()?.nativeElement);
    } else {
      this.closed.emit();
    }
  }

  protected switchMode(mode: 'login' | 'register' | 'forgot', password?: HTMLInputElement): void {
    if (this.auth.busy()) return;
    if (password) password.value = '';
    this.mode.set(mode);
    this.error.set('');
  }

  protected async submit(event: Event, email: string, password: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (this.auth.busy() || !this.auth.ready() || this.auth.account() || this.mode() === 'forgot') return;
    const mode = this.mode();
    const name = this.username().trim();
    this.error.set('');
    if (mode === 'register' && !validUsername(name)) {
      this.error.set('Verwende einen Benutzernamen mit 2 bis 40 Zeichen.');
      return;
    }
    const value = password.value;
    password.value = '';
    try {
      if (mode === 'login') {
        const loginAction = this.loginAction();
        if (loginAction) await loginAction(email, value);
        else {
          await this.auth.signIn(email, value);
          if (this.auth.account()) this.auth.showNotice('Du bist angemeldet.');
        }
      } else if (mode === 'register') {
        const signedIn = await this.auth.register(email, value, name);
        this.username.set('');
        this.mode.set('login');
        this.auth.showNotice(signedIn ? 'Konto erstellt.' : 'Prüfe dein Postfach auf einen Bestätigungslink.');
      }
    } catch (error) {
      this.error.set(authError(error, mode === 'login'
        ? 'Anmeldung fehlgeschlagen. Prüfe E-Mail, Passwort und Verbindung.'
        : 'Registrierung fehlgeschlagen. Prüfe deine Eingaben und versuche es erneut.'));
    }
  }

  protected async sendReset(event: Event, email: string): Promise<void> {
    event.preventDefault();
    if (this.auth.busy() || !this.auth.ready() || this.auth.account()) return;
    this.error.set('');
    try {
      await this.auth.requestPasswordReset(email);
      this.auth.showNotice('Falls ein Konto existiert, erhältst du einen Link per E-Mail.');
    } catch (error) {
      this.error.set(authError(error, 'Anfrage fehlgeschlagen. Versuche es später erneut.'));
    }
  }

  protected async savePassword(event: Event, password: HTMLInputElement, repeat: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (this.auth.busy() || !this.auth.recovering()) return;
    this.error.set('');
    if (password.value !== repeat.value) {
      this.error.set('Die beiden Passwörter stimmen nicht überein.');
      repeat.focus();
      return;
    }
    try {
      await this.auth.updateRecoveredPassword(password.value);
      password.value = '';
      repeat.value = '';
    } catch (error) {
      this.error.set(authError(error, 'Das Passwort konnte nicht geändert werden. Fordere bei Bedarf einen neuen Link an.'));
    }
  }

  private async cancelRecovery(): Promise<void> {
    if (this.auth.busy()) return;
    try { await this.auth.signOut(); }
    catch { this.error.set('Die Abmeldung ist fehlgeschlagen. Bitte erneut versuchen.'); }
  }
}

function authError(error: unknown, fallback: string): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  const messages: Record<string, string> = {
    email_not_confirmed: 'Bestätige zuerst deine E-Mail-Adresse und melde dich dann erneut an.',
    signup_disabled: 'Die Selbstregistrierung ist deaktiviert. Bitte den Betreiber um ein Konto.',
    weak_password: 'Wähle ein längeres, einzigartiges Passwort.',
    same_password: 'Wähle ein anderes Passwort als dein bisheriges.',
    over_email_send_rate_limit: 'Der E-Mail-Versand ist vorübergehend begrenzt. Versuche es später erneut.',
    over_request_rate_limit: 'Zu viele Anfragen. Warte kurz und versuche es erneut.',
  };
  return typeof code === 'string' && Object.hasOwn(messages, code) ? (messages[code] ?? fallback) : fallback;
}
