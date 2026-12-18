-- "This wasn't me" links in alert emails: one click signs every device out and
-- switches the password off until it is reset by email (api/auth/[action].mjs → lock).
alter table auth.email_tokens drop constraint email_tokens_purpose_check;
alter table auth.email_tokens add constraint email_tokens_purpose_check
  check (purpose in ('confirm_email', 'reset_password', 'lock_account'));
