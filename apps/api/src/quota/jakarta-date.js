export const QUOTA_TIMEZONE = "Asia/Jakarta";
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000; // WIB tidak memakai DST sejak 1988

const FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: QUOTA_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

/** Tanggal kalender resmi di Asia/Jakarta, dihitung_server (bukan dari perangkat). */
export function jakartaDate(now = new Date()) {
  const parts = Object.fromEntries(FORMATTER.formatToParts(now).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second)
  };
}

export function jakartaDateString(now = new Date()) {
  return jakartaDate(now).date;
}

/** ISO timestamp untuk 00:00 WIB berikutnya (reset kuota harian). */
export function nextJakartaResetIso(now = new Date()) {
  const { date } = jakartaDate(now);
  const [year, month, day] = date.split("-").map(Number);
  const nextMidnightUtc = Date.UTC(year, month - 1, day + 1, 0, 0, 0) - JAKARTA_OFFSET_MS;
  return new Date(nextMidnightUtc).toISOString();
}

/** ID dokumen kuota harian: {uid}_{YYYY-MM-DD}. */
export function quotaDocId(uid, date) {
  return `${uid}_${date}`;
}
