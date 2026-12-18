import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** sign in, create account (staff list only), forgot password, and the two email-link pages. */
type Mode = 'signin' | 'code' | 'signup' | 'forgot' | 'confirm' | 'reset' | 'lock';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-login.html',
  styleUrl: './admin-login.css'
})
export class AdminLoginComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));

  // Signals, not plain fields: this app runs zoneless, so state updated after an
  // `await` only re-renders if it is signal-based.
  readonly mode     = signal<Mode>('signin');
  readonly email    = signal('');
  readonly password = signal('');
  readonly code     = signal('');
  readonly error    = signal('');
  readonly notice   = signal('');
  readonly loading  = signal(false);
  protected token = '';

  readonly title = computed(() => ({
    signin: 'Admin Portal', code: 'Two-step sign-in', signup: 'Create admin account', forgot: 'Reset your password',
    confirm: 'Confirming your email', reset: 'Choose a new password', lock: 'Lock the admin account',
  })[this.mode()]);

  readonly submitLabel = computed(() => ({
    signin: 'Sign In', code: 'Verify', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password', confirm: '', lock: 'Lock my account now',
  })[this.mode()]);

  readonly needsEmail = computed(() => ['signin', 'signup', 'forgot'].includes(this.mode()));
  readonly needsPassword = computed(() => ['signin', 'signup', 'reset'].includes(this.mode()));
  readonly canSubmit = computed(() =>
    !this.loading() && (!this.needsEmail() || !!this.email().trim()) && (!this.needsPassword() || !!this.password())
    && (this.mode() !== 'code' || this.code().trim().length >= 6));

  ngOnInit(): void {
    const mode = this.route.snapshot.data['mode'] as Mode | undefined;
    if (mode === 'confirm' || mode === 'reset' || mode === 'lock') this.mode.set(mode);
    if (!this.browser) return; // prerendering: the token only exists in the real browser
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
    if (mode === 'confirm' || mode === 'reset' || mode === 'lock') {
      this.mode.set(mode);
      // Keep the one-time token out of the address bar and browser history.
      history.replaceState(history.state, '', location.pathname);
      if (!this.token) this.error.set('This link is incomplete. Open it again from the email.');
      else if (mode === 'confirm') this.submit();
    }
  }

  switchTo(mode: Mode): void {
    this.mode.set(mode);
    this.error.set('');
    this.notice.set('');
    this.password.set('');
    this.code.set('');
  }

  async submit(): Promise<void> {
    if (this.loading()) return;
    this.error.set('');
    this.notice.set('');
    this.loading.set(true);
    const email = this.email().trim();
    try {
      const result = await ({
        signin: () => this.auth.login(email, this.password()),
        code: () => this.auth.verify(this.code().trim()),
        signup: () => this.auth.signup(email, this.password()),
        forgot: () => this.auth.forgot(email),
        confirm: () => this.auth.confirm(this.token),
        reset: () => this.auth.reset(this.token, this.password()),
        lock: () => this.auth.lock(this.token),
      })[this.mode()]();

      if (!result.ok) {
        this.error.set(result.message);
        // The 5-minute window closed or too many wrong codes: start again.
        if (this.mode() === 'code' && /sign in again/i.test(result.message)) { this.mode.set('signin'); this.code.set(''); }
        return;
      }
      if (result.twoFactor) { this.password.set(''); this.mode.set('code'); return; }
      if (this.auth.isLoggedIn()) {
        if (result.recoveryCodesLeft !== undefined && result.recoveryCodesLeft <= 3)
          sessionStorage.setItem('sjss-low-codes', String(result.recoveryCodesLeft));
        await this.router.navigate([this.auth.user()?.twoFactor ? '/admin/dashboard' : '/admin/security']);
        return;
      }
      this.password.set('');
      this.notice.set(result.message ?? 'Done.');
    } catch (e) {
      console.error('Admin sign-in failed unexpectedly.', e);
      this.error.set('Something went wrong. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
