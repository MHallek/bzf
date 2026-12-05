export type AccountRole = 'owner' | 'co_admin' | 'member';
export function isAdminRole(role: AccountRole | null): boolean {
  return role === 'owner' || role === 'co_admin';
}

export type BzfProfile = {
  user_id: string;
  access_level: AccountRole;
  display_name: string;
  color_slot: number;
  training_enabled: boolean;
};

export const PROFILE_TABLE = 'bzf_note_members';

export function validUsername(name: string): boolean {
  return name.length >= 2 && name.length <= 40 && !/[\u0000-\u001f\u007f-\u009f]/.test(name);
}

const PALETTE = ['#69c5ff', '#ffc267', '#43d7a8', '#f59ad8', '#b6a0ff', '#f58678',
  '#bddd6b', '#48e1de', '#f3a273', '#a2b6ff', '#ff80ab', '#91dc91'];

export function profileColor(slot: number): string {
  return PALETTE[slot - 1] ?? `hsl(${((slot - 1) * 137.508) % 360} 77% 70%)`;
}
