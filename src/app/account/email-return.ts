type EmailReturn = { type: 'signup' | 'recovery' | 'email_change' | 'email_change_pending' | 'error'; accessToken?: string };
const RECOVERY_KEY = 'bzf-password-recovery-user';

// Read before the Supabase client consumes and removes the fragment.
export function readEmailReturn(): EmailReturn | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const type = params.get('type');
  const token = params.get('access_token');
  if ((type === 'signup' || type === 'email' || type === 'recovery' || type === 'email_change') && token && params.get('refresh_token')) {
    return { type: type === 'email' ? 'signup' : type, accessToken: token };
  }
  if (params.has('error_code') && params.has('error')) return { type: 'error' };
  const message = new URLSearchParams(window.location.search).get('message');
  if (message === 'Confirmation link accepted. Please proceed to confirm link sent to the other email') {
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
  if (url.searchParams.get('message') === 'Confirmation link accepted. Please proceed to confirm link sent to the other email') {
    url.searchParams.delete('message');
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
