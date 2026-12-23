const TOKEN = /["\\]|\d{16,}/g;
const NUMBER_PART = /[\d.eE+-]/;

const quoteLongIntegers = (text: string): string => {
    TOKEN.lastIndex = 0;
    let out = '';
    let copied = 0;
    let quoted = false;
    for (let match = TOKEN.exec(text); match; match = TOKEN.exec(text)) {
        const [token] = match;
        const end = match.index + token.length;
        if (token === '\\') TOKEN.lastIndex = end + 1;
        else if (token === '"') quoted = !quoted;
        else if (
            !quoted &&
            !Number.isSafeInteger(Number(token)) &&
            !NUMBER_PART.test(text[match.index - 1] ?? '') &&
            !NUMBER_PART.test(text[end] ?? '')
        ) {
            out += `${text.slice(copied, match.index)}"${token}"`;
            copied = end;
        }
    }
    return out + text.slice(copied);
};

export const parseJson = (text: string): unknown =>
    JSON.parse(/\d{16}/.test(text) ? quoteLongIntegers(text) : text) as unknown;
