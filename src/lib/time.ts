/** Quota reset is UTC midnight; users read it in Cairo time. ICU resolves Egypt DST, so nothing is hardcoded. */
export const cairoTime = (epochSec: number): string =>
  new Date(epochSec * 1000).toLocaleTimeString('ar-EG-u-nu-latn', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Cairo',
  });
