export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] text-neutral-500 dark:text-neutral-400 shadow-xs">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
