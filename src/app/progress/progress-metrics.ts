import type { Direction } from '../app.models';

export type PracticeOutcome = 'correct' | 'wrong' | 'complete';
export interface PracticeEvent {
  user_id: string;
  run_id: string;
  event_no: number;
  direction: Direction;
  outcome: PracticeOutcome;
  occurred_at: string;
}

type FlightTotals = { correct: number; wrong: number; completed: number; perfect: number };
const totals = (): FlightTotals => ({ correct: 0, wrong: 0, completed: 0, perfect: 0 });
const berlinDay = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Berlin',
});
const quickDay = new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const DAY_MS = 86_400_000;

function dayIndex(value: Date): number {
  const parts = berlinDay.formatToParts(value);
  const number = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === type)?.value);
  return Date.UTC(number('year'), number('month') - 1, number('day')) / DAY_MS;
}

export function progressMetrics(events: readonly PracticeEvent[], now: number) {
  const overall = totals();
  const split = { arrival: totals(), departure: totals() };
  const seen = new Set<string>();
  const activeDays = new Map<number, number>();
  const activeAccounts = new Set<string>();
  const byFlight = new Map<string, { direction: Direction; correct: number; wrong: number; complete: boolean }>();
  const today = dayIndex(new Date(now));
  let recentRight = 0;
  let recentWrong = 0;
  let previousRight = 0;
  let previousWrong = 0;
  for (const event of events) {
    const direction = event.direction;
    const outcome = event.outcome;
    const time = Date.parse(event.occurred_at);
    if (!Number.isFinite(time) || time > now || (direction !== 'arrival' && direction !== 'departure')
      || (outcome !== 'correct' && outcome !== 'wrong' && outcome !== 'complete')) continue;
    const flightId = `${event.user_id}:${event.run_id}`;
    const key = `${flightId}:${event.event_no}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const flight = byFlight.get(flightId) ?? { direction, correct: 0, wrong: 0, complete: false };
    if (flight.direction !== direction) continue;
    byFlight.set(flightId, flight);
    if (outcome === 'complete') { flight.complete = true; continue; }
    flight[outcome]++;
    overall[outcome]++;
    split[direction][outcome]++;
    const day = dayIndex(new Date(time));
    activeDays.set(day, (activeDays.get(day) ?? 0) + 1);
    if (day >= today - 6) {
      activeAccounts.add(event.user_id);
      if (outcome === 'correct') recentRight++; else recentWrong++;
    } else if (day >= today - 13) {
      if (outcome === 'correct') previousRight++; else previousWrong++;
    }
  }
  for (const flight of byFlight.values()) {
    if (!flight.complete || flight.correct + flight.wrong === 0) continue;
    overall.completed++;
    split[flight.direction].completed++;
    if (flight.wrong === 0) {
      overall.perfect++;
      split[flight.direction].perfect++;
    }
  }
  const rated = overall.correct + overall.wrong;
  const ratio = (correct: number, wrong: number) => correct + wrong > 0 ? Math.round(correct * 100 / (correct + wrong)) : null;
  const rawDays = Array.from({ length: 14 }, (_, index) => {
    const day = today - 13 + index;
    const date = new Date(day * DAY_MS);
    return { day, label: quickDay.format(date).replace(/\.$/, ''), date: fullDay.format(date), count: activeDays.get(day) ?? 0 };
  });
  const max = Math.max(1, ...rawDays.map(x => x.count));
  let streak = 0;
  for (let day = today - (activeDays.has(today) ? 0 : 1); activeDays.has(day); day--) streak++;
  return {
    ...overall, rated, split, streak, activeUsers: activeAccounts.size,
    accuracy: ratio(overall.correct, overall.wrong),
    recentAccuracy: ratio(recentRight, recentWrong), previousAccuracy: ratio(previousRight, previousWrong),
    recentRated: recentRight + recentWrong, previousRated: previousRight + previousWrong,
    activeLastSeven: rawDays.slice(-7).filter(x => x.count > 0).length,
    activity: rawDays.map(x => ({ ...x, height: x.count * 100 / max })),
  };
}

export type ProgressMetrics = ReturnType<typeof progressMetrics>;
