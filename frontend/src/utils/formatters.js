export function getInitials(name) {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getFirstName(name) {
  if (!name || typeof name !== 'string') return 'Employee';
  const first = name.trim().split(/\s+/)[0];
  return first || 'Employee';
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/**
 * Formats a naive YYYY-MM-DD date string without browser timezone shifting.
 */
export function formatDateOnly(value) {
  if (!value) return '—';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return formatDate(value);
  const [, y, m, d] = match;
  const utcDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(utcDate);
}

/**
 * Formats naive IST datetime strings returned by FastAPI (first_check_in, latest_check_out)
 * directly as IST without shifting by browser local timezone.
 */
export function formatNaiveIstTime(value) {
  if (!value) return '—';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return String(value);
  const [, y, m, d, hh, mm, ss = '00'] = match;
  // Construct UTC instant shifted by +05:30? Easier: format with timeZone:'UTC' using exact components
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt) + ' IST'
  );
}

/**
 * Formats naive UTC datetime strings from /attendance/sessions (login_time_utc, logout_time_utc)
 * into Asia/Kolkata (IST) to match backend attendance timezone.
 */
export function formatUtcToIstDateTime(value) {
  if (!value) return '—';
  const raw = String(value).trim();
  const isoUtc = raw.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(raw) ? raw : `${raw}Z`;
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return raw;
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

export function formatHours(hours) {
  if (hours === null || hours === undefined) return '—';
  const num = Number(hours);
  if (Number.isNaN(num)) return '—';
  return `${num.toFixed(2)} hrs`;
}

export function displayValue(value, fallback = 'Not assigned') {
  if (value === null || value === undefined || value === '') return fallback;
  return value;
}
