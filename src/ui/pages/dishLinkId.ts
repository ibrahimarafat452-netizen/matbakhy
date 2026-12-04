/** The ids a /d/<id> link can carry: two lowercase letters, a dash, three digits (eg-001, mt-005).
 *  One shape check for both ends of the link: the page that opens it and the button that makes it. */
const ID_RE = /^[a-z]{2}-\d{3}$/;
export const isDishLinkId = (id: string | undefined): boolean => !!id && ID_RE.test(id);
