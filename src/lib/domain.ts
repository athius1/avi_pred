export type Round = {
  round_id: string;
  start_time_utc: string;
  multiplier: number;
  source: "Manual" | "Excel import";
  notes: string;
  import_batch_id: string | null;
  created_at: string;
};

export type ImportBatch = {
  batch_id: string;
  filename: string;
  imported_at: string;
  timezone: string;
  rows_seen: number;
  rows_accepted: number;
  rows_rejected: number;
};

export type Candidate = {
  rowNumber: number;
  startTime: string | null;
  multiplier: number | null;
  notes: string;
  errors: string[];
  duplicate: boolean;
};

export function wallTimeToIso(value: string, timeZone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) throw new Error("Enter a date and time in YYYY-MM-DD HH:MM:SS format.");

  const [, year, month, day, hour, minute, second = "0"] = match;
  const parts = [year, month, day, hour, minute, second].map(Number);
  const [y, mo, d, h, mi, s] = parts;
  const desired = Date.UTC(y, mo - 1, d, h, mi, s);
  const checkDate = new Date(desired);
  if (
    checkDate.getUTCFullYear() !== y ||
    checkDate.getUTCMonth() !== mo - 1 ||
    checkDate.getUTCDate() !== d ||
    checkDate.getUTCHours() !== h ||
    checkDate.getUTCMinutes() !== mi ||
    checkDate.getUTCSeconds() !== s
  ) {
    throw new Error("Enter a valid calendar date and time.");
  }

  let timestamp = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const formatted = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const values = Object.fromEntries(formatted.map(({ type, value }) => [type, value]));
    const observed = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second),
    );
    const correction = desired - observed;
    if (correction === 0) break;
    timestamp += correction;
  }

  const resolved = new Date(timestamp);
  const displayed = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(resolved);
  const formatted = Object.fromEntries(displayed.map(({ type, value }) => [type, value]));
  if (
    Number(formatted.year) !== y ||
    Number(formatted.month) !== mo ||
    Number(formatted.day) !== d ||
    Number(formatted.hour) !== h ||
    Number(formatted.minute) !== mi ||
    Number(formatted.second) !== s
  ) {
    throw new Error("This local time does not exist in the selected timezone.");
  }
  return resolved.toISOString();
}

export function isoToWallTime(value: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
}

export function formatDateTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatNumber(value: number, digits = 2): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

export function sameRoundKey(timestamp: string, multiplier: number): string {
  return `${new Date(timestamp).toISOString()}|${Number(multiplier).toFixed(4)}`;
}

export function calculateStreaks(rounds: Round[], threshold: number) {
  let current = 0;
  let longest = 0;
  const chronological = [...rounds].sort(
    (a, b) => new Date(a.start_time_utc).getTime() - new Date(b.start_time_utc).getTime(),
  );
  for (const round of chronological) {
    if (round.multiplier < threshold) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
  }
  return { longest, latest: current };
}

export function getTimeZoneOptions(): string[] {
  const options = [
    "UTC",
    "Africa/Kampala",
    "Africa/Nairobi",
    "Africa/Lagos",
    "Africa/Johannesburg",
    "Europe/London",
    "Europe/Paris",
    "America/New_York",
    "America/Chicago",
    "America/Los_Angeles",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Singapore",
    "Australia/Sydney",
  ];
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return options.includes(local) ? options : [local, ...options];
}
