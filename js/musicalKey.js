// Musical keys: reads the many ways that tags and catalogs write a key, and names it one way.

const MAJOR_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const MINOR_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
const NATURAL_NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NOTE_KEY = /^([a-g])\s*(♯|#|sharp|♭|b|flat)?\s*(major|maj|minor|min|m)?$/i;
const WHEEL_KEY = /^(\d{1,2})\s*([abdm])$/i;

const mod12 = (value) => ((value % 12) + 12) % 12;

/**
 * Reads a key such as "Am", "A minor", "F#m", "8A" (Camelot), "1m" (Open Key), or "CSharp" with a separate scale.
 *
 * @param {string|null|undefined} text
 * @param {string|null} [scale] "MAJOR" or "MINOR", when the source keeps it in its own field
 * @returns {{ tonic: number, isMinor: boolean } | null} The tonic counts semitones above C.
 */
export function parseKey(text, scale = null) {
    const value = String(text ?? '').trim();
    const wheel = value.match(WHEEL_KEY);
    if (wheel) {
        const number = Number(wheel[1]);
        if (number < 1 || number > 12) return null;
        const letter = wheel[2].toLowerCase();
        const isMinor = letter === 'a' || letter === 'm';
        // Both wheels move by fifths. Open Key starts at C major, Camelot has C major at 8.
        const fifths = letter === 'a' || letter === 'b' ? number - 8 : number - 1;
        return { tonic: mod12(fifths * 7 + (isMinor ? 9 : 0)), isMinor };
    }
    const note = value.match(NOTE_KEY);
    if (!note) return null;
    const accidental = (note[2] || '').toLowerCase();
    const shift = ['♯', '#', 'sharp'].includes(accidental) ? 1 : accidental ? -1 : 0;
    // A capital M alone means major, as in "CM"
    const mode = note[3] === 'M' ? 'major' : note[3] || scale || '';
    return { tonic: mod12(NATURAL_NOTES[note[1].toLowerCase()] + shift), isMinor: /^m(in|$)/i.test(mode) };
}

const nameOf = ({ tonic, isMinor }) => (isMinor ? MINOR_NAMES : MAJOR_NAMES)[tonic];

/** "F♯m" or "F♯", for narrow columns. */
export const formatKeyShort = (key) => `${nameOf(key)}${key.isMinor ? 'm' : ''}`;

/** "F♯ Minor (11A)". The code in brackets is the Camelot position that DJ software shows. */
export function formatKeyLong(key) {
    const position = (mod12((key.isMinor ? key.tonic - 9 : key.tonic) * 7 + 8) || 12) + (key.isMinor ? 'A' : 'B');
    return `${nameOf(key)} ${key.isMinor ? 'Minor' : 'Major'} (${position})`;
}

/** Orders keys from C to B, with the major key before the minor key of the same note. */
export const getKeyRank = ({ tonic, isMinor }) => tonic * 2 + (isMinor ? 1 : 0);
