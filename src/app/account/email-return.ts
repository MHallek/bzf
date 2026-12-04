type EmailReturn = { type: 'signup' | 'recovery' | 'error'; accessToken?: string };
const RECOVERY_KEY = 'bzf-password-recovery-user';

export function readEmailReturn(): EmailReturn | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const type = params.get('type');
  const token = params.get('access_token');
  if ((type === 'signup' || type === 'email' || type === 'recovery') && token && params.get('refresh_token')) {
    return { type: type === 'recovery' ? 'recovery' : 'signup', accessToken: token };
  }
  return params.has('error_code') && params.has('error') ? { type: 'error' } : null;
}

export function emailReturnUrl(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const url = new URL(document.baseURI);
  url.search = '';
  url.hash = '';
  return url.href;
}

export function clearEmailReturn(): void {
  if (!window.location.hash) return;
  try { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search); }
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
