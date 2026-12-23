import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Star } from 'lucide-react';
import {
  type HabitReport,
  useHabitReport,
} from '@cockpit-app/habits-data-access';
import {
  HABIT_ICONS,
  PageHeader,
  ProgressBar,
  SectionHeading,
  Spinner,
} from '@cockpit-app/habits-ui';
import { Button } from '@cockpit-app/shared-react-ui';
import { parseReportPeriod } from './reportPeriod';
import { WithToday } from './WithToday';
import {
  formatChange,
  formatDay,
  formatNumbersLine,
  formatPercent,
  formatPerfectDays,
  formatPp,
  formatRange,
  formatStreak,
  journalMarkdown,
  reportMarkdown,
} from './reportMarkdown';

interface CopyButtonProps {
  text: string;
  label: string;
}

function CopyButton({ text, label }: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  }
  return (
    <Button variant="outline" size="sm" onClick={() => void copy()}>
      {state === 'copied'
        ? 'Copied'
        : state === 'failed'
          ? 'Copy failed'
          : label}
    </Button>
  );
}

const RING_RADIUS = 52;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

interface CompletionRingProps {
  summary: HabitReport['summary'];
}

function CompletionRing({ summary }: CompletionRingProps) {
  const filled = (summary.rate ?? 0) * RING_LENGTH;
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle
          cx="60"
          cy="60"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="10"
          className="stroke-muted"
        />
        <circle
          cx="60"
          cy="60"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${RING_LENGTH}`}
          className="stroke-primary"
        />
      </svg>
      <div
        data-testid="completion-rate"
        className="absolute inset-0 flex items-center justify-center text-2xl font-bold"
      >
        {formatPercent(summary.rate)}
      </div>
    </div>
  );
}

interface SummaryProps {
  report: HabitReport;
}

function Summary({ report }: SummaryProps) {
  const { summary } = report;
  return (
    <section aria-label="Summary" className="flex items-center gap-6">
      <CompletionRing summary={summary} />
      <div className="flex flex-col gap-1">
        <p data-testid="completion-count" className="text-lg font-semibold">
          {summary.done}/{summary.due} done
        </p>
        {summary.change_pp !== null && (
          <p className="text-muted-foreground text-sm">
            {formatPp(summary.change_pp)} vs previous period
          </p>
        )}
        <p className="text-muted-foreground text-sm">
          {formatPerfectDays(summary.perfect_days)}
        </p>
      </div>
    </section>
  );
}

export function ReportPage() {
  return <WithToday>{(today) => <ReportContent today={today} />}</WithToday>;
}

interface ReportContentProps {
  today: string;
}

function ReportContent({ today }: ReportContentProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { from, to } = parseReportPeriod(searchParams, today);
  const { data: report, isLoading, isError } = useHabitReport(from, to);

  function setPeriod(next: { from: string; to: string }) {
    setSearchParams(next, { replace: true });
  }

  return (
    <div className="container mx-auto flex flex-col gap-8 px-4 py-6">
      <PageHeader
        title="Report"
        description={formatRange(from, to)}
        actions={
          report && (
            <CopyButton
              text={reportMarkdown(report)}
              label="Copy as Markdown"
            />
          )
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm">
          From
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) =>
              e.target.value && setPeriod({ from: e.target.value, to })
            }
            className="bg-background rounded-md border px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          To
          <input
            type="date"
            value={to}
            min={from}
            max={today}
            onChange={(e) =>
              e.target.value && setPeriod({ from, to: e.target.value })
            }
            className="bg-background rounded-md border px-2 py-1"
          />
        </label>
      </div>

      {isLoading && <Spinner />}
      {isError && (
        <p role="alert" className="text-destructive">
          The report could not be loaded.
        </p>
      )}

      {report && (
        <>
          <Summary report={report} />

          <section aria-labelledby="habits-heading">
            <SectionHeading id="habits-heading" className="mb-3">
              Habits
            </SectionHeading>
            {report.habits.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No Habits in this period.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {report.habits.map((h) => {
                  const Icon = HABIT_ICONS[h.icon] ?? Star;
                  return (
                    <li key={h.habit_id}>
                      <Link
                        to={`/habits/${h.habit_id}`}
                        data-testid="report-row"
                        className="block flex flex-col gap-2 rounded-lg border p-3"
                      >
                        <div className="flex items-center gap-3">
                          <Icon size={20} aria-hidden="true" />
                          <span className="flex-1 font-medium">{h.name}</span>
                          <span className="text-muted-foreground text-sm">
                            {formatChange(h)}
                          </span>
                          <span className="font-semibold">
                            {h.done}/{h.due}
                          </span>
                        </div>
                        <ProgressBar
                          value={h.done}
                          max={h.due}
                          aria-label={`${h.name} completion`}
                        />
                        {h.streak && (
                          <p className="text-muted-foreground text-xs">
                            {formatStreak(h.streak)}
                          </p>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {report.numbers.length > 0 && (
            <section aria-labelledby="numbers-heading">
              <SectionHeading id="numbers-heading" className="mb-3">
                Numbers
              </SectionHeading>
              <ul className="flex flex-col gap-2">
                {report.numbers.map((n) => (
                  <li
                    key={n.habit_id}
                    className="rounded-lg border p-3 text-sm"
                  >
                    <span className="font-medium">
                      {n.name}
                      {n.unit ? ` (${n.unit})` : ''}
                    </span>
                    : {formatNumbersLine(n)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.journal.length > 0 && (
            <section aria-labelledby="journal-heading">
              <SectionHeading id="journal-heading" className="mb-3">
                Journal
              </SectionHeading>
              <div className="flex flex-col gap-4">
                {report.journal.map((b) => (
                  <div
                    key={b.habit_id}
                    className="flex flex-col gap-2 rounded-lg border p-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium">{b.name}</h3>
                      {b.entries.length > 0 && (
                        <CopyButton
                          text={journalMarkdown(b)}
                          label={`Copy ${b.name} as Markdown`}
                        />
                      )}
                    </div>
                    {b.entries.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        No entries in this period.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1 text-sm">
                        {b.entries.map((e) => (
                          <li key={e.date}>
                            {formatDay(e.date)}: {e.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
