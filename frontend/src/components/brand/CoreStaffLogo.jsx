import coreStaffMark from '../../assets/corestaff-mark.png';

/**
 * Official CoreStaff People C Brand Logo.
 * Uses the approved transparent People C symbol with balanced CoreStaff wordmark.
 */
export default function CoreStaffLogo({
  variant = 'full',
  size = 'md',
  surface = 'auto',
  subtitle,
  showTagline = false,
  className = '',
}) {
  const iconSizes = {
    xs: 'h-6 w-6',
    sm: 'h-7 w-7',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
    xl: 'h-14 w-14',
  };

  const textSizes = {
    xs: 'text-sm',
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
    xl: 'text-2xl',
  };

  const coreColor =
    surface === 'dark'
      ? 'text-white'
      : surface === 'light'
        ? 'text-[#0c2338]'
        : 'text-[#0c2338] dark:text-white';

  const subtitleColor =
    surface === 'dark'
      ? 'text-[#94a3b8]'
      : surface === 'light'
        ? 'text-neutral-500'
        : 'text-neutral-500 dark:text-neutral-400';

  if (variant === 'mark') {
    return (
      <img
        src={coreStaffMark}
        alt="CoreStaff"
        className={`${iconSizes[size] || iconSizes.md} shrink-0 object-contain select-none ${className}`}
        draggable="false"
      />
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 select-none ${className}`}>
      <img
        src={coreStaffMark}
        alt=""
        aria-hidden="true"
        className={`${iconSizes[size] || iconSizes.md} shrink-0 object-contain`}
        draggable="false"
      />
      <div className="min-w-0 leading-tight">
        <div className={`font-bold tracking-tight truncate ${textSizes[size] || textSizes.md}`}>
          <span className={coreColor}>Core</span>
          <span className="text-[#69be28]">Staff</span>
        </div>
        {subtitle ? (
          <p className={`text-[11px] font-medium truncate ${subtitleColor}`}>{subtitle}</p>
        ) : showTagline ? (
          <p className={`text-[10px] font-medium tracking-wide truncate ${subtitleColor}`}>
            Manage &bull; Grow &bull; Succeed
          </p>
        ) : null}
      </div>
    </div>
  );
}
