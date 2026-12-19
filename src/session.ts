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
  endTime: Date | null;
  discount: number;
  extraDebt?: number;
  debtor?: string;
  finalAmount: number | null;
};

// A controller correction uses the same price tiers as a new session.
export function hourlyPrice(consoleType: Session['consoleType'], controllers: Session['controllers']) {
  const base = consoleType === 'PS4' ? 14000 : 17000;
  return base + (controllers <= 2 ? 0 : controllers === 3 ? 2500 : 5000);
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
  return (minutes * hourlyRate) / 60;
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
