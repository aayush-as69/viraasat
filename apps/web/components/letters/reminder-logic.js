// Pure helpers for in-app reminders and tasks. Dates are plain YYYY-MM-DD strings in the family's own calendar.
// Tested in tests/unit/letters-reminders.test.js.

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** The date a reminder shows on: a snooze moves it, the original date is kept for the record. */
export function effectiveDate(r) {
  return r.snoozed_until || r.remind_on;
}

export function groupReminders(reminders, today) {
  const open = (reminders || []).filter((r) => !r.done_at).sort((a, b) => (effectiveDate(a) < effectiveDate(b) ? -1 : 1));
  return {
    due: open.filter((r) => effectiveDate(r) <= today),
    upcoming: open.filter((r) => effectiveDate(r) > today),
    done: (reminders || []).filter((r) => r.done_at).sort((a, b) => (a.done_at < b.done_at ? 1 : -1)),
  };
}

/** Snooze from today (never into the past), keeping the original date untouched. */
export function snooze(r, days, today) {
  const base = effectiveDate(r) > today ? effectiveDate(r) : today;
  return { ...r, snoozed_until: addDays(base, days) };
}

export function snoozeTo(r, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return r;
  return { ...r, snoozed_until: date };
}

export function complete(r, now = new Date()) {
  return { ...r, done_at: now.toISOString() };
}

export function reopen(r) {
  return { ...r, done_at: null };
}

export function toggleTask(task, now = new Date()) {
  return task.status === 'done' ? { ...task, status: 'open', completed_at: null } : { ...task, status: 'done', completed_at: now.toISOString() };
}

export function replaceById(list, item) {
  return (list || []).map((x) => (x.id === item.id ? item : x));
}

export function removeById(list, id) {
  return (list || []).filter((x) => x.id !== id);
}

/** A family reminder typed on the reminders page, or null when the title or date is missing. */
export function makeReminderSafe({ title, remind_on }) {
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(String(remind_on || ''))) return null;
  return {
    id: `r_${Math.random().toString(36).slice(2, 10)}`,
    asset_id: null,
    title: String(title).slice(0, 160),
    remind_on,
    kind: 'family_reminder',
    as_written: '',
    source_letter_id: null,
    source_line: null,
    snoozed_until: null,
    done_at: null,
    created_at: new Date().toISOString(),
  };
}
