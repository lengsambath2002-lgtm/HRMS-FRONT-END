/** Port of common/util/DurationFormatUtils (pure; safe on client and server). */

/** 0 -> "0 hours 0 minutes", 40 -> "0 hours 40 minutes", 90 -> "1 hour 30 minutes". */
export function formatHoursAndMinutes(totalMinutes: number): string;
/** hours + minutes -> "5 hours 30 minutes", "1 hour 0 minutes". */
export function formatHoursAndMinutes(hours: number, minutes: number): string;
export function formatHoursAndMinutes(a: number, b?: number): string {
  let hours: number;
  let minutes: number;
  if (b === undefined) {
    hours = Math.trunc(a / 60);
    minutes = Math.trunc(a % 60);
  } else {
    hours = Math.trunc(a);
    minutes = Math.trunc(b);
  }
  const hourLabel = hours === 1 ? 'hour' : 'hours';
  const minuteLabel = minutes === 1 ? 'minute' : 'minutes';
  return `${hours} ${hourLabel} ${minutes} ${minuteLabel}`;
}

/** Compact "XhYm" (no space, as the Java String.format("%dh%dm") did): 330 -> "5h30m". */
export function formatHoursAndMinutesCompact(totalMinutes: number): string {
  return `${Math.trunc(totalMinutes / 60)}h${Math.trunc(totalMinutes % 60)}m`;
}

/** 5.5 -> "5 hours 30 minutes" (Math.round of the minutes, like Java). */
export function formatDecimalHoursToHoursAndMinutes(
  decimalHours: number
): string {
  return formatHoursAndMinutes(javaRound(decimalHours * 60));
}

/** Java Math.round: half up (towards positive infinity). */
function javaRound(x: number): number {
  return Math.floor(x + 0.5);
}
