const SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

const rotate = (value: number, count: number): number => (value << count) | (value >>> (32 - count));

const pad = (bytes: Uint8Array): Uint32Array => {
    const blocks = ((bytes.length + 8) >>> 6) + 1;
    const words = new Uint32Array(blocks * 16);
    bytes.forEach((byte, i) => {
        words[i >> 2]! |= byte << ((i % 4) * 8);
    });
    words[bytes.length >> 2]! |= 0x80 << ((bytes.length % 4) * 8);
    const bits = bytes.length * 8;
    words[blocks * 16 - 2] = bits >>> 0;
    words[blocks * 16 - 1] = Math.floor(bits / 2 ** 32);
    return words;
};

const step = (i: number, b: number, c: number, d: number): [number, number] => {
    if (i < 16) return [(b & c) | (~b & d), i];
    if (i < 32) return [(d & b) | (~d & c), (5 * i + 1) % 16];
    if (i < 48) return [b ^ c ^ d, (3 * i + 5) % 16];
    return [c ^ (b | ~d), (7 * i) % 16];
};

const hex = (value: number): string =>
    Array.from({ length: 4 }, (_, i) => ((value >>> (i * 8)) & 0xff).toString(16).padStart(2, '0')).join('');

export const md5 = (input: string): string => {
    const words = pad(new TextEncoder().encode(input));
    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    for (let offset = 0; offset < words.length; offset += 16) {
        let [a, b, c, d] = [h0, h1, h2, h3];
        for (let i = 0; i < 64; i++) {
            const [f, g] = step(i, b, c, d);
            const sum = (a + f + K[i]! + words[offset + g]!) | 0;
            a = d;
            d = c;
            c = b;
            b = (b + rotate(sum, SHIFTS[(i >> 4) * 4 + (i % 4)]!)) | 0;
        }
        h0 = (h0 + a) | 0;
        h1 = (h1 + b) | 0;
        h2 = (h2 + c) | 0;
        h3 = (h3 + d) | 0;
    }
    return [h0, h1, h2, h3].map(hex).join('');
};
