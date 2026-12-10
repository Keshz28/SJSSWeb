import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-login.html',
  styleUrl: './admin-login.css'
})
export class AdminLoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  // Signals, not plain fields: this app runs zoneless, so state updated after an
  // `await` only re-renders if it is signal-based.
  readonly email    = signal('');
  readonly password = signal('');
  readonly error    = signal('');
  readonly loading  = signal(false);

  async login(): Promise<void> {
    if (this.loading()) return;

    this.error.set('');
    this.loading.set(true);

    try {
      const result = await this.auth.login(this.email().trim(), this.password());

      if (result.ok) {
        await this.router.navigate(['/admin/dashboard']);
      } else {
        this.error.set(result.message);
      }
    } catch (e) {
      console.error('Admin sign-in failed unexpectedly.', e);
      this.error.set('Something went wrong signing in. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
