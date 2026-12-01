/**
 * "Where was the student going?" — kept across sign in, sign up and the email
 * verification link, so a visitor who clicks Apply on a public internship ends
 * up on that application form once they have an account.
 *
 *   - In the URL as `?next=/internships/<id>/apply` (login, register, verify).
 *   - In localStorage for 24 h (the life of a verification link), for when the
 *     student comes back without the parameter, e.g. via "Resend link".
 *   - The server puts the same `next` into the verification email, so it also
 *     works when the mail is opened on another device.
 *
 * Only in-app paths are accepted, never a full URL: a `next` that pointed off
 * site would turn the login page into an open redirect.
 */

const KEY = 'pu_return_to';
const TTL_MS = 24 * 60 * 60 * 1000;
const AUTH_PAGES = /^\/(login|register|verify-email|forgot-password|reset-password)(\/|$|\?)/;

/** The path if it is a safe in-app destination, else ''. */
export function safeNext(raw: string | null | undefined): string {
  const v = (raw ?? '').trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return '';
  if (!/^\/[A-Za-z0-9/_\-?=&.%]*$/.test(v)) return '';
  if (AUTH_PAGES.test(v)) return '';
  return v;
}

export function rememberNext(path: string): void {
  const v = safeNext(path);
  if (!v) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path: v, at: Date.now() }));
  } catch {
    /* storage blocked: the URL parameter still carries it */
  }
}

/** The remembered path, if still fresh. Does not clear it. */
export function peekNext(): string {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return '';
    const { path, at } = JSON.parse(raw) as { path?: string; at?: number };
    if (!at || Date.now() - at > TTL_MS) {
      localStorage.removeItem(KEY);
      return '';
    }
    return safeNext(path);
  } catch {
    return '';
  }
}

export function clearNext(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** `?next=` from the URL first, then the remembered one. */
export function resolveNext(search: string): string {
  return safeNext(new URLSearchParams(search).get('next')) || peekNext();
}

/** `/login` or `/register` with the destination attached. */
export function withNext(page: '/login' | '/register' | '/verify-email', next: string): string {
  const v = safeNext(next);
  return v ? `${page}?next=${encodeURIComponent(v)}` : page;
}
