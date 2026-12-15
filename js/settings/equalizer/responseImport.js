import { parseRawData } from '../../autoeq-data.js';

/**
 * Connects a button to a hidden file input that accepts frequency response files.
 * `kind` ("Measurement" or "Target") names the expected content in error messages.
 */
export function bindResponseImport({ button, input, kind, onPoints, onError }) {
    if (!button || !input) return;
    button.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        input.value = '';
        try {
            const points = parseRawData(await file.text());
            if (points.length === 0) {
                onError(`No ${kind} Points Found in This File. Choose a TXT or CSV ${kind}.`);
                return;
            }
            onPoints(points, file);
        } catch {
            onError(`Could Not Read This File. Choose a TXT or CSV ${kind}.`);
        }
    });
}

/** Adds or replaces an imported target in the list and selects it. Returns its label. */
export function addCustomTarget({ targets, select, id, file, points }) {
    const target = { id, label: file.name.replace(/\.(txt|csv)$/i, ''), data: points };
    const existing = targets.findIndex((t) => t.id === id);
    if (existing > -1) targets[existing] = target;
    else targets.push(target);

    if (select) {
        let option = [...select.options].find((o) => o.value === id);
        if (!option) {
            option = new Option('', id);
            select.add(option);
        }
        option.textContent = target.label;
        select.value = id;
    }
    return target.label;
}
