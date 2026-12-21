// One or two controllers share a price. The other tiers can be set independently.
export type Rates = Record<2 | 3 | 4, number>
export const defaultRates: Record<Session['consoleType'], Rates> = {
  PS4: { 2: 14000, 3: 16500, 4: 19000 },
  PS5: { 2: 17000, 3: 19500, 4: 22000 },
}

// A session keeps its original rate; endTime and finalAmount are reserved for completed sessions.
export type Session = {
  id: string;
  screenNumber: number;
  consoleType: 'PS4' | 'PS5';
  controllers: 1 | 2 | 3 | 4;
  startTime: Date;
  pause?: { since: Date; reason: 'individual' | 'all' };
  pausedMs?: number;
  hourlyRate: number;
  rates?: Rates;
  endTime: Date | null;
  discount: number;
  extraDebt?: number;
  debtor?: string;
  finalAmount: number | null;
};

// Keep the full price list from the start in case the controller count is corrected later.
export function hourlyPrice(rates: Rates, controllers: Session['controllers']) {
  return rates[controllers === 1 ? 2 : controllers]
}

// Extra charges entered at checkout belong to the same bill.
export function bill(session: Session) {
  return (session.finalAmount ?? 0) + (session.extraDebt ?? 0);
}

// Convert the difference between two timestamps from milliseconds to minutes.
export function getDurationMinutes(startTime: Date, endTime: Date): number {
  const durationMilliseconds = endTime.getTime() - startTime.getTime();
  return durationMilliseconds / (1000 * 60);
}

// Charge proportionally for the exact duration using the hourly rate.
export function calculatePrice(minutes: number, hourlyRate: number): number {
  // Recover the original whole milliseconds before multiplying. For example,
  // 40.8 minutes at 12,500/hour must land exactly on 8,500 before flooring.
  const milliseconds = Math.round(minutes * 60_000);
  return (milliseconds * hourlyRate) / 3_600_000;
}

// Round the total down to a multiple of 500 lira.
export function roundPrice(price: number): number {
  return Math.floor(price / 500) * 500;
}

// Stop billing at the start of an ongoing pause and exclude earlier breaks.
export function playingMinutes(session: Session, until: Date): number {
  const stop = session.pause?.since ?? until;
  const billableStart = new Date(session.startTime.getTime() + (session.pausedMs ?? 0));
  return Math.max(0, getDurationMinutes(billableStart, stop));
}

// Track who paused the screen so Resume All leaves individual breaks alone.
export function togglePause(session: Session, reason: 'individual' | 'all', at: Date): Session {
  if (!session.pause) return { ...session, pause: { since: at, reason } };
  if (session.pause.reason !== reason) return session;
  const elapsed = Math.max(0, at.getTime() - session.pause.since.getTime());
  return { ...session, pause: undefined, pausedMs: (session.pausedMs ?? 0) + elapsed };
}
