import { forwardRef, useId } from 'react';
import { ChevronDown } from 'lucide-react';

const Select = forwardRef(function Select(
  { label, error, hint, children, className = '', id, required, ...props },
  ref
) {
  const generatedId = useId();
  const selectId = id || props.name || generatedId;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5"
        >
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined}
          className={`w-full h-10 appearance-none rounded-xl border bg-white dark:bg-[var(--portal-surface-soft)] pl-3.5 pr-9 text-sm text-slate-900 dark:text-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--portal-ring)] ${
            error
              ? 'border-rose-500 focus:border-rose-500'
              : 'border-[var(--portal-line)] focus:border-neutral-900 dark:focus:border-neutral-400'
          } disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-600 dark:disabled:text-slate-300 disabled:cursor-not-allowed ${className}`}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 dark:text-slate-400" />
      </div>
      {error ? (
        <p id={`${selectId}-error`} className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p id={`${selectId}-hint`} className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{hint}</p>
      ) : null}
    </div>
  );
});

export default Select;
