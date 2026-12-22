const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const MAX_VERSION = 20;

const EXP = new Uint8Array(255);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
}

const multiply = (a: number, b: number): number => (a && b ? EXP[(LOG[a]! + LOG[b]!) % 255]! : 0);

const alignmentCount = (version: number): number => (version === 1 ? 0 : Math.floor(version / 7) + 2);

const totalCodewords = (version: number): number => {
    let bits = (16 * version + 128) * version + 64;
    if (version > 1) {
        const count = alignmentCount(version);
        bits -= (25 * count - 10) * count - 55;
        if (version >= 7) bits -= 36;
    }
    return bits >> 3;
};

const dataCodewords = (version: number): number => totalCodewords(version) - EC_PER_BLOCK[version]! * BLOCKS[version]!;

const alignmentPositions = (version: number): number[] => {
    const count = alignmentCount(version);
    if (!count) return [];
    const last = version * 4 + 10;
    const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
    return [6, ...Array.from({ length: count - 1 }, (_, i) => last - step * (count - 2 - i))];
};

const generator = (degree: number): number[] => {
    const poly: number[] = Array.from({ length: degree }, (_, i) => (i === degree - 1 ? 1 : 0));
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < degree; j++) poly[j] = multiply(poly[j]!, root) ^ (poly[j + 1] ?? 0);
        root = multiply(root, 2);
    }
    return poly;
};

const correction = (data: number[], poly: number[]): number[] => {
    const rest: number[] = poly.map(() => 0);
    for (const byte of data) {
        const factor = byte ^ rest.shift()!;
        rest.push(0);
        poly.forEach((value, i) => (rest[i] = rest[i]! ^ multiply(value, factor)));
    }
    return rest;
};

const encode = (bytes: Uint8Array, version: number): number[] => {
    const capacity = dataCodewords(version);
    const bits: number[] = [];
    const push = (value: number, length: number) => {
        for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };
    push(4, 4);
    push(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach((byte) => push(byte, 8));
    push(0, Math.min(4, capacity * 8 - bits.length));
    push(0, (8 - (bits.length % 8)) % 8);
    const data = Array.from({ length: bits.length / 8 }, (_, i) =>
        bits.slice(i * 8, i * 8 + 8).reduce((value, bit) => (value << 1) | bit, 0)
    );
    for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);
    return data;
};

const interleave = (data: number[], version: number): number[] => {
    const count = BLOCKS[version]!;
    const ecLength = EC_PER_BLOCK[version]!;
    const total = totalCodewords(version);
    const short = count - (total % count);
    const size = Math.floor(total / count) - ecLength;
    const poly = generator(ecLength);
    let at = 0;
    const blocks = Array.from({ length: count }, (_, i) => {
        const block = data.slice(at, (at += size + (i < short ? 0 : 1)));
        return { block, ec: correction(block, poly) };
    });
    const out: number[] = [];
    for (let i = 0; i <= size; i++) for (const { block } of blocks) if (i < block.length) out.push(block[i]!);
    for (let i = 0; i < ecLength; i++) for (const { ec } of blocks) out.push(ec[i]!);
    return out;
};

const MASKS: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 === 0,
    (_, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const FINDER = /(?=10111010000|00001011101)/g;

const penalty = (grid: boolean[][]): number => {
    const size = grid.length;
    let score = 0;
    const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]!))];
    for (const line of lines) {
        const text = line.map(Number).join('');
        for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
        score += 40 * (text.match(FINDER)?.length ?? 0);
    }
    let dark = 0;
    grid.forEach((row, y) =>
        row.forEach((cell, x) => {
            if (cell) dark++;
            if (x && y && cell === row[x - 1] && cell === grid[y - 1]![x] && cell === grid[y - 1]![x - 1]) score += 3;
        })
    );
    return score + 10 * Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size));
};

const formatBits = (mask: number): number => {
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    return ((mask << 10) | rest) ^ 0x5412;
};

const versionBits = (version: number): number => {
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    return (version << 12) | rest;
};

export const qrMatrix = (text: string): boolean[][] => {
    const bytes = new TextEncoder().encode(text);
    let version = 1;
    while (version <= MAX_VERSION && dataCodewords(version) * 8 < 4 + (version < 10 ? 8 : 16) + bytes.length * 8)
        version++;
    if (version > MAX_VERSION) throw new RangeError('QR data too long');

    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
    const fixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
    const set = (x: number, y: number, dark: boolean) => {
        if (x < 0 || y < 0 || x >= size || y >= size) return;
        grid[y]![x] = dark;
        fixed[y]![x] = true;
    };
    const square = (cx: number, cy: number, radius: number, light: readonly number[]) => {
        for (let dy = -radius; dy <= radius; dy++)
            for (let dx = -radius; dx <= radius; dx++)
                set(cx + dx, cy + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))));
    };
    const drawFormat = (mask: number) => {
        const bits = formatBits(mask);
        for (let i = 0; i < 15; i++) {
            const dark = ((bits >>> i) & 1) === 1;
            if (i < 6) set(8, i, dark);
            else if (i < 8) set(8, i + 1, dark);
            else if (i === 8) set(7, 8, dark);
            else set(14 - i, 8, dark);
            if (i < 8) set(size - 1 - i, 8, dark);
            else set(8, size - 15 + i, dark);
        }
        set(8, size - 8, true);
    };

    for (let i = 0; i < size; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    square(3, 3, 4, [2, 4]);
    square(size - 4, 3, 4, [2, 4]);
    square(3, size - 4, 4, [2, 4]);
    const positions = alignmentPositions(version);
    const last = positions.length - 1;
    positions.forEach((x, i) =>
        positions.forEach((y, j) => {
            if ((i || j) && (i || j !== last) && (i !== last || j)) square(x, y, 2, [1]);
        })
    );
    if (version >= 7) {
        const bits = versionBits(version);
        for (let i = 0; i < 18; i++) {
            const dark = ((bits >>> i) & 1) === 1;
            const near = Math.floor(i / 3);
            const far = size - 11 + (i % 3);
            set(far, near, dark);
            set(near, far, dark);
        }
    }
    drawFormat(0);

    const words = interleave(encode(bytes, version), version);
    let bit = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let step = 0; step < size; step++) {
            const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
            for (const x of [right, right - 1]) {
                if (fixed[y]![x]) continue;
                grid[y]![x] = (((words[bit >> 3] ?? 0) >>> (7 - (bit & 7))) & 1) === 1;
                bit++;
            }
        }
    }

    let best = { mask: 0, score: Infinity };
    const apply = (mask: number) =>
        grid.forEach((row, y) => row.forEach((cell, x) => !fixed[y]![x] && MASKS[mask]!(x, y) && (row[x] = !cell)));
    for (let mask = 0; mask < 8; mask++) {
        apply(mask);
        drawFormat(mask);
        const score = penalty(grid);
        if (score < best.score) best = { mask, score };
        apply(mask);
    }
    apply(best.mask);
    drawFormat(best.mask);
    return grid;
};

export const qrPath = (matrix: boolean[][]): string =>
    matrix
        .flatMap((row, y) =>
            [...row.map(Number).join('').matchAll(/1+/g)].map(
                (run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`
            )
        )
        .join('');
