import { InlineLoader } from '../loaders';

const VARIANTS = {
  primary: 'light-primary-button border',
  secondary:
    'bg-[var(--portal-surface)] text-neutral-800 hover:bg-[var(--portal-surface-soft)] dark:text-neutral-100 border border-[var(--portal-line)] shadow-xs',
  ghost:
    'bg-transparent text-neutral-600 hover:bg-neutral-100/80 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/8 dark:hover:text-neutral-100 border border-transparent',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 active:translate-y-px dark:bg-rose-600 dark:hover:bg-rose-500 border border-rose-700/80 shadow-xs',
};

const SIZES = {
  sm: 'h-8 px-3.5 text-xs rounded-full gap-1.5',
  md: 'h-9.5 px-4 text-sm rounded-full gap-2',
  lg: 'h-11 px-5 text-sm rounded-full gap-2',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingVariant,
  disabled = false,
  icon: Icon,
  className = '',
  type = 'button',
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 hover:-translate-y-px active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--portal-accent-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-950 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <InlineLoader variant={loadingVariant} size={16} className="shrink-0" />
      ) : Icon ? (
        <Icon className="h-4 w-4 shrink-0" />
      ) : null}
      {children}
    </button>
  );
}
