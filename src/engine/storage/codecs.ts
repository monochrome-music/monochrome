export interface Codec<T> {
    decode(raw: string): T | undefined;
    encode(value: T): string;
}

export const bool: Codec<boolean> = {
    decode: (raw) => (raw === 'true' ? true : raw === 'false' ? false : undefined),
    encode: (value) => (value ? 'true' : 'false'),
};

export const str: Codec<string> = {
    decode: (raw) => raw,
    encode: (value) => value,
};

export const num: Codec<number> = {
    decode: (raw) => {
        if (raw.trim() === '') return undefined;
        const value = Number(raw);
        return Number.isFinite(value) ? value : undefined;
    },
    encode: (value) => String(value),
};

export const oneOf = <const T extends string>(values: readonly T[]): Codec<T> => ({
    decode: (raw) => (values.includes(raw as T) ? (raw as T) : undefined),
    encode: (value) => value,
});

export const json = <T>(): Codec<T> => ({
    decode: (raw) => {
        try {
            return JSON.parse(raw) as T;
        } catch {
            return undefined;
        }
    },
    encode: (value) => JSON.stringify(value),
});

export const obfuscated: Codec<string> = {
    decode: (raw) => {
        try {
            return atob(raw).split('').reverse().join('');
        } catch {
            return undefined;
        }
    },
    encode: (value) => (value ? btoa(value.split('').reverse().join('')) : ''),
};
