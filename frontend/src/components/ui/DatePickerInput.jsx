import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseDdmmyyyy(str) {
  const m = String(str || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (yyyy < 2000 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const d = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (d.getUTCFullYear() !== yyyy || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) {
    return null;
  }
  return { yyyy, mm, dd, iso: `${m[3]}-${m[2]}-${m[1]}` };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export default function DatePickerInput({
  value,
  onChange,
  maxIso,
  placeholder = 'DD-MM-YYYY',
  ariaLabel,
  className = '',
}) {
  const containerRef = useRef(null);
  const [open, setOpen] = useState(false);

  const initialParts = parseDdmmyyyy(value) || parseDdmmyyyy(
    maxIso ? `${maxIso.slice(8, 10)}-${maxIso.slice(5, 7)}-${maxIso.slice(0, 4)}` : ''
  );
  const [fallbackDate] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [viewYear, setViewYear] = useState(() => initialParts?.yyyy || fallbackDate.year);
  const [viewMonth, setViewMonth] = useState(() => (initialParts?.mm ? initialParts.mm - 1 : fallbackDate.month)); // 0-indexed

  useEffect(() => {
    if (!open) return undefined;
    const onDocMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const openPopover = () => {
    const parsed = parseDdmmyyyy(value);
    if (parsed) {
      setViewYear(parsed.yyyy);
      setViewMonth(parsed.mm - 1);
    }
    setOpen(true);
  };

  const firstDayOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
  const selectedIso = parseDdmmyyyy(value)?.iso || null;
  const maxYear = maxIso ? Number(maxIso.slice(0, 4)) : fallbackDate.year;

  const shiftMonth = (delta) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    if (y >= 2000 && y <= maxYear) {
      setViewMonth(m);
      setViewYear(y);
    }
  };

  const selectDay = (day) => {
    const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
    if (maxIso && iso > maxIso) return;
    onChange(`${pad2(day)}-${pad2(viewMonth + 1)}-${viewYear}`);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          placeholder={placeholder}
          maxLength={10}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              openPopover();
            }
          }}
          className="min-h-10 w-48 rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface)] pl-3 pr-9 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--portal-ring)]"
        />
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openPopover())}
          aria-label={`Open ${ariaLabel || 'date'} calendar`}
          aria-expanded={open}
          className="absolute right-2 rounded-lg p-1 text-slate-500 hover:bg-[var(--portal-surface-soft)] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
        >
          <Calendar className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={`${ariaLabel || 'Date'} picker`}
          className="animate-modal-enter absolute right-0 sm:left-0 z-50 mt-2 w-72 rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface)] p-3.5 shadow-2xl"
        >
          {/* Month / Year Navigation */}
          <div className="mb-3 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-[var(--portal-surface-soft)] dark:text-slate-300 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Calendar month"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="rounded-lg border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {MONTHS.map((label, idx) => (
                  <option key={label} value={idx}>{label.slice(0, 3)}</option>
                ))}
              </select>
              <select
                aria-label="Calendar year"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-lg border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {Array.from({ length: maxYear - 2000 + 1 }, (_, i) => maxYear - i).map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-[var(--portal-surface-soft)] dark:text-slate-300 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="py-1">{wd}</span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
            {Array.from({ length: firstDayOfMonth }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
              const isFuture = Boolean(maxIso && iso > maxIso);
              const isSelected = selectedIso === iso;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={isFuture}
                  onClick={() => selectDay(day)}
                  className={`h-8 w-full rounded-lg font-medium tabular-nums transition-colors ${
                    isFuture
                      ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                      : isSelected
                        ? 'bg-[var(--portal-accent)] text-[var(--portal-accent-ink)] font-semibold cursor-pointer'
                        : 'text-slate-800 hover:bg-[var(--portal-surface-soft)] dark:text-slate-200 cursor-pointer'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
