import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  useStatsMonthly,
  useStatsStreaks,
  useStatsToday,
  useStatsWeekly,
} from '@cockpit-app/habits-data-access';
import { PageHeader, SectionHeading } from '@cockpit-app/habits-ui';

export function StatsPage() {
  const { data: todayStats, isLoading: todayLoading } = useStatsToday();
  const { data: weeklyStats, isLoading: weeklyLoading } = useStatsWeekly();
  const { data: streaks, isLoading: streaksLoading } = useStatsStreaks();
  const { data: monthly } = useStatsMonthly();

  return (
    <div className="container mx-auto space-y-8 px-4 py-6">
      <PageHeader title="Stats" />

      <section aria-labelledby="today-heading">
        <SectionHeading id="today-heading" className="mb-2">
          Today
        </SectionHeading>
        {todayLoading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : (
          <div
            data-testid="today-completion"
            className="text-primary text-6xl font-bold"
          >
            {todayStats ? `${Math.round(todayStats.completion_pct)}%` : '—'}
          </div>
        )}
      </section>

      <section aria-labelledby="weekly-heading">
        <SectionHeading id="weekly-heading" className="mb-4">
          This Week
        </SectionHeading>
        {weeklyLoading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weeklyStats ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip formatter={(value) => [String(value), 'Completions']} />
              <Bar
                dataKey="count"
                fill="hsl(var(--primary))"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>

      <section aria-labelledby="streaks-heading">
        <SectionHeading id="streaks-heading" className="mb-4">
          Streak Ranking
        </SectionHeading>
        {streaksLoading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : (
          <ol className="space-y-2">
            {(streaks ?? [])
              .slice()
              .sort((a, b) => b.current_streak - a.current_streak)
              .map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="flex items-center gap-1 font-semibold text-orange-500">
                    🔥 {item.current_streak}
                  </span>
                </li>
              ))}
            {(streaks ?? []).length === 0 && (
              <li className="text-muted-foreground text-sm">
                No streak data yet.
              </li>
            )}
          </ol>
        )}
      </section>

      {monthly && (
        <section aria-labelledby="highlights-heading">
          <SectionHeading id="highlights-heading" className="mb-4">
            Monthly Highlights
          </SectionHeading>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {monthly.longest_streak_habit && (
              <div className="rounded-lg border p-4">
                <p className="text-muted-foreground text-sm">Longest Streak</p>
                <p className="font-semibold">{monthly.longest_streak_habit}</p>
                <p className="text-primary text-2xl font-bold">
                  {monthly.longest_streak} days
                </p>
              </div>
            )}
            {monthly.most_consistent_habit && (
              <div className="rounded-lg border p-4">
                <p className="text-muted-foreground text-sm">Most Consistent</p>
                <p className="font-semibold">{monthly.most_consistent_habit}</p>
                <p className="text-primary text-2xl font-bold">
                  {monthly.consistency_rate != null
                    ? `${Math.round(monthly.consistency_rate)}%`
                    : '—'}
                </p>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
