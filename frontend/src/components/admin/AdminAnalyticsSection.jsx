import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { adminApi } from '../../api/adminApi';
import Button from '../ui/Button';
import { Card, CardContent } from '../ui/Card';
import { EMSLoader } from '../loaders';

const STATUS_COLORS = {
  Pending: '#dda84f',
  'In Progress': '#3b82f6',
  Completed: '#22c55e',
  'On Hold': '#ef4444',
};
const DEPARTMENT_COLORS = [
  '#0f766e',
  '#2563eb',
  '#7c3aed',
  '#d97706',
  '#e11d48',
  '#0891b2',
  '#65a30d',
  '#c026d3',
  '#ea580c',
  '#475569',
  '#16a34a',
  '#4f46e5',
];
const AXIS_COLOR = '#71717a';
const GRID_COLOR = '#e4e4e7';
const TOOLTIP_STYLE = {
  backgroundColor: '#141416',
  border: '1px solid #27272a',
  borderRadius: '0.85rem',
  color: '#fafafa',
};

function formatDay(value) {
  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function ChartCard({ title, description, children }) {
  return (
    <Card className="min-w-0">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{description}</p>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function ChartEmptyState({ children }) {
  return (
    <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 px-5 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
      {children}
    </div>
  );
}

function stableDepartmentColor(item) {
  const key = String(item.department_id ?? item.department_name ?? '');
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = ((hash << 5) - hash + key.charCodeAt(index)) | 0;
  }
  return DEPARTMENT_COLORS[Math.abs(hash) % DEPARTMENT_COLORS.length];
}

function AnalyticsCharts({ analytics }) {
  const projectStatuses = Array.isArray(analytics?.project_statuses)
    ? analytics.project_statuses
    : [];
  const departments = Array.isArray(analytics?.department_distribution)
    ? analytics.department_distribution
    : [];
  const chartDepartments = departments.filter(
    (item) => Number(item.employee_count || 0) > 0
  );
  const trends = Array.isArray(analytics?.attendance_trends)
    ? analytics.attendance_trends
    : [];
  const projectTotal = projectStatuses.reduce((total, item) => total + Number(item.count || 0), 0);
  const employeeTotal = chartDepartments.reduce(
    (total, item) => total + Number(item.employee_count || 0),
    0
  );
  const hasAttendance = trends.some(
    (item) => Number(item.present_employees) > 0 || Number(item.activity_count) > 0
  );

  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-2">
      <ChartCard
        title="Project status"
        description="Live project counts by current overall status."
      >
        {projectTotal === 0 ? (
          <ChartEmptyState>No projects are available to chart yet.</ChartEmptyState>
        ) : (
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectStatuses} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="status"
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  allowDecimals={false}
                  width={38}
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  formatter={(value) => [value, 'Projects']}
                />
                <Bar dataKey="count" name="Projects" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {projectStatuses.map((item) => (
                    <Cell key={item.status} fill={STATUS_COLORS[item.status] || '#94a3b8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Employee distribution"
        description="Employees grouped by their current department assignment."
      >
        {employeeTotal === 0 ? (
          <ChartEmptyState>No employee department data is available yet.</ChartEmptyState>
        ) : (
          <div className="grid min-w-0 items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(145px,0.9fr)]">
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartDepartments}
                    dataKey="employee_count"
                    nameKey="department_name"
                    innerRadius="56%"
                    outerRadius="82%"
                    paddingAngle={2}
                    stroke="none"
                    animationDuration={500}
                  >
                    {chartDepartments.map((item) => (
                      <Cell
                        key={item.department_id ?? item.department_name}
                        fill={stableDepartmentColor(item)}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value, name) => {
                      const percentage = employeeTotal
                        ? ((Number(value) / employeeTotal) * 100).toFixed(1)
                        : '0.0';
                      return [`${value} (${percentage}%)`, name];
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="grid gap-2 sm:max-h-64 sm:overflow-y-auto sm:pr-1">
              {chartDepartments.map((item) => {
                const count = Number(item.employee_count || 0);
                const percentage = ((count / employeeTotal) * 100).toFixed(1);
                return (
                  <li
                    key={item.department_id ?? item.department_name}
                    className="flex min-w-0 items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: stableDepartmentColor(item) }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.department_name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                      {count} ({percentage}%)
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Attendance trends"
        description="Employees with valid recorded attendance each day. A zero means no valid attendance entry was recorded, not confirmed absence."
      >
        {!hasAttendance ? (
          <ChartEmptyState>No valid recorded attendance in this date range.</ChartEmptyState>
        ) : (
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends} margin={{ top: 8, right: 12, left: 0, bottom: 14 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDay}
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={18}
                  label={{ value: 'Date', position: 'insideBottom', offset: -8, fill: AXIS_COLOR, fontSize: 10 }}
                />
                <YAxis
                  allowDecimals={false}
                  width={48}
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  label={{ value: 'Employees', angle: -90, position: 'insideLeft', fill: AXIS_COLOR, fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={formatDay}
                  formatter={(value) => [value, 'Recorded employees']}
                />
                <Line
                  type="monotone"
                  dataKey="present_employees"
                  name="Recorded employees"
                  stroke="#2dd4bf"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#2dd4bf', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  animationDuration={500}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Workforce activity"
        description="Valid attendance sessions and legacy valid check-ins recorded each day; this is activity, not an absence measure."
      >
        {!hasAttendance ? (
          <ChartEmptyState>No valid attendance activity in this date range.</ChartEmptyState>
        ) : (
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends} margin={{ top: 8, right: 12, left: 0, bottom: 14 }}>
                <defs>
                  <linearGradient id="workforceActivityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#818cf8" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#818cf8" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDay}
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={18}
                  label={{ value: 'Date', position: 'insideBottom', offset: -8, fill: AXIS_COLOR, fontSize: 10 }}
                />
                <YAxis
                  allowDecimals={false}
                  width={48}
                  tick={{ fill: AXIS_COLOR, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  label={{ value: 'Activity', angle: -90, position: 'insideLeft', fill: AXIS_COLOR, fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={formatDay}
                  formatter={(value) => [value, 'Attendance activity']}
                />
                <Area
                  type="monotone"
                  dataKey="activity_count"
                  name="Attendance activity"
                  stroke="#818cf8"
                  strokeWidth={2.5}
                  fill="url(#workforceActivityFill)"
                  animationDuration={500}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>
    </div>
  );
}

export default function AdminAnalyticsSection() {
  const [days, setDays] = useState(7);
  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'analytics', days],
    queryFn: () => adminApi.getAnalytics({ days }),
    staleTime: 30_000,
  });

  return (
    <section className="space-y-4" aria-labelledby="admin-analytics-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800 dark:text-emerald-300">
            Analytics &amp; insights
          </p>
          <h2 id="admin-analytics-title" className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
            Workforce and project analytics
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Current organization distribution and recorded attendance activity.
          </p>
        </div>
        <div className="flex items-center gap-2" role="group" aria-label="Attendance date range">
          {[7, 30].map((range) => (
            <Button
              key={range}
              type="button"
              size="sm"
              variant={days === range ? 'primary' : 'secondary'}
              aria-pressed={days === range}
              onClick={() => setDays(range)}
            >
              {range} days
            </Button>
          ))}
        </div>
      </div>

      {isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300">
              {error?.normalized?.message || 'Unable to load Admin analytics.'}
            </p>
            <Button variant="primary" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <Card>
          <CardContent className="flex min-h-60 items-center justify-center p-6">
            <EMSLoader
              operation="analytics.charts"
              label="Rendering organization analytics…"
              sublabel="Aggregating workforce, attendance & project trends"
              size="lg"
              tone="admin"
              surface="minimal"
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {isFetching && (
            <div className="flex justify-end">
              <EMSLoader
                operation="analytics.charts"
                label="Updating analytics…"
                sublabel=""
                compact
                size="xs"
                tone="admin"
                surface="minimal"
                className="!p-1"
              />
            </div>
          )}
          <div className="spatial-chart-enter">
            <AnalyticsCharts analytics={data} />
          </div>
        </>
      )}
    </section>
  );
}
