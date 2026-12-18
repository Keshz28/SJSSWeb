import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { relativeTime } from '../shared/relative-time';

interface Session { id: string; created_at: string; last_seen_at: string; ip: string | null; device: string; current: boolean }
interface LogEvent { id: number; event: string; email: string | null; ip: string | null; device: string; detail: any; created_at: string }
interface Staff {
  id: string; email: string; role: 'owner' | 'staff'; created_at: string; confirmed: boolean; disabled_at: string | null;
  two_factor: boolean; last_sign_in: string | null; active_sessions: number;
}
interface Overview {
  me: { email: string; role: 'owner' | 'staff'; twoFactor: boolean; recoveryCodesLeft: number };
  sessions: Session[];
  events: LogEvent[];
  staff?: Staff[];
  invited?: string[];
}

const EVENTS: Record<string, string> = {
  sign_in: 'Signed in',
  sign_in_failed: 'Failed sign-in',
  sign_out: 'Signed out',
  password_reset: 'Password changed',
  account_confirmed: 'Account confirmed',
  '2fa_enabled': 'Two-step sign-in switched on',
  '2fa_reset_by_owner': 'Two-step sign-in reset',
  recovery_codes_replaced: 'New recovery codes made',
  session_signed_out: 'Device signed out',
  other_sessions_signed_out: 'Other devices signed out',
  user_signed_out: 'Signed out everywhere',
  role_changed: 'Role changed',
  account_switched_off: 'Account switched off',
  account_switched_on: 'Account switched on',
  backup_downloaded: 'Backup downloaded',
  backup_code_failed: 'Backup refused (wrong code)',
  account_locked: 'Account locked from email link',
  backup_emailed: 'Weekly backup emailed',
};

/**
 * Admin → Security: two-step sign-in, signed-in devices, the sign-in log and, for
 * the owner, staff accounts and backups. Every action is checked again by the API.
 */
@Component({
  selector: 'app-admin-security',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-security.html',
  styleUrl: './admin-security.css',
})
export class AdminSecurityComponent implements OnInit {
  private auth = inject(AuthService);

  readonly data = signal<Overview | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly notice = signal('');
  readonly busy = signal(false);

  // Two-step setup
  readonly setup = signal<{ qr: string; secret: string } | null>(null);
  readonly code = signal('');
  readonly codes = signal<string[] | null>(null);
  readonly saved = signal(false);
  readonly regenOpen = signal(false);
  readonly backupOpen = signal(false);
  readonly backupCode = signal('');

  readonly lowCodes = signal(typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('sjss-low-codes') : null);
  readonly isOwner = computed(() => this.data()?.me.role === 'owner');
  readonly relativeTime = relativeTime;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    try {
      const res = await fetch('/api/admin/security', { credentials: 'same-origin' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      this.data.set(await res.json());
      this.error.set('');
    } catch (e: any) {
      this.error.set(e?.message || 'Could not load the security page. Refresh to try again.');
    } finally {
      this.loading.set(false);
    }
  }

  private async post(body: object): Promise<any | null> {
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) { this.error.set(out.error || 'That did not work. Please try again.'); return null; }
      return out;
    } catch {
      this.error.set('Network error. Check your connection and try again.');
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  // ── Two-step sign-in ────────────────────────────────────────────────
  async startSetup(): Promise<void> {
    const out = await this.post({ action: '2fa-start' });
    if (out) { this.setup.set(out); this.code.set(''); }
  }

  async enable(): Promise<void> {
    const out = await this.post({ action: '2fa-enable', code: this.code().trim() });
    if (!out) return;
    this.setup.set(null);
    this.code.set('');
    this.saved.set(false);
    this.codes.set(out.recoveryCodes);
  }

  async regenerate(): Promise<void> {
    const out = await this.post({ action: 'recovery-codes', code: this.code().trim() });
    if (!out) return;
    this.code.set('');
    this.regenOpen.set(false);
    this.saved.set(false);
    this.codes.set(out.recoveryCodes);
    sessionStorage.removeItem('sjss-low-codes');
    this.lowCodes.set(null);
  }

  /** After the codes are saved: unlock the rest of the admin. */
  async doneWithCodes(): Promise<void> {
    this.codes.set(null);
    this.auth.markTwoFactorOn();
    this.notice.set('Two-step sign-in is on. From now on you’ll enter a code from your app each time you sign in.');
    await this.load();
  }

  downloadCodes(): void {
    const text = `SJ Sunrise website admin: recovery codes for ${this.data()?.me.email}\n` +
      `Each code works once, if you cannot use your authenticator app.\n\n${this.codes()!.join('\n')}\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'sjss-admin-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async copyCodes(): Promise<void> {
    await navigator.clipboard?.writeText(this.codes()!.join('\n')).catch(() => {});
    this.notice.set('Codes copied.');
  }

  // ── Backup (needs a fresh code) ─────────────────────────────────────
  async downloadBackup(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: this.backupCode().trim() }),
      });
      if (!res.ok) { this.error.set((await res.json().catch(() => ({}))).error || 'Backup failed. Please try again.'); return; }
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'sjss-website-backup.json';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await res.blob());
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
      this.backupOpen.set(false);
      this.backupCode.set('');
      this.notice.set('Backup downloaded. Keep the file somewhere private.');
      await this.load();
    } catch {
      this.error.set('Network error. Check your connection and try again.');
    } finally {
      this.busy.set(false);
    }
  }

  // ── Devices ─────────────────────────────────────────────────────────
  async signOutSession(s: Session): Promise<void> {
    if (await this.post({ action: 'sign-out-session', sessionId: s.id })) await this.load();
  }

  async signOutOthers(): Promise<void> {
    const out = await this.post({ action: 'sign-out-others' });
    if (out) { this.notice.set(`Signed out ${out.count} other device${out.count === 1 ? '' : 's'}.`); await this.load(); }
  }

  // ── Owner: staff ────────────────────────────────────────────────────
  async staffAction(s: Staff, action: string, extra: object = {}, confirmText?: string): Promise<void> {
    if (confirmText && !confirm(confirmText)) return;
    if (await this.post({ action, userId: s.id, ...extra })) { this.notice.set('Done.'); await this.load(); }
  }

  setRole(s: Staff, role: string): void {
    const text = role === 'owner'
      ? `Make ${s.email} an owner? Owners can manage staff, sign anyone out and download backups.`
      : `Change ${s.email} to staff?`;
    if (!confirm(text)) { this.load(); return; }
    this.staffAction(s, 'set-role', { role });
  }

  label(e: LogEvent): string {
    let text = EVENTS[e.event] ?? e.event;
    if (e.event === 'sign_in' && e.detail?.method === 'recovery_code') text += ' (recovery code)';
    if (e.event === 'sign_in' && e.detail?.newDevice) text += ' · new device';
    if (e.event === 'sign_in_failed' && e.detail?.reason === 'code') text += ' (wrong code)';
    if (e.event === 'sign_in_failed' && e.detail?.reason === 'switched_off') text += ' (account off)';
    if (e.event === 'sign_in_failed' && e.detail?.reason === 'not_owner') text += ' (not the owner)';
    if (e.detail?.of) text += ` · ${e.detail.of}`;
    if (e.event === 'role_changed') text += ` → ${e.detail?.role}`;
    return text;
  }

  isBad(e: LogEvent): boolean {
    return ['sign_in_failed', 'backup_code_failed', 'account_locked'].includes(e.event) || (e.event === 'sign_in' && e.detail?.newDevice);
  }

  fullTime(iso: string): string {
    return new Date(iso).toLocaleString('en-MY');
  }
}
