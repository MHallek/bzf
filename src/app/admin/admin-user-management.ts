import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, Injector,
  input, signal, viewChild,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { isAdminRole, profileColor, validUsername } from '../account/account-profile';
import type { BzfProfile } from '../account/account-profile';
import { AuthService, normalizedEmail } from '../account/auth.service';
import { SharedNotes } from '../notes/shared-notes';
import { AppPresence } from './app-presence';

type Edit = { userId: string; field: 'name' | 'email' };
type EmailRow = {
  user_id: string;
  email: string | null;
  pending_email: string | null;
  change_pending: boolean;
  signup_pending: boolean;
};

const EMAIL_ERRORS: ReadonlyMap<string, string> = new Map([
  ['email_conflict', 'Die Login-Adresse wurde geändert. Prüfe die aktuelle Adresse.'],
  ['email_unavailable', 'Diese E-Mail-Adresse ist nicht verfügbar.'],
  ['change_pending', 'Für dieses Konto läuft bereits ein E-Mail-Wechsel. Warte auf die Bestätigung oder bis der Link abläuft.'],
  ['role_protected', 'Für dieses Konto darfst du keine neue Login-Adresse eintragen.'],
  ['email_not_confirmed', 'Die bisherige Login-Adresse muss zuerst bestätigt werden.'],
  ['retry_later', 'Es wurde gerade eine Änderung angefragt. Warte kurz und lade die Tabelle neu.'],
  ['mail_not_configured', 'Der Brevo-Versand für diese Supabase-Funktion ist noch nicht eingerichtet.'],
  ['smtp_failed', 'Brevo hat die Bestätigungsmail nicht angenommen. Prüfe die Brevo-Protokolle.'],
  ['session_expired', 'Deine Sitzung ist abgelaufen. Melde dich erneut an.'],
  ['mfa_required', 'Für diese Änderung muss auch dein zweiter Anmeldefaktor bestätigt sein.'],
  ['invalid_email', 'Gib eine gültige neue E-Mail-Adresse ein.'],
]);

async function emailChangeError(error: unknown): Promise<string> {
  if (!(error instanceof FunctionsHttpError)) return '';
  try {
    const value: unknown = await error.context.json();
    return value !== null && typeof value === 'object' && 'code' in value && typeof value.code === 'string'
      ? value.code : '';
  } catch { return ''; }
}

type Action = 'block' | 'restore' | 'delete' | 'promote' | 'demote';
type Confirmation = { userId: string; name: string; action: Action };
type EmailConfirmation = { userId: string; email: string; oldEmail: string };

const ACTION_LABELS: Record<Action, [title: string, confirm: string, done: string]> = {
  block: ['Zugriff sperren?', 'Zugriff sperren', 'Zugriff gesperrt.'],
  restore: ['Zugriff freigeben?', 'Zugriff freigeben', 'Zugriff freigegeben.'],
  delete: ['Nutzer löschen?', 'Endgültig löschen', 'Nutzer gelöscht.'],
  promote: ['Zum Admin machen?', 'Zum Admin machen', 'Admin-Rechte erteilt.'],
  demote: ['Admin-Rechte entziehen?', 'Admin-Rechte entziehen', 'Admin-Rechte entzogen.'],
};

function isEmailRow(value: unknown): value is EmailRow {
  return typeof value === 'object' && value !== null
    && 'user_id' in value && typeof value.user_id === 'string'
    && 'email' in value && (value.email === null || typeof value.email === 'string')
    && 'pending_email' in value && (value.pending_email === null || typeof value.pending_email === 'string')
    && 'change_pending' in value && typeof value.change_pending === 'boolean'
    && 'signup_pending' in value && typeof value.signup_pending === 'boolean';
}

function isRoleAction(action: Action): action is 'promote' | 'demote' {
  return action === 'promote' || action === 'demote';
}

@Component({
  selector: 'app-admin-user-management',
  standalone: true,
  templateUrl: './admin-user-management.html',
  styleUrl: './admin-user-management.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUserManagement {
  readonly profiles = input.required<readonly BzfProfile[]>();
  readonly refreshRevision = input(0);

  private readonly profileIds = computed(() => this.profiles().map(person => person.user_id).sort().join(','));
  private readonly auth = inject(AuthService);
  private readonly cloud = inject(SharedNotes);
  protected readonly presence = inject(AppPresence);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('confirmationDialog');
  private readonly cellInput = viewChild<ElementRef<HTMLInputElement>>('cellInput');
  private readonly managementHeading = viewChild<ElementRef<HTMLHeadingElement>>('managementHeading');
  private readonly date = new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin',
  });
  private actionTrigger: HTMLButtonElement | undefined;
  private destroyed = false;
  private emailScope = '';
  private mailToastTimer?: ReturnType<typeof setTimeout>;

  protected readonly profileColor = profileColor;
  protected readonly actionLabels = ACTION_LABELS;
  protected readonly editing = signal<Edit | null>(null);
  protected readonly emails = signal(new Map<string, EmailRow>());
  protected readonly emailLoading = signal(true);
  protected readonly emailLoadError = signal(false);
  protected readonly emailRevision = signal(0);
  protected readonly busy = signal(false);
  protected readonly status = signal('');
  protected readonly mailToast = signal('');
  protected readonly cellError = signal('');
  protected readonly confirmation = signal<Confirmation | null>(null);
  protected readonly emailConfirmation = signal<EmailConfirmation | null>(null);
  protected readonly actionError = signal('');

  constructor() {
    const refreshIfVisible = () => {
      const actor = this.auth.account()?.id;
      if (!this.destroyed && document.visibilityState === 'visible' && actor && this.isAdmin(actor)
        && !this.emailLoading() && !this.busy()) this.reloadEmails();
    };
    let timer: number | undefined;
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.addEventListener('focus', refreshIfVisible);
      document.addEventListener('visibilitychange', refreshIfVisible);
      timer = window.setInterval(refreshIfVisible, 30_000);
    }
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.mailToastTimer);
      if (timer !== undefined) {
        window.clearInterval(timer);
        window.removeEventListener('focus', refreshIfVisible);
        document.removeEventListener('visibilitychange', refreshIfVisible);
      }
    });
    effect(onCleanup => {
      const role = this.auth.access();
      const uid = this.auth.account()?.id;
      const client = this.auth.client;
      const revision = this.emailRevision();
      const refresh = this.refreshRevision();
      const ids = this.profileIds();
      if (!uid || !client || !isAdminRole(role) || this.auth.recovering()) {
        this.emailScope = '';
        this.emails.set(new Map());
        this.emailLoading.set(false);
        return;
      }
      const scope = `${uid}:${role}`;
      if (this.emailScope !== scope) {
        this.emailScope = scope;
        this.emails.set(new Map());
        this.emailLoadError.set(false);
      }
      let active = true;
      const current = () => active && this.auth.account()?.id === uid && this.auth.access() === role
        && !this.auth.recovering() && this.emailRevision() === revision
        && this.refreshRevision() === refresh && this.profileIds() === ids;
      onCleanup(() => { active = false; });
      this.emailLoading.set(true);
      const load = async () => {
        const rows = new Map<string, EmailRow>();
        try {
          const size = 100;
          for (let from = 0; current(); from += size) {
            const { data, error } = await client.rpc('bzf_admin_email_change_overview_v2')
              .order('user_id').range(from, from + size - 1);
            if (error) throw error;
            const page: unknown = data;
            if (!current()) return;
            if (!Array.isArray(page) || !page.every(isEmailRow)) {
              throw new Error('Unexpected email response');
            }
            for (const item of page) rows.set(item.user_id, item);
            if (page.length < size) break;
          }
          if (current()) {
            this.emails.set(rows);
            this.emailLoadError.set(false);
          }
        } catch {
          if (current()) this.emailLoadError.set(true);
        } finally {
          if (current()) this.emailLoading.set(false);
        }
      };
      void load();
    });
  }

  private reloadEmails(): void { this.emailRevision.update(n => n + 1); }

  private showMailToast(): void {
    clearTimeout(this.mailToastTimer);
    this.mailToast.set('Bestätigungsmail an die neue Adresse gesendet.');
    this.mailToastTimer = setTimeout(() => this.mailToast.set(''), 3000);
  }

  protected formatDate(iso: string): string {
    const timestamp = Date.parse(iso);
    return Number.isFinite(timestamp) ? this.date.format(timestamp) : '—';
  }

  private isAdmin(actor: string): boolean {
    return this.auth.account()?.id === actor && isAdminRole(this.auth.access()) && !this.auth.recovering();
  }

  private editable(userId: string, actor: string | undefined): BzfProfile | undefined {
    if (!actor || !this.isAdmin(actor) || actor === userId) return undefined;
    return this.profiles().find(profile => profile.user_id === userId && (profile.access_level === 'member'
      || (profile.access_level === 'co_admin' && this.auth.access() === 'owner')));
  }

  protected canEdit(userId: string): boolean {
    return !!this.editable(userId, this.auth.account()?.id);
  }

  protected canEditEmail(userId: string): boolean {
    const email = this.emails().get(userId);
    return !this.emailLoadError() && !!email?.email && !email.signup_pending
      && this.editable(userId, this.auth.account()?.id)?.access_level === 'member';
  }

  protected roleActionFor(profile: BzfProfile): 'promote' | 'demote' | null {
    const actor = this.auth.account()?.id;
    if (!actor || actor === profile.user_id || this.auth.access() !== 'owner' || this.auth.recovering()) return null;
    if (profile.access_level === 'member') return 'promote';
    if (profile.access_level === 'co_admin') return 'demote';
    return null;
  }

  protected isEditing(userId: string, field: Edit['field']): boolean {
    const edit = this.editing();
    return edit?.userId === userId && edit.field === field;
  }

  protected beginEdit(userId: string, field: Edit['field']): void {
    if (this.busy() || this.confirmation() || this.emailConfirmation() || this.editing() || !this.canEdit(userId)
      || (field === 'email' && !this.canEditEmail(userId))) return;
    this.cellError.set('');
    this.status.set('');
    this.editing.set({ userId, field });
    afterNextRender(() => {
      const input = this.cellInput()?.nativeElement;
      if (this.isEditing(userId, field) && input) { input.focus(); input.select(); }
    }, { injector: this.injector });
  }

  private restoreCellFocus(userId: string, field: Edit['field']): void {
    const heading = this.managementHeading()?.nativeElement;
    afterNextRender(() => {
      const root = heading?.closest('section');
      const button = Array.from(root?.querySelectorAll<HTMLButtonElement>('button[data-edit-id]') ?? [])
        .find(element => element.dataset['editId'] === `${userId}:${field}`);
      if (button?.isConnected) button.focus();
      else if (heading?.isConnected) heading.focus();
    }, { injector: this.injector });
  }

  protected cancelEdit(event: Event, userId: string, field: Edit['field']): void {
    if (!this.isEditing(userId, field)) return;
    event.preventDefault();
    this.editing.set(null);
    this.restoreCellFocus(userId, field);
  }

  protected async saveCell(userId: string, field: Edit['field'], raw: string, event?: Event): Promise<void> {
    event?.preventDefault();
    if (!this.isEditing(userId, field)) return;
    // Clear first so Enter followed by blur sends only one request.
    this.editing.set(null);
    if (event) this.restoreCellFocus(userId, field);
    const client = this.auth.client;
    const actor = this.auth.account()?.id;
    const profile = this.editable(userId, actor);
    if (!client || !actor || !profile || this.busy()) return;
    const value = field === 'email' ? normalizedEmail(raw) : raw.trim();
    const address = this.emails().get(userId);
    const oldEmail = address?.email;
    if (field === 'email' && (!oldEmail || !this.canEditEmail(userId))) return;
    if (value === (field === 'email' ? address?.pending_email ?? oldEmail : profile.display_name)) return;
    if (field === 'email' ? !value : !validUsername(value)) {
      this.cellError.set(field === 'email' ? 'Gib eine gültige E-Mail-Adresse ein. Die bisherige Adresse bleibt erhalten.'
        : 'Der Benutzername muss 2 bis 40 Zeichen haben. Der bisherige Name bleibt erhalten.');
      return;
    }
    if (field === 'email' && oldEmail) {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog || dialog.open || this.emailConfirmation()) return;
      this.actionError.set('');
      this.emailConfirmation.set({ userId, email: value, oldEmail });
      afterNextRender(() => {
        if (!this.destroyed && dialog.isConnected && !dialog.open && this.emailConfirmation()) dialog.showModal();
      }, { injector: this.injector });
      return;
    }
    this.busy.set(true);
    try {
      const { data, error } = await client.rpc('bzf_owner_update_member', {
        p_actor: actor, p_user_id: userId, p_display_name: value, p_training_enabled: null,
      });
      if (error || data !== true) throw error ?? new Error('Name update failed');
      if (!this.isAdmin(actor)) return;
      this.cloud.profileUpdated();
      if (!this.destroyed) this.status.set('Benutzername gespeichert.');
    } catch {
      if (!this.destroyed && this.isAdmin(actor)) {
        this.cellError.set('Der Benutzername konnte nicht gespeichert werden. Bitte erneut versuchen.');
      }
    } finally { if (!this.destroyed) this.busy.set(false); }
  }

  protected async confirmEmail(event: Event): Promise<void> {
    event.preventDefault();
    const request = this.emailConfirmation();
    const client = this.auth.client;
    const actor = this.auth.account()?.id;
    if (!request || !client || !actor || !this.isAdmin(actor) || this.busy() || !this.canEditEmail(request.userId)) return;
    this.actionError.set('');
    this.busy.set(true);
    try {
      const { data, error } = await client.functions.invoke<{ ok?: boolean }>('bzf-admin-email', {
        body: { action: 'request', userId: request.userId, email: request.email, previousEmail: request.oldEmail },
      });
      if (error || data?.ok !== true) throw error ?? new Error('Email change not started');
      if (!this.isAdmin(actor) || this.destroyed) return;
      this.emails.update(rows => {
        const updated = new Map(rows);
        updated.set(request.userId, {
          user_id: request.userId, email: request.oldEmail,
          pending_email: request.email, change_pending: true, signup_pending: false
        });
        return updated;
      });
      this.reloadEmails();
      this.showMailToast();
      this.dialog()?.nativeElement.close();
    } catch (error) {
      const code = await emailChangeError(error);
      if (!this.destroyed && this.isAdmin(actor)) {
        this.actionError.set(EMAIL_ERRORS.get(code) ?? 'Der E-Mail-Wechsel konnte nicht gestartet werden. Prüfe die Supabase Edge Function.');
        this.reloadEmails();
      }
    } finally {
      if (!this.destroyed) {
        this.busy.set(false);
      }
    }
  }

  protected ask(userId: string, action: Action, trigger: HTMLButtonElement): void {
    if (this.busy() || this.confirmation() || this.emailConfirmation() || this.editing()) return;
    const profile = this.editable(userId, this.auth.account()?.id);
    const dialog = this.dialog()?.nativeElement;
    if (!profile || !dialog || dialog.open || (isRoleAction(action) && this.roleActionFor(profile) !== action)) return;
    this.actionTrigger = trigger;
    this.cellError.set('');
    this.status.set('');
    this.actionError.set('');
    this.confirmation.set({ userId, name: profile.display_name, action });
    afterNextRender(() => {
      if (!this.destroyed && dialog.isConnected && !dialog.open && this.confirmation()) dialog.showModal();
    }, { injector: this.injector });
  }

  protected dismiss(): void {
    if (!this.busy()) this.dialog()?.nativeElement.close();
  }

  protected preventCancelWhileBusy(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected onDialogClosed(): void {
    const mail = this.emailConfirmation();
    this.emailConfirmation.set(null);
    this.confirmation.set(null);
    this.actionError.set('');
    if (mail) this.restoreCellFocus(mail.userId, 'email');
    const trigger = this.actionTrigger;
    this.actionTrigger = undefined;
    if (trigger?.isConnected) trigger.focus();
  }

  protected async confirm(): Promise<void> {
    const requested = this.confirmation();
    const dialog = this.dialog()?.nativeElement;
    if (!requested || !dialog?.open || this.busy()) return;
    const client = this.auth.client;
    const actor = this.auth.account()?.id;
    const profile = this.editable(requested.userId, actor);
    const roleAction = isRoleAction(requested.action);
    if (!client || !actor || !profile || (roleAction && this.roleActionFor(profile) !== requested.action)) {
      this.actionError.set('Dieses Konto kann nicht mehr wie angezeigt geändert werden.');
      return;
    }
    this.busy.set(true);
    this.actionError.set('');
    try {
      const { data, error } = await (roleAction
        ? client.rpc('bzf_owner_set_admin', { p_user_id: requested.userId, p_make_admin: requested.action === 'promote' })
        : requested.action === 'delete'
          ? client.rpc('bzf_owner_delete_member', { p_user_id: requested.userId })
          : client.rpc('bzf_owner_update_member', {
            p_actor: actor, p_user_id: requested.userId, p_display_name: null,
            p_training_enabled: requested.action === 'restore',
          }));
      if (error || data !== true) throw error ?? new Error('Admin action failed');
      if (!this.isAdmin(actor)) return;
      this.cloud.profileUpdated();
      if (this.destroyed) return;
      this.status.set(this.actionLabels[requested.action][2]);
      // The deleted row's trigger will disappear on refresh: focus the heading instead.
      if (requested.action === 'delete') this.actionTrigger = undefined;
      dialog.close();
      if (requested.action === 'delete') this.managementHeading()?.nativeElement.focus();
    } catch (error) {
      if (this.destroyed || !this.isAdmin(actor)) return;
      const code = (error as { code?: string } | null)?.code;
      if (roleAction && code === '40001') {
        this.cloud.profileUpdated();
        this.actionError.set('Die Rolle wurde inzwischen geändert. Schließe den Dialog und prüfe den neuen Stand.');
      } else if (code === 'PGRST202' && (roleAction || requested.action === 'delete')) {
        this.actionError.set(roleAction
          ? 'Führe zuerst bzf-admin-rollen.sql im Supabase SQL Editor aus.'
          : 'Die Löschfunktion ist noch nicht eingerichtet. Führe die SQL-Migration in Supabase aus.');
      } else {
        this.actionError.set('Die Aktion konnte nicht abgeschlossen werden. Aktualisiere die Liste, bevor du es erneut versuchst.');
      }
    } finally { if (!this.destroyed) this.busy.set(false); }
  }
}
