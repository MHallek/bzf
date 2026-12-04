import { afterNextRender, ChangeDetectionStrategy, Component, inject, input, output, signal, viewChild } from '@angular/core';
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
  readonly closed = output<void>();
  protected readonly auth = inject(AuthService);
  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly username = signal('');
  protected readonly error = signal('');
  protected readonly status = signal('');
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  constructor() { afterNextRender(() => this.focusHeading()); }

  focusHeading(): void { this.heading()?.nativeElement.focus(); }

  protected switchMode(password: HTMLInputElement): void {
    if (this.auth.busy()) return;
    password.value = '';
    this.mode.update(mode => mode === 'login' ? 'register' : 'login');
    this.error.set('');
    this.status.set('');
  }

  protected async submit(event: Event, email: string, password: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (this.auth.busy() || !this.auth.ready() || this.auth.account()) return;
    const mode = this.mode();
    const name = this.username().trim();
    this.error.set('');
    this.status.set('');
    if (mode === 'register' && !validUsername(name)) {
      this.error.set('Verwende einen Benutzernamen mit 2 bis 40 Zeichen.');
      return;
    }
    const value = password.value;
    password.value = '';
    try {
      if (mode === 'login') await this.auth.signIn(email, value);
      else {
        const signedIn = await this.auth.register(email, value, name);
        this.username.set('');
        this.mode.set('login');
        if (!signedIn) this.status.set('Falls du eine Bestätigungs-E-Mail bekommst, öffne den Link und melde dich danach hier an. Eine gesonderte Freigabe ist nicht nötig.');
      }
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      const messages: Record<string, string> = {
        email_not_confirmed: 'Bestätige zuerst deine E-Mail-Adresse und melde dich dann erneut an.',
        signup_disabled: 'Die Selbstregistrierung ist deaktiviert. Bitte den Betreiber um ein Konto.',
        weak_password: 'Wähle ein längeres, einzigartiges Passwort.',
        over_email_send_rate_limit: 'Der E-Mail-Versand ist vorübergehend begrenzt. Versuche es später erneut.',
        over_request_rate_limit: 'Zu viele Anfragen. Warte kurz und versuche es erneut.',
      };
      const fallback = mode === 'login' ? 'Anmeldung fehlgeschlagen. Prüfe E-Mail, Passwort und Verbindung.'
        : 'Registrierung fehlgeschlagen. Prüfe deine Eingaben und versuche es erneut.';
      this.error.set(typeof code === 'string' && Object.hasOwn(messages, code) ? (messages[code] ?? fallback) : fallback);
    }
  }
}
