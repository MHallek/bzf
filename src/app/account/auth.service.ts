import { Injectable, OnDestroy, signal } from '@angular/core';
import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import { NOTES_DB } from '../notes-db.config';
import { PROFILE_TABLE, validUsername } from './account-profile';
import type { AccountRole } from './account-profile';
import { readEmailReturn, emailReturnUrl, clearEmailReturn, recoveryMarker, setRecoveryMarker } from './email-return';

type Account = { id: string; email: string };
type AccountListener = (account: Account | null) => void;

export function normalizedEmail(value: string): string {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

export function accountSecurityError(error: unknown, fallback: string): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
  switch (code) {
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
    case 'reauth_rate_limit': return 'Zu viele Anfragen. Warte kurz und versuche es erneut.';
    case 'wrong_password': return 'Das aktuelle Passwort stimmt nicht.';
    case 'role_protected': return 'Dieses Konto kann hier nicht gelöscht werden.';
    case 'mfa_required': return 'Bestätige zuerst deinen zweiten Anmeldefaktor.';
    case 'session_expired': return 'Melde dich erneut an und versuche es noch einmal.';
    case 'same_email': return 'Das ist bereits deine aktuelle E-Mail-Adresse.';
    case 'email_exists':
    case 'user_already_exists': return 'Diese E-Mail-Adresse ist nicht verfügbar.';
    case 'email_not_confirmed': return 'Bestätige zuerst deine bisherige E-Mail-Adresse.';
    default: return fallback;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
  readonly configured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(NOTES_DB.url.trim())
    && /^sb_publishable_[A-Za-z0-9_-]+$/.test(NOTES_DB.publishableKey.trim());
  readonly invalidConfig = !this.configured && !!(NOTES_DB.url || NOTES_DB.publishableKey);
  private emailReturn = readEmailReturn();
  private readonly recovery = signal(false);
  private readonly notice = signal('');
  private readonly emailError = signal('');
  readonly recovering = this.recovery.asReadonly();
  readonly authNotice = this.notice.asReadonly();
  readonly emailLinkError = this.emailError.asReadonly();
  readonly client = this.configured && typeof window !== 'undefined'
    ? createClient(NOTES_DB.url.trim(), NOTES_DB.publishableKey.trim(), { auth: { flowType: 'implicit', detectSessionInUrl: !!this.emailReturn?.accessToken } }) : null;

  private readonly currentAccount = signal<Account | null>(null);
  private readonly currentAccess = signal<AccountRole | null>(null);
  private readonly blocked = signal(false);
  private readonly name = signal('');
  private readonly initialized = signal(false);
  private readonly working = signal(false);
  readonly account = this.currentAccount.asReadonly();
  readonly access = this.currentAccess.asReadonly();
  readonly trainingBlocked = this.blocked.asReadonly();
  readonly profileName = this.name.asReadonly();
  readonly ready = this.initialized.asReadonly();
  readonly busy = this.working.asReadonly();

  private readonly listeners = new Set<AccountListener>();
  private readonly stopAuth?: () => void;
  private accessFlight?: { uid: string; result: Promise<AccountRole | null> };
  private roleTimer?: number;
  private emailSyncTimer?: number;
  private accountGeneration = 0;
  private emailSyncFlight?: { generation: number; result: Promise<void> };
  private readonly onEmailSyncFocus = () => {
    if (document.visibilityState === 'visible') void this.syncAccountEmail();
  };
  private nameRevision = 0;
  private noticeTimer?: number;
  private destroyed = false;

  constructor() {
    if (!this.client) { this.initialized.set(true); return; }
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      if (this.destroyed) return;
      const user = session?.user;
      const previous = this.account();
      const id = user?.id ?? null;
      const email = user?.email ?? '';
      const emailReturn = this.emailReturn;
      const acceptedReturn = id && emailReturn?.accessToken && session?.access_token === emailReturn.accessToken
        && (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY' || event === 'INITIAL_SESSION');
      if (acceptedReturn) {
        this.emailReturn = null;
        clearEmailReturn();
        setRecoveryMarker(emailReturn.type === 'recovery' ? id : null);
        this.recovery.set(emailReturn.type === 'recovery');
        if (emailReturn.type === 'signup') this.showNotice('Sie sind nun eingeloggt');
        if (emailReturn.type === 'email_change') this.showNotice('E-Mail geändert');
      } else if (event === 'INITIAL_SESSION' && emailReturn) {
        this.emailReturn = null;
        clearEmailReturn();
        if (emailReturn.type === 'email_change_pending') {
          this.emailError.set('Der E-Mail-Wechsel ist noch nicht abgeschlossen. Fordere unter „Konto“ einen neuen Bestätigungslink an.');
        } else {
          this.emailError.set('Dieser E-Mail-Link ist ungültig oder abgelaufen. Fordere bei Bedarf einen neuen Link an.');
        }
      }
      if (!acceptedReturn && (event === 'INITIAL_SESSION' || (previous?.id ?? null) !== id)) {
        const marker = recoveryMarker();
        if (!this.recovery() || previous?.id !== id) this.recovery.set(!!id && marker === id);
        if (marker && marker !== id) setRecoveryMarker(null);
      }
      if ((previous?.id ?? null) !== id) {
        if (this.roleTimer !== undefined) window.clearTimeout(this.roleTimer);
        ++this.accountGeneration;
        this.accessFlight = undefined;
        this.currentAccess.set(null);
        this.blocked.set(false);
        this.name.set('');
        const next = id ? { id, email } : null;
        this.currentAccount.set(next);
        // Listeners only update local state here; database calls are deferred past the auth callback.
        for (const listener of this.listeners) listener(next);
        if (id) this.roleTimer = window.setTimeout(() => {
          this.roleTimer = undefined;
          if (this.account()?.id === id) void this.loadAccess(id).catch(() => { /* UI can retry. */ });
        }, 0);
      }
      // Auth events can carry a cached session user. Read the live address outside this callback.
      if (id && ((previous?.id ?? null) !== id || previous?.email !== email
        || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || acceptedReturn)) {
        if (this.emailSyncTimer !== undefined) window.clearTimeout(this.emailSyncTimer);
        const generation = this.accountGeneration;
        this.emailSyncTimer = window.setTimeout(() => {
          this.emailSyncTimer = undefined;
          if (this.accountGeneration === generation) void this.syncAccountEmail();
        }, 0);
      }
      this.initialized.set(true);
    });
    this.stopAuth = () => data.subscription.unsubscribe();
    window.addEventListener('focus', this.onEmailSyncFocus);
    document.addEventListener('visibilitychange', this.onEmailSyncFocus);
  }

  async syncAccountEmail(): Promise<void> {
    const client = this.client;
    const uid = this.account()?.id;
    if (!client || !uid || this.destroyed) return;
    const generation = this.accountGeneration;
    if (this.emailSyncFlight?.generation === generation) return this.emailSyncFlight.result;
    const result = (async () => {
      try {
        const { data, error } = await client.auth.getUser();
        if (error || data.user?.id !== uid || this.destroyed || this.accountGeneration !== generation
          || this.account()?.id !== uid) return;
        const email = data.user.email ?? '';
        if (this.account()?.email !== email) this.currentAccount.set({ id: uid, email });
      } catch { /* Keep the last address during a connection problem and retry on focus. */ }
    })();
    this.emailSyncFlight = { generation, result };
    try { await result; }
    finally { if (this.emailSyncFlight?.result === result) this.emailSyncFlight = undefined; }
  }

  onAccountChange(listener: AccountListener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  async signIn(email: string, password: string): Promise<void> {
    const client = this.client;
    if (!client) throw new Error('no client');
    await this.perform(async () => {
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    });
  }

  async register(email: string, password: string, draft: string): Promise<boolean> {
    const client = this.client;
    if (!client) throw new Error('no client');
    const name = draft.trim();
    if (!validUsername(name)) throw new Error('invalid username');
    return this.perform(async () => {
      const { data, error } = await client.auth.signUp({
        email: email.trim(), password, options: { data: { display_name: name }, emailRedirectTo: emailReturnUrl() },
      });
      if (error) throw error;
      return !!data.session;
    });
  }

  async requestPasswordReset(email: string): Promise<void> {
    const client = this.client;
    if (!client) throw new Error('no client');
    await this.perform(async () => {
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: emailReturnUrl() });
      if (error) throw error;
    });
  }

  private async confirmedAccountEmail(uid: string): Promise<string> {
    const client = this.client;
    if (!client || this.account()?.id !== uid || this.recovering()) throw new Error('session changed');
    const { data, error } = await client.auth.getUser();
    const user = data.user;
    if (error || !user || user.id !== uid || this.account()?.id !== uid || this.recovering()) {
      throw error ?? new Error('session changed');
    }
    if (!user.email || !user.email_confirmed_at) throw { code: 'email_not_confirmed' };
    return user.email;
  }

  async requestOwnEmailChange(uid: string, draft: string): Promise<void> {
    const client = this.client;
    const email = normalizedEmail(draft);
    if (!client || !email) throw new Error('Invalid address');
    await this.perform(async () => {
      const current = await this.confirmedAccountEmail(uid);
      if (current.toLowerCase() === email) throw { code: 'same_email' };
      // Native Auth sends the new-address link; see the Auth settings in the rollout instructions.
      // Supabase Auth, not BZF, owns the pending change and the verified address.
      const { error } = await client.auth.updateUser({ email }, { emailRedirectTo: emailReturnUrl() });
      if (error) throw error;
    });
  }

  async requestOwnPasswordChange(uid: string): Promise<void> {
    const client = this.client;
    if (!client) throw new Error('no client');
    await this.perform(async () => {
      const email = await this.confirmedAccountEmail(uid);
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: emailReturnUrl() });
      if (error) throw error;
    });
  }

  async deleteOwnAccount(uid: string, password: string): Promise<void> {
    const client = this.client;
    if (!client || !password || this.account()?.id !== uid || this.recovering()) throw new Error('no account');
    await this.perform(async () => {
      const { data, error } = await client.functions.invoke<{ ok?: boolean }>('bzf-admin-email', {
        body: { action: 'delete-own', password },
      });
      if (error instanceof FunctionsHttpError) {
        const response: unknown = await error.context.json().catch(() => null);
        const code = response !== null && typeof response === 'object' && 'code' in response
          ? response.code : error.context.status === 401 ? 'session_expired' : null;
        throw { code };
      }
      if (error || data?.ok !== true) throw error ?? new Error('account not deleted');
      if (this.account()?.id !== uid) return;
      // The deletion already ended the session on the server. Never report a successful
      // deletion as failed just because local sign-out cleanup cannot reach the server.
      try { await client.auth.signOut({ scope: 'local' }); } catch { /* cleared below */ }
      if (this.account()?.id === uid) {
        if (this.roleTimer !== undefined) window.clearTimeout(this.roleTimer);
        this.roleTimer = undefined;
        ++this.accountGeneration;
        this.currentAccount.set(null);
        this.currentAccess.set(null);
        this.blocked.set(false);
        this.name.set('');
        this.accessFlight = undefined;
        this.recovery.set(false);
        setRecoveryMarker(null);
        this.listeners.forEach(listener => listener(null));
      }
      if (!this.account()) this.showNotice('Dein Konto wurde gelöscht.');
    });
  }

  async updateRecoveredPassword(password: string): Promise<void> {
    const client = this.client;
    const uid = this.account()?.id;
    if (!client || !uid || !this.recovering()) throw new Error('no recovery session');
    await this.perform(async () => {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      if (this.account()?.id !== uid) return;
      setRecoveryMarker(null);
      this.recovery.set(false);
      this.showNotice('Dein Passwort wurde geändert.');
    });
  }

  dismissEmailLinkError(): void { this.emailError.set(''); }

  showNotice(message: string): void {
    if (this.noticeTimer !== undefined) window.clearTimeout(this.noticeTimer);
    this.notice.set(message);
    this.noticeTimer = window.setTimeout(() => this.notice.set(''), 3000);
  }

  async signOut(): Promise<void> {
    const client = this.client;
    if (!client) return;
    await this.perform(async () => {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    });
  }

  async changeName(draft: string, uid: string): Promise<void> {
    const client = this.client;
    const name = draft.trim();
    if (!client || this.account()?.id !== uid) throw new Error('session changed');
    if (!validUsername(name)) throw new Error('invalid username');
    await this.perform(async () => {
      const { data, error } = await client.from(PROFILE_TABLE).update({ display_name: name })
        .eq('user_id', uid).select('display_name').single();
      if (error || !data || this.account()?.id !== uid) throw error ?? new Error('session changed');
      ++this.nameRevision;
      this.name.set(data.display_name);
    });
  }

  async loadAccess(uid: string): Promise<AccountRole | null> {
    const client = this.client;
    if (!client || this.destroyed || this.account()?.id !== uid) throw new Error('session changed');
    if (this.accessFlight?.uid === uid) return this.accessFlight.result;
    const nameRevision = this.nameRevision;
    const result: Promise<AccountRole | null> = Promise.resolve().then(async () => {
      const { data, error } = await client.from(PROFILE_TABLE)
        .select('access_level,display_name,training_enabled').eq('user_id', uid).maybeSingle();
      if (this.destroyed || this.accessFlight?.result !== result || this.account()?.id !== uid) {
        throw new Error('session changed');
      }
      if (error) throw error;
      const role = data?.access_level;
      const profileRole = role === 'owner' || role === 'co_admin' || role === 'member' ? role : null;
      const blocked = profileRole !== null && profileRole !== 'owner' && data?.training_enabled === false;
      // Do not overwrite a freshly saved name with an earlier profile read during a write.
      if (nameRevision === this.nameRevision || !profileRole) this.name.set(profileRole ? data?.display_name ?? '' : '');
      this.blocked.set(blocked);
      const access = blocked ? null : profileRole;
      this.currentAccess.set(access);
      return access;
    });
    this.accessFlight = { uid, result };
    try { return await result; }
    finally { if (this.accessFlight?.result === result) this.accessFlight = undefined; }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.roleTimer !== undefined) window.clearTimeout(this.roleTimer);
    if (this.noticeTimer !== undefined) window.clearTimeout(this.noticeTimer);
    if (this.emailSyncTimer !== undefined) window.clearTimeout(this.emailSyncTimer);
    if (this.client) {
      window.removeEventListener('focus', this.onEmailSyncFocus);
      document.removeEventListener('visibilitychange', this.onEmailSyncFocus);
    }
    this.stopAuth?.();
    this.listeners.clear();
  }

  private async perform<T>(action: () => Promise<T>): Promise<T> {
    if (this.busy()) throw new Error('account operation pending');
    this.working.set(true);
    try { return await action(); }
    finally { this.working.set(false); }
  }
}
