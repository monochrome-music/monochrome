import { describe, expect, it } from 'vitest';
import { qrMatrix, qrPath } from './qr';

const FINDER = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'];

const corner = (matrix: readonly (readonly boolean[])[], top: number, left: number) =>
    FINDER.map((_, y) =>
        matrix[top + y]
            ?.slice(left, left + 7)
            .map((on) => (on ? '1' : '0'))
            .join('')
    );

describe('qrMatrix', () => {
    it('grows with the text and keeps its finder patterns', () => {
        for (const [text, size] of [
            ['hello', 21],
            ['a'.repeat(40), 29],
        ] as const) {
            const matrix = qrMatrix(text);
            expect(matrix).toHaveLength(size);
            expect(corner(matrix, 0, 0)).toEqual(FINDER);
            expect(corner(matrix, 0, size - 7)).toEqual(FINDER);
            expect(corner(matrix, size - 7, 0)).toEqual(FINDER);
        }
    });

    it('draws a path', () => {
        expect(qrPath(qrMatrix('hello'))).toMatch(/^M/);
    });
});
