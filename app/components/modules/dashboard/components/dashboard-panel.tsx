export function DashboardPanel({
  title,
  subtitle,
  children,
  action,
  className = "",
  headerClassName = "",
  bodyClassName = ""
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`dashboard-card min-w-0 border border-line bg-white shadow-sm ${className}`}>
      <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5 ${headerClassName}`}>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className={`min-w-0 p-4 sm:p-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function AnalyticsCard({
  title,
  subtitle,
  action,
  children,
  className = ""
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`dashboard-card min-w-0 border border-line bg-white p-4 shadow-sm sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-normal sm:text-2xl">{title}</h2>
          <p className="mt-1 text-sm text-slate-500 sm:text-base">{subtitle}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
