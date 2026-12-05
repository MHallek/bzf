import { effect, inject, Injectable, signal } from '@angular/core';
import { isAdminRole } from '../account/account-profile';
import { AuthService } from '../account/auth.service';

type Activity = { user_id: string; last_seen_at: string; is_online: boolean };
const INTERVAL = 30_000;

@Injectable({ providedIn: 'root' })
export class AppPresence {
  private readonly auth = inject(AuthService);
  private readonly document = typeof document === 'undefined' ? null : document;
  private readonly adminVisible = signal(false);
  private readonly refreshRevision = signal(0);
  private readonly rows = signal(new Map<string, Activity>());

  constructor() {
    effect(onCleanup => {
      const uid = this.auth.account()?.id;
      const client = this.auth.client;
      const doc = this.document;
      const win = doc?.defaultView;
      if (!uid || !client || !doc || !win || this.auth.recovering()) return;
      let pending = false;
      let lastAttempt = -Infinity;
      const ping = async () => {
        if (pending || doc.visibilityState !== 'visible' || this.auth.account()?.id !== uid
          || this.auth.recovering() || win.performance.now() - lastAttempt < 25_000) return;
        pending = true;
        lastAttempt = win.performance.now();
        try { await client.rpc('bzf_record_activity'); }
        catch { /* Presence does not block training. Retry on the next tick. */ }
        finally { pending = false; }
      };
      const tick = () => { void ping(); };
      tick();
      const timer = win.setInterval(tick, INTERVAL);
      doc.addEventListener('visibilitychange', tick);
      onCleanup(() => {
        win.clearInterval(timer);
        doc.removeEventListener('visibilitychange', tick);
      });
    });
    effect(onCleanup => {
      const uid = this.auth.account()?.id;
      const client = this.auth.client;
      const doc = this.document;
      const win = doc?.defaultView;
      const role = this.auth.access();
      this.refreshRevision();
      if (!uid || !client || !doc || !win || this.auth.recovering() || !isAdminRole(role) || !this.adminVisible()) return;
      let active = true;
      let pending = false;
      const load = async () => {
        if (!active || pending || doc.visibilityState !== 'visible') return;
        pending = true;
        try {
          const { data, error } = await client.rpc('bzf_owner_activity');
          if (!active || doc.visibilityState !== 'visible' || this.auth.account()?.id !== uid || this.auth.access() !== role) return;
          const list: Activity[] = !error && Array.isArray(data) ? data : [];
          this.rows.set(new Map(list.map(item => [item.user_id, item] as const)));
        } catch {
          if (active) this.rows.set(new Map());
        } finally { pending = false; }
      };
      const tick = () => {
        if (doc.visibilityState === 'visible') void load();
        else this.rows.set(new Map());
      };
      tick();
      const timer = win.setInterval(tick, INTERVAL);
      doc.addEventListener('visibilitychange', tick);
      onCleanup(() => {
        active = false;
        win.clearInterval(timer);
        doc.removeEventListener('visibilitychange', tick);
        this.rows.set(new Map());
      });
    });
  }

  showAdmin(visible: boolean): void { this.adminVisible.set(visible); }

  refreshAdmin(): void { this.refreshRevision.update(value => value + 1); }

  forUser(uid: string): Activity | undefined {
    return isAdminRole(this.auth.access()) ? this.rows().get(uid) : undefined;
  }
}
