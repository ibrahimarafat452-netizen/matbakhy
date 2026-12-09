/**
 * Ibrahim via main 2026-12-08 (rule 4 of the dinner order): after 8 PM the fastest dish comes first, because a late cook
 * wants the quickest thing on the table. Late night counts as the same evening, so the rule holds until 4 AM Cairo.
 * Cairo time, not the device's: the owner cooks in Cairo whatever the phone's clock says.
 */
export function fastHour(ms: number): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }).format(new Date(ms)),
  );
  return hour >= 20 || hour < 4;
}
