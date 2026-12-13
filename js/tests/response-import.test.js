import { expect, test, vi } from 'vitest';
import { addCustomTarget, bindResponseImport } from '../settings/equalizer/responseImport.js';

function importFile(text, name = 'room.txt') {
    const button = document.createElement('button');
    const input = document.createElement('input');
    input.type = 'file';
    const onPoints = vi.fn();
    const onError = vi.fn();
    bindResponseImport({ button, input, kind: 'Measurement', onPoints, onError });

    const transfer = new DataTransfer();
    transfer.items.add(new File([text], name, { type: 'text/plain' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    return { input, onPoints, onError };
}

test('passes parsed points on and clears the input so the same file can be chosen again', async () => {
    const { input, onPoints, onError } = importFile('20 1.5\n1000 0\n20000 -3');
    await vi.waitFor(() => expect(onPoints).toHaveBeenCalledOnce());
    expect(onPoints.mock.calls[0][0]).toEqual([
        { freq: 20, gain: 1.5 },
        { freq: 1000, gain: 0 },
        { freq: 20000, gain: -3 },
    ]);
    expect(input.files).toHaveLength(0);
    expect(onError).not.toHaveBeenCalled();
});

test('explains the accepted format when a file holds no points', async () => {
    const { onPoints, onError } = importFile('not a measurement');
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith('No Measurement Points Found in This File. Choose a TXT or CSV Measurement.');
    expect(onPoints).not.toHaveBeenCalled();
});

test('a second imported target replaces the first instead of adding another option', () => {
    const select = document.createElement('select');
    select.add(new Option('Harman', 'harman'));
    const targets = [{ id: 'harman', label: 'Harman', data: [] }];
    const options = { targets, select, id: 'custom_target' };

    addCustomTarget({ ...options, file: { name: 'first.csv' }, points: [{ freq: 20, gain: 1 }] });
    const label = addCustomTarget({ ...options, file: { name: 'second.txt' }, points: [{ freq: 20, gain: 2 }] });

    expect(label).toBe('second');
    expect(targets).toEqual([
        { id: 'harman', label: 'Harman', data: [] },
        { id: 'custom_target', label: 'second', data: [{ freq: 20, gain: 2 }] },
    ]);
    expect([...select.options].map((option) => option.textContent)).toEqual(['Harman', 'second']);
    expect(select.value).toBe('custom_target');
});
