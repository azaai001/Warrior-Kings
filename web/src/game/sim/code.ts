/** Five letters and digits that friends tell each other to meet in one match. None look alike when read aloud or off a screen. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LENGTH = 5;
export function makeCode() { return Array.from(crypto.getRandomValues(new Uint32Array(LENGTH)), (n) => LETTERS[n % LETTERS.length]).join(''); }
/** What somebody typed or a link carried, as a code, or '' when it cannot be one. */
export function readCode(raw: unknown) { const s = typeof raw === 'string' ? raw.slice(0, 40).toUpperCase().replace(/[\s-]/g, '') : ''; return s.length === LENGTH && [...s].every((c) => LETTERS.includes(c)) ? s : ''; }
