// A session keeps its original rate; endTime and finalAmount are reserved for completed sessions.
export type Session = {
  id: string;
  screenNumber: number;
  consoleType: 'PS4' | 'PS5';
  controllers: 1 | 2 | 3 | 4;
  startTime: Date;
  hourlyRate: number;
  endTime: Date | null;
  discount: number;
  finalAmount: number | null;
};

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



