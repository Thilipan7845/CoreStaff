const BADGE_VARIANTS = {
  default:
    'bg-neutral-100 text-neutral-700 border-neutral-200/80 dark:bg-neutral-800/80 dark:text-neutral-300 dark:border-neutral-700/80',
  solid:
    'bg-[#141416] text-white border-[#141416] dark:bg-white dark:text-[#141416] dark:border-white',
  admin:
    'bg-[#fdf3df] text-[#925c0b] border-[#f2d6a2] dark:bg-[#dda84f]/15 dark:text-[#fbbf24] dark:border-[#dda84f]/30',
  accent:
    'bg-[var(--portal-accent-soft)] text-[var(--portal-accent-strong)] border-transparent',
  info:
    'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700',
  success:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
  warning:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  danger:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
};

export default function Badge({ children, variant = 'default', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default
      } ${className}`}
    >
      {children}
    </span>
  );
}
