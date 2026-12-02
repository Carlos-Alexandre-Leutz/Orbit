/**
 * The next moment an automation runs: at `hour` UTC, on `weekday` (0 is Sunday) for a weekly one or every day
 * for a daily one, strictly after `from`.
 */
export function nextRun(
  from: Date,
  schedule: { weekday: number | null; hour: number },
): Date {
  const next = new Date(
    Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth(),
      from.getUTCDate(),
      schedule.hour,
    ),
  );
  for (let i = 0; i < 8; i++) {
    const day = new Date(next.getTime() + i * 86_400_000);
    if (
      day.getTime() > from.getTime() &&
      (schedule.weekday === null || day.getUTCDay() === schedule.weekday)
    ) {
      return day;
    }
  }
  return new Date(next.getTime() + 7 * 86_400_000);
}
