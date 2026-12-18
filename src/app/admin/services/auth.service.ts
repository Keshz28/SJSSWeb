import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface AdminUser {
  id: string;
  email: string;
  role: 'owner' | 'staff';
  /** False until the authenticator app is set up; the admin then only reaches Security. */
  twoFactor: boolean;
}

/** `twoFactor`: the password was right and the authenticator code comes next. */
type Result =
  | { ok: true; message?: string; twoFactor?: boolean; recoveryCodesLeft?: number }
  | { ok: false; message: string };

/**
 * Admin sign-in against the site's own API (/api/auth/*), same design as the
 * accounts system: the server keeps the session and the browser only holds an
 * httpOnly cookie that scripts cannot read. Every admin API call checks that
 * session, so hiding or bypassing the admin pages grants nothing.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private platformId = inject(PLATFORM_ID);
  private checking: Promise<boolean> | null = null;

  /** True once the session check has finished. */
  readonly ready = signal(false);
  readonly user = signal<AdminUser | null>(null);

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private async post(action: string, body: object = {}): Promise<{ status: number; data: any }> {
    try {
      const res = await fetch(`/api/auth/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    } catch {
      return { status: 0, data: { error: 'Network error. Check your connection and try again.' } };
    }
  }

  private result(r: { status: number; data: any }): Result {
    if (r.status >= 200 && r.status < 300) {
      if (r.data.user) this.user.set(r.data.user);
      return { ok: true, message: r.data.message, twoFactor: !!r.data.twoFactor, recoveryCodesLeft: r.data.recoveryCodesLeft };
    }
    return { ok: false, message: r.data.error || 'Something went wrong. Please try again.' };
  }

  async login(email: string, password: string): Promise<Result> {
    if (!this.isBrowser) return { ok: false, message: 'Unavailable.' };
    return this.result(await this.post('login', { email, password }));
  }

  /** Second sign-in step: a 6-digit authenticator code or a recovery code. */
  verify(code: string): Promise<Result> {
    return this.post('verify', { code }).then((r) => this.result(r));
  }

  /** Called after two-step sign-in is switched on, so the guard lets the admin through. */
  markTwoFactorOn(): void {
    this.user.update((u) => (u ? { ...u, twoFactor: true } : u));
  }

  /** Invite-only: only emails on the staff list get a confirmation link. */
  signup(email: string, password: string): Promise<Result> {
    return this.post('signup', { email, password }).then((r) => this.result(r));
  }

  confirm(token: string): Promise<Result> {
    return this.post('confirm', { token }).then((r) => this.result(r));
  }

  forgot(email: string): Promise<Result> {
    return this.post('forgot', { email }).then((r) => this.result(r));
  }

  /** "This wasn't me" link from an alert email. */
  lock(token: string): Promise<Result> {
    return this.post('lock', { token }).then((r) => this.result(r));
  }

  reset(token: string, password: string): Promise<Result> {
    return this.post('reset', { token, password }).then((r) => this.result(r));
  }

  async logout(): Promise<void> {
    if (!this.isBrowser) return;
    await this.post('logout');
    this.user.set(null);
    this.checking = null;
  }

  isLoggedIn(): boolean {
    return this.user() !== null;
  }

  /** Asks the server whether this browser has a valid session (used by the route guard). */
  waitForAuth(): Promise<boolean> {
    if (!this.isBrowser) return Promise.resolve(false);
    if (this.user()) return Promise.resolve(true);
    this.checking ??= fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then(({ user }) => { this.user.set(user ?? null); return !!user; })
      .catch(() => false)
      .finally(() => { this.ready.set(true); this.checking = null; });
    return this.checking;
  }
}
