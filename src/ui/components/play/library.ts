export type { LibDish } from './libraryData';
export { catalogByName } from './catalog';
/** The dish library JSON is a separate chunk: load it on first use (riddle, surprise). */
export const loadLibrary = () => import('./libraryData');
