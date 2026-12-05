type EmailReturn = { type: 'signup' | 'recovery' | 'email_change' | 'email_change_pending' | 'error'; accessToken?: string };
const RECOVERY_KEY = 'bzf-password-recovery-user';
const EMAIL_CHANGE_PENDING = 'Confirmation link accepted. Please proceed to confirm link sent to the other email';

// Read before the Supabase client consumes and removes the fragment.
export function readEmailReturn(): EmailReturn | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const type = params.get('type');
  const token = params.get('access_token');
  if ((type === 'signup' || type === 'email' || type === 'recovery' || type === 'email_change') && token && params.get('refresh_token')) {
    return { type: type === 'email' ? 'signup' : type, accessToken: token };
  }
  const query = new URLSearchParams(window.location.search);
  if ([params, query].some(part => part.has('error_code') && part.has('error'))) return { type: 'error' };
  // Supabase puts this message in the fragment for implicit Auth, and in the query for PKCE.
  if (params.get('message') === EMAIL_CHANGE_PENDING || query.get('message') === EMAIL_CHANGE_PENDING) {
    return { type: 'email_change_pending' };
  }
  return null;
}

export function emailReturnUrl(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const url = new URL(document.baseURI);
  url.search = '';
  url.hash = '';
  return url.href;
}

export function clearEmailReturn(): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get('message') === EMAIL_CHANGE_PENDING) url.searchParams.delete('message');
  if (url.searchParams.has('error_code') && url.searchParams.has('error')) {
    for (const key of ['error', 'error_code', 'error_description']) url.searchParams.delete(key);
  }
  url.hash = '';
  if (url.href === window.location.href) return;
  try { window.history.replaceState(window.history.state, '', url.pathname + url.search); }
  catch { /* The SDK also strips fragments on successful callbacks. */ }
}

export function recoveryMarker(): string | null {
  try { return window.sessionStorage.getItem(RECOVERY_KEY); }
  catch { return null; }
}

export function setRecoveryMarker(id: string | null): void {
  try {
    if (id) window.sessionStorage.setItem(RECOVERY_KEY, id);
    else window.sessionStorage.removeItem(RECOVERY_KEY);
  } catch { /* The current page can still complete the reset. */ }
}
