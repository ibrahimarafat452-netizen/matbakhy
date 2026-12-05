/** Owner ruling 2026-12-05: the client never shows an AI-made dish tag or an AI "thinking" line unless the server's own gate
 *  says dishAI is on. The library-only build can then never dress a library dish as a new one from Sondos. */

/** «جديدة من سندس» only for dishes the server tagged, and only while the server's AI gate is on. */
export function aiTagNames(names: string[], dishAiOn: boolean): string[] {
  return dishAiOn ? names : [];
}

/** The busy line above the swap button: «سندس بتفكر...» only when an AI round can actually be running. */
export function busyCopy(dishAiOn: boolean, libraryDry: boolean, copy: { thinking: string; looking: string }): string {
  return dishAiOn && libraryDry ? copy.thinking : copy.looking;
}
