import { CheckCircle2, AlertCircle } from 'lucide-react';
import LoaderRenderer from './LoaderRenderer';
import { getLoaderConfig } from './loaderRegistry';
import CoreStaffLogo from '../brand/CoreStaffLogo';

const SURFACE_CLASSES = {
  glass:
    'rounded-2xl border border-neutral-200/80 dark:border-neutral-800/90 bg-white/85 dark:bg-[#131419]/88 backdrop-blur-md shadow-sm',
  dark:
    'rounded-2xl border border-white/10 bg-gradient-to-br from-[#1b1c20] via-[#121318] to-[#0b0c10] text-white shadow-lg',
  minimal: 'bg-transparent',
};

export function EMSLoader({
  operation,
  variant,
  size = 'md',
  label,
  sublabel,
  progress,
  surface = 'glass',
  tone = 'employee',
  compact = false,
  className = '',
}) {
  const config = getLoaderConfig(operation || variant);
  const displayLabel = label ?? config.label;
  const displaySublabel = sublabel ?? config.sublabel;
  const hasRealProgress = typeof progress === 'number' && Number.isFinite(progress);
  const clampedProgress = hasRealProgress ? Math.max(0, Math.min(100, Math.round(progress))) : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`ems-loader-enter flex ${
        compact ? 'flex-row items-center gap-3.5 px-4 py-3' : 'flex-col items-center justify-center gap-3 px-6 py-7 text-center'
      } ${SURFACE_CLASSES[surface] || SURFACE_CLASSES.glass} ${className}`}
    >
      <LoaderRenderer
        variant={variant}
        operation={operation}
        size={size}
        tone={tone}
      />

      {(displayLabel || displaySublabel || hasRealProgress) && (
        <div className={compact ? 'min-w-0 flex-1 text-left' : 'max-w-xs space-y-1'}>
          {displayLabel && (
            <p
              className={`text-sm font-medium tracking-tight ${
                surface === 'dark' ? 'text-white' : 'text-neutral-900 dark:text-neutral-100'
              }`}
            >
              {displayLabel}
            </p>
          )}
          {displaySublabel && (
            <p
              className={`text-xs ${
                surface === 'dark' ? 'text-neutral-400' : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {displaySublabel}
            </p>
          )}
          {hasRealProgress && (
            <div className="pt-1.5 w-full">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-[width] duration-300 ease-out"
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                {clampedProgress}%
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PageLoader({
  operation = 'page.transition',
  variant,
  label,
  sublabel,
  fullScreen = false,
  tone = 'employee',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-4 px-4 ${
        fullScreen
          ? 'min-h-screen bg-[var(--portal-page)]'
          : 'min-h-[52vh] py-12'
      }`}
    >
      {fullScreen && (
        <CoreStaffLogo
          variant="full"
          size="lg"
          surface={tone === 'admin' ? 'dark' : 'auto'}
          showTagline
        />
      )}
      <EMSLoader
        operation={operation}
        variant={variant}
        size="lg"
        label={label}
        sublabel={sublabel}
        tone={tone}
        surface="glass"
        className="w-full max-w-sm"
      />
    </div>
  );
}

export function SectionLoader({
  operation,
  variant,
  label,
  sublabel,
  tone = 'employee',
  rows = 3,
  showSkeleton = true,
  className = '',
}) {
  return (
    <div className={`space-y-4 p-5 ${className}`} role="status" aria-live="polite">
      <EMSLoader
        operation={operation}
        variant={variant}
        size="sm"
        label={label}
        sublabel={sublabel}
        tone={tone}
        compact
        surface="glass"
      />
      {showSkeleton && rows > 0 && (
        <div className="space-y-2.5 px-1" aria-hidden="true">
          {Array.from({ length: rows }).map((_, idx) => (
            <div
              key={idx}
              className="portal-skeleton h-9 rounded-xl"
              style={{ opacity: Math.max(0.35, 1 - idx * 0.16) }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ProcessingOverlay({
  open,
  status = 'loading', // 'loading' | 'success' | 'error'
  operation,
  variant,
  label,
  sublabel,
  successLabel = 'Completed successfully',
  errorLabel = 'Operation failed',
  tone = 'employee',
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/35 dark:bg-black/60 backdrop-blur-xs px-4"
      role="dialog"
      aria-modal="true"
      aria-live="assertive"
    >
      <div className="ems-loader-enter w-full max-w-xs rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-white/95 dark:bg-[#131419]/95 p-6 text-center shadow-2xl backdrop-blur-md">
        {status === 'loading' ? (
          <EMSLoader
            operation={operation}
            variant={variant}
            size="lg"
            label={label}
            sublabel={sublabel}
            tone={tone}
            surface="minimal"
            className="!p-0"
          />
        ) : status === 'success' ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {successLabel}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {errorLabel}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function InlineLoader({
  variant = 'multi-stage-circular-progress',
  size = 'xs',
  tone = 'employee',
  className = '',
}) {
  return (
    <LoaderRenderer
      variant={variant}
      size={size}
      tone={tone}
      className={className}
    />
  );
}
