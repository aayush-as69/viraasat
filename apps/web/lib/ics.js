// Privacy-safe calendar export, generated in the browser. Every event has the same generic title and
// description: no names, institutions, amounts, claim details or letter text ever go into the file.
// Mirrors the API's /v1/cases/{id}/reminders.ics for saved workspaces. Tested in tests/unit/ics.test.js.

export const ICS_TITLE = 'Viraasat reminder';
export const ICS_DESCRIPTION = 'Open Viraasat to see this reminder.';

function stamp(now) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function dayAfter(yyyymmdd) {
  const y = +yyyymmdd.slice(0, 4);
  const m = +yyyymmdd.slice(4, 6);
  const d = +yyyymmdd.slice(6, 8);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, '');
}

/** A UID that does not reveal the reminder's id or content: a short non-reversible hash of the id. */
export function opaqueUid(id) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const ch of String(id)) {
    const c = ch.codePointAt(0);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}@viraasat`;
}

/**
 * @param {Array} reminders reminders from state.reminders ({id, remind_on, snoozed_until, done_at, ...})
 * @param {{now?: Date}} opts
 * @returns {string} an iCalendar document with CRLF line endings
 */
export function buildIcs(reminders, { now = new Date() } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Viraasat//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const r of reminders || []) {
    if (r.done_at) continue;
    const date = String(r.snoozed_until || r.remind_on || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const day = date.replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${opaqueUid(r.id)}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${dayAfter(day)}`,
      `SUMMARY:${ICS_TITLE}`,
      `DESCRIPTION:${ICS_DESCRIPTION}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function countExportable(reminders) {
  return (reminders || []).filter((r) => !r.done_at && /^\d{4}-\d{2}-\d{2}$/.test(String(r.snoozed_until || r.remind_on || ''))).length;
}
