// A full JSON copy of the website's data: content, its history, bookings, and the
// staff list (no passwords, secrets or tokens). scripts/restore.mjs reads it back.
export async function buildBackup(sql, { historyDays = null } = {}) {
  const history = await sql(
    `select id, doc, action, data, changed_by, changed_at from public.content_history
      ${historyDays ? `where changed_at > now() - make_interval(days => ${Number(historyDays)})` : ''}
      order by id`);
  return {
    format: 'sjss-web-backup/1',
    exportedAt: new Date().toISOString(),
    siteContent: await sql('select doc, data, updated_at, updated_by from public.site_content order by doc'),
    contentHistory: history,
    contentHistoryScope: historyDays ? `last ${historyDays} days` : 'all',
    enquiries: await sql('select * from public.enquiries order by created_at'),
    staff: await sql(
      `select id, email, role, created_at, email_confirmed_at, disabled_at, totp_enabled_at is not null as two_factor
         from auth.users order by created_at`),
  };
}

export const backupFileName = () => `sjss-website-backup-${new Date().toISOString().slice(0, 10)}.json`;
