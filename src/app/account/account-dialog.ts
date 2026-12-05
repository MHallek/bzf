import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { ElementRef, OnInit } from '@angular/core';
import { AuthService } from './auth.service';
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

  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  ngOnInit(): void {
    void this.loadProfile();
  }

  protected async loadProfile(): Promise<void> {
    const uid = this.auth.account()?.id;
    if (!uid || this.loading()) return;

    this.loading.set(true);
    this.loadError.set('');

    try {
      const access = await this.auth.loadAccess(uid);
      if (!access) {
        this.loadError.set(
          'Deinem Konto fehlt das Trainerprofil. Bitte den Betreiber, die Einrichtung zu prüfen.',
        );
      }
    } catch {
      this.loadError.set('Dein Profil konnte nicht geladen werden.');
    } finally {
      this.loading.set(false);
    }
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
      if (this.auth.account()?.id === uid) {
        this.error.set('Der Benutzername wurde nicht gespeichert. Bitte erneut versuchen.');
      }
    }
  }
}