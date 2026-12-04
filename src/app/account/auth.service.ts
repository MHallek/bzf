import { Injectable, OnDestroy, signal } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { NOTES_DB } from '../notes-db.config';
import { PROFILE_TABLE, validUsername } from './account-profile';
import type { AccountRole } from './account-profile';

type Account = { id: string; email: string };
type AccountListener = (account: Account | null) => void;

@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
  readonly configured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(NOTES_DB.url.trim())
    && /^sb_publishable_[A-Za-z0-9_-]+$/.test(NOTES_DB.publishableKey.trim());
  readonly invalidConfig = !this.configured && !!(NOTES_DB.url || NOTES_DB.publishableKey);
  readonly client = this.configured && typeof window !== 'undefined'
    ? createClient(NOTES_DB.url.trim(), NOTES_DB.publishableKey.trim(), { auth: { detectSessionInUrl: false } }) : null;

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
  private nameRevision = 0;
  private destroyed = false;

  constructor() {
    if (!this.client) { this.initialized.set(true); return; }
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      if (this.destroyed) return;
      const user = session?.user;
      const previous = this.account();
      const id = user?.id ?? null;
      const email = user?.email ?? '';
      if ((previous?.id ?? null) !== id) {
        if (this.roleTimer !== undefined) window.clearTimeout(this.roleTimer);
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
      } else if (id && previous?.email !== email) {
        this.currentAccount.set({ id, email });
      }
      this.initialized.set(true);
    });
    this.stopAuth = () => data.subscription.unsubscribe();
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
        email: email.trim(), password, options: { data: { display_name: name } },
      });
      if (error) throw error;
      return !!data.session;
    });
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
      const profileRole = role === 'owner' || role === 'member' ? role : null;
      const blocked = profileRole === 'member' && data?.training_enabled === false;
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
