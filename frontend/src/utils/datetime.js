export const IST_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET = '+05:30';

function getIstParts(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }
  return parts;
}

/**
 * Format an ISO timestamp as a readable Asia/Kolkata calendar date.
 */
export function formatIstDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Format a single ISO timestamp as HH:MM in Asia/Kolkata.
 */
export function formatIstTime(isoString) {
  if (!isoString) return '';
  const parts = getIstParts(isoString);
  if (!parts) return '';
  return `${parts.hour}:${parts.minute}`;
}

/**
 * Format a [start, end) ISO range in Asia/Kolkata, e.g. "10:00 – 11:00 IST".
 */
export function formatIstTimeRange(startIso, endIso) {
  const start = formatIstTime(startIso);
  const end = formatIstTime(endIso);
  if (!start || !end) return '';
  return `${start} – ${end} IST`;
}

/**
 * Serialize a calendar date (YYYY-MM-DD) and wall-clock time (HH:MM or HH:MM:SS)
 * into an explicit Asia/Kolkata ISO-8601 string with +05:30 offset.
 */
export function toIstIsoString(dateStr, timeStr) {
  if (typeof dateStr !== 'string' || typeof timeStr !== 'string') {
    throw new Error('Date and time must be strings.');
  }

  const trimmedDate = dateStr.trim();
  const trimmedTime = timeStr.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    throw new Error('Date must be formatted as YYYY-MM-DD.');
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(trimmedTime)) {
    throw new Error('Time must be formatted as HH:MM.');
  }

  const normalizedTime = trimmedTime.length === 5 ? `${trimmedTime}:00` : trimmedTime;
  return `${trimmedDate}T${normalizedTime}${IST_OFFSET}`;
}

/**
 * Return today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function todayIstDate(now = new Date()) {
  const parts = getIstParts(now);
  if (!parts) return '';
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Extract IST YYYY-MM-DD date and HH:MM start/end values from ISO timestamps.
 */
export function extractIstDateAndTimes(startIso, endIso) {
  const startParts = getIstParts(startIso);
  const endParts = getIstParts(endIso);
  if (!startParts || !endParts) {
    return { date: '', startTime: '', endTime: '' };
  }

  return {
    date: `${startParts.year}-${startParts.month}-${startParts.day}`,
    startTime: `${startParts.hour}:${startParts.minute}`,
    endTime: `${endParts.hour}:${endParts.minute}`,
  };
}
