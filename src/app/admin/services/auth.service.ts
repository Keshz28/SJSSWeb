import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  User,
} from 'firebase/auth';
import { firebaseConfig } from './firebase.config';

/**
 * Admin authentication backed by Firebase Auth.
 *
 * Credentials are never stored in the bundle — the browser holds only a signed
 * token issued by Firebase, and Firestore security rules (see firestore.rules)
 * are what actually authorise writes. Removing the client-side guard no longer
 * grants anyone the ability to modify site content.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private platformId = inject(PLATFORM_ID);
  private _auth: Auth | null = null;

  /** Resolves once Firebase has restored (or rejected) the persisted session. */
  readonly ready = signal(false);
  readonly user = signal<User | null>(null);

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private get auth(): Auth {
    if (!this._auth) {
      const app: FirebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
      this._auth = getAuth(app);
    }
    return this._auth;
  }

  constructor() {
    if (!this.isBrowser) return;
    onAuthStateChanged(this.auth, (user) => {
      this.user.set(user);
      this.ready.set(true);
    });
  }

  async login(email: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!this.isBrowser) return { ok: false, message: 'Unavailable.' };

    try {
      await setPersistence(this.auth, browserLocalPersistence);
      const credential = await signInWithEmailAndPassword(this.auth, email, password);
      this.user.set(credential.user);
      return { ok: true };
    } catch (e: unknown) {
      return { ok: false, message: describeAuthError(e) };
    }
  }

  async logout(): Promise<void> {
    if (!this.isBrowser) return;
    await signOut(this.auth);
    this.user.set(null);
  }

  isLoggedIn(): boolean {
    return this.user() !== null;
  }

  /** Waits for the initial auth state before answering — used by the route guard. */
  async waitForAuth(): Promise<boolean> {
    if (!this.isBrowser) return false;
    if (this.ready()) return this.isLoggedIn();

    return new Promise((resolve) => {
      // `unsubscribe` is assigned after the call, but onAuthStateChanged may
      // invoke the callback synchronously — so guard the reference rather than
      // touching a binding that could still be in its temporal dead zone.
      let settled = false;
      let unsubscribe: (() => void) | undefined;

      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        unsubscribe?.();
        resolve(value);
      };

      unsubscribe = onAuthStateChanged(
        this.auth,
        (user) => finish(user !== null),
        (error) => {
          console.error('Auth state lookup failed.', error);
          finish(false);
        }
      );

      if (settled) unsubscribe();
    });
  }
}

function describeAuthError(e: unknown): string {
  const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'That email address is not valid.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in the Firebase console yet.';
    default:
      return 'Sign-in failed. Please try again.';
  }
}
