/** «فاجئني» invent mode. Off by default: the surprise is library-first and never calls the server.
 *  A build turns it on with VITE_INVENT=1 once the server side is ready. */
export const INVENT_ON = import.meta.env.VITE_INVENT === '1';
