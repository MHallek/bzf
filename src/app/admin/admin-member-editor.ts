import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef,
  inject, input, output, signal, viewChild,
} from '@angular/core';
import { AuthService } from '../account/auth.service';
import { validUsername } from '../account/account-profile';
import type { BzfProfile } from '../account/account-profile';

@Component({
  selector: 'app-admin-member-editor',
  standalone: true,
  templateUrl: './admin-member-editor.html',
  styleUrl: './admin-member-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMemberEditor {
  readonly profile = input.required<BzfProfile>();
  readonly cancelled = output<void>();
  readonly saved = output<string>();
  readonly nameDraft = signal<string | null>(null);
  readonly accessDraft = signal<boolean | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly name = computed(() => this.nameDraft() ?? this.profile().display_name);
  readonly enabled = computed(() => this.accessDraft() ?? this.profile().training_enabled);
  readonly changed = computed(() => this.name().trim() !== this.profile().display_name
    || this.enabled() !== this.profile().training_enabled);

  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  constructor() { afterNextRender(() => this.nameInput()?.nativeElement.focus()); }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    const actor = this.auth.account()?.id;
    const client = this.auth.client;
    const member = this.profile();
    if (!client || !actor || this.auth.access() !== 'owner' || member.access_level !== 'member'
      || member.user_id === actor || this.busy() || !this.changed()) return;
    this.error.set('');
    const name = this.name().trim();
    const enabled = this.enabled();
    if (!validUsername(name)) {
      this.error.set('Der Benutzername muss 2 bis 40 Zeichen lang sein und darf keine Steuerzeichen enthalten.');
      return;
    }
    const current = () => !this.destroyRef.destroyed && this.auth.account()?.id === actor
      && this.auth.access() === 'owner' && this.profile().user_id === member.user_id;
    this.busy.set(true);
    try {
      const { data, error } = await client.rpc('bzf_owner_update_member', {
        p_actor: actor,
        p_user_id: member.user_id,
        p_display_name: name === member.display_name ? null : name,
        p_training_enabled: enabled === member.training_enabled ? null : enabled,
      });
      if (!current()) return;
      if (error || data !== true) {
        this.error.set(error?.code === '42501' ? 'Nur der Owner darf Member bearbeiten.'
          : error?.code === 'P0002' ? 'Dieses Member-Profil ist nicht mehr verfügbar.'
            : error?.code === 'PGRST202' ? 'Die Supabase-Migration für die Nutzerverwaltung fehlt.'
              : 'Die Änderungen konnten nicht gespeichert werden. Versuch es erneut.');
        return;
      }
      this.saved.emit(member.user_id);
    } catch {
      if (current()) this.error.set('Die Änderungen konnten nicht gespeichert werden. Versuch es erneut.');
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
}
