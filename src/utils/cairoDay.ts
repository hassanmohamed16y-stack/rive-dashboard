/** Exact instants of an Africa/Cairo calendar day ("YYYY-MM-DD"), so a card and the list it opens agree to the second (daylight saving included). */
const TZ = "Africa/Cairo";

const cairoParts = (t: number) => {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};

/** First instant of the Cairo day (ISO, UTC). */
export function cairoDayStartIso(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  // Cairo is UTC+2 or UTC+3: the start of the day is one of these two candidates (and the day before / after never matches both)
  for (const offsetHours of [2, 3]) {
    const t = Date.UTC(y, m - 1, d) - offsetHours * 3_600_000;
    const c = cairoParts(t);
    if (c.day === day && c.hour === 0) {
      // make sure it is the FIRST instant of that day (an hour earlier is the previous day)
      if (cairoParts(t - 3_600_000).day !== day) return new Date(t).toISOString();
    }
  }
  return new Date(Date.UTC(y, m - 1, d) - 2 * 3_600_000).toISOString();
}

/** Last millisecond of the Cairo day (ISO, UTC). */
export function cairoDayEndIso(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return new Date(new Date(cairoDayStartIso(next)).getTime() - 1).toISOString();
}
