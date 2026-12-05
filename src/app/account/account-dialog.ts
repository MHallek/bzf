import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, output, signal, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { accountSecurityError, AuthService, normalizedEmail } from './auth.service';
import { validUsername } from './account-profile';

@Component({
  selector: 'app-account-dialog',
  standalone: true,
  templateUrl: './account-dialog.html',
  styleUrl: './account-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountDialog implements OnInit {
  readonly closed = output<void>();
  readonly saved = output<void>();
  protected readonly auth = inject(AuthService);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly error = signal('');
  protected readonly status = signal('');
  protected readonly securityError = signal('');
  private readonly otherSecurityStatus = signal('');
  private readonly emailRequestedFrom = signal<{ uid: string; email: string } | null>(null);
  protected readonly emailRequested = computed(() => {
    const from = this.emailRequestedFrom();
    const account = this.auth.account();
    return !!from && !!account && from.uid === account.id && from.email === account.email;
  });
  protected readonly securityStatus = computed(() => this.otherSecurityStatus()
    || (this.emailRequested() ? 'Bestätige den Link in deinem neuen Postfach. Bis dahin gilt deine bisherige Login-Adresse.' : ''));
  protected readonly passwordRequested = signal(false);
  protected readonly deleteError = signal('');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus());
    if (typeof window !== 'undefined') {
      const timer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void this.auth.syncAccountEmail();
      }, 30_000);
      inject(DestroyRef).onDestroy(() => window.clearInterval(timer));
    }
  }
  ngOnInit(): void {
    void this.auth.syncAccountEmail();
    void this.loadProfile();
  }

  protected async submitEmail(event: Event, input: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (await this.requestEmail(input.value)) input.value = '';
  }

  private async requestEmail(draft: string): Promise<boolean> {
    const account = this.auth.account();
    if (!account || this.auth.busy() || this.emailRequested()) return false;
    const uid = account.id;
    this.securityError.set('');
    this.otherSecurityStatus.set('');
    const email = normalizedEmail(draft);
    if (!email) {
      this.securityError.set('Gib eine gültige neue E-Mail-Adresse ein.');
      return false;
    }
    try {
      await this.auth.requestOwnEmailChange(uid, email);
      if (this.auth.account()?.id !== uid) return false;
      this.emailRequestedFrom.set({ uid, email: account.email });
      return true;
    } catch (error) {
      if (this.auth.account()?.id === uid) this.securityError.set(accountSecurityError(error, 'Die Bestätigungsmail konnte nicht angefordert werden.'));
      return false;
    }
  }

  protected async sendPasswordLink(): Promise<void> {
    const uid = this.auth.account()?.id;
    if (!uid || this.auth.busy() || this.passwordRequested()) return;
    this.securityError.set('');
    this.otherSecurityStatus.set('');
    try {
      await this.auth.requestOwnPasswordChange(uid);
      if (this.auth.account()?.id === uid) {
        this.passwordRequested.set(true);
        this.otherSecurityStatus.set('Öffne den Link in deiner E-Mail, um ein neues Passwort zu setzen.');
      }
    } catch (error) {
      if (this.auth.account()?.id === uid) this.securityError.set(accountSecurityError(error, 'Der Passwort-Link konnte nicht angefordert werden.'));
    }
  }

  protected openDeleteDialog(password: HTMLInputElement): void {
    if (this.auth.busy() || this.auth.access() === 'owner') return;
    const dialog = this.deleteDialog()?.nativeElement;
    if (!dialog || dialog.open) return;
    password.value = '';
    this.deleteError.set('');
    dialog.showModal();
  }

  protected closeDeleteDialog(): void {
    if (!this.auth.busy()) this.deleteDialog()?.nativeElement.close();
  }

  protected preventDeleteCancel(event: Event): void {
    if (this.auth.busy()) event.preventDefault();
  }

  protected async deleteAccount(event: Event, input: HTMLInputElement): Promise<void> {
    event.preventDefault();
    const uid = this.auth.account()?.id;
    const password = input.value;
    if (!uid || !password || this.auth.busy()) return;
    input.value = '';
    this.deleteError.set('');
    try {
      await this.auth.deleteOwnAccount(uid, password);
      if (this.auth.account()?.id === uid) this.closeDeleteDialog();
    } catch (error) {
      if (this.auth.account()?.id === uid) {
        this.deleteError.set(accountSecurityError(error, 'Das Konto konnte nicht gelöscht werden. Versuche es erneut.'));
        input.focus();
      }
    }
  }

  protected async loadProfile(): Promise<void> {
    const uid = this.auth.account()?.id;
    if (!uid || this.loading()) return;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const access = await this.auth.loadAccess(uid);
      if (!access) this.loadError.set('Deinem Konto fehlt das Trainerprofil. Bitte den Betreiber, die Einrichtung zu prüfen.');
    } catch {
      this.loadError.set('Dein Profil konnte nicht geladen werden.');
    } finally { this.loading.set(false); }
  }

  protected async save(event: Event, draft: string): Promise<void> {
    event.preventDefault();
    const uid = this.auth.account()?.id;
    if (!uid || !this.auth.access() || this.auth.busy()) return;
    this.error.set('');
    this.status.set('');
    const name = draft.trim();
    if (!validUsername(name)) {
      this.error.set('Verwende einen Benutzernamen mit 2 bis 40 Zeichen.');
      return;
    }
    try {
      await this.auth.changeName(name, uid);
      if (this.auth.account()?.id === uid) {
        this.status.set('Benutzername gespeichert.');
        this.saved.emit();
      }
    } catch {
      if (this.auth.account()?.id === uid) this.error.set('Der Benutzername wurde nicht gespeichert. Bitte erneut versuchen.');
    }
  }
}
