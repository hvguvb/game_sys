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

export function getDurationMinutes(startTime: Date, endTime: Date): number {
  const durationMilliseconds = endTime.getTime() - startTime.getTime();
  return durationMilliseconds / (1000 * 60);
}

export function calculatePrice(minutes: number, hourlyRate: number): number {
  return (minutes * hourlyRate) / 60;
}

export function roundPrice(price: number): number {
  return Math.floor(price / 500) * 500;
}

