export function Card({ children, interactive = false, className = '', ...props }) {
  return (
    <div
      className={`enterprise-card ${interactive ? 'enterprise-card-interactive' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return (
    <div
      className={`px-6 py-4 border-b border-[var(--portal-line)] flex items-center justify-between gap-4 ${className}`}
    >
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`text-base font-semibold text-slate-900 dark:text-slate-100 ${className}`}>
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = '' }) {
  return (
    <p className={`text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed ${className}`}>{children}</p>
  );
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-6 ${className}`}>{children}</div>;
}
