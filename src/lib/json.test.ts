import { expect, it } from 'vitest';
import { parseJson } from './json';

it('keeps integers that a number cannot hold as strings', () => {
    expect(parseJson('{"id":152440329587396608,"n":[9007199254740993, 12],"t":1766480000000}')).toEqual({
        id: '152440329587396608',
        n: ['9007199254740993', 12],
        t: 1766480000000,
    });
});

it('leaves text, fractions and exponents alone', () => {
    const value = {
        text: 'a "152440329587396608" \\',
        nested: JSON.stringify({ id: '152440329587396608' }),
        f: 0.1234567890123456,
    };
    expect(parseJson(JSON.stringify(value))).toEqual(value);
    expect(parseJson('[12345678901234567.5,1.5e3]')).toEqual([12345678901234568, 1500]);
});
