/** Without it Excel reads a CSV in the system's own encoding and garbles other alphabets. */
export const CSV_BOM = '\u{FEFF}';

export const parseCsv = (text: string, delimiter = ','): string[][] => {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (inQuotes) {
            if (char !== '"') field += char;
            else if (text[i + 1] === '"') {
                field += '"';
                i++;
            } else inQuotes = false;
        } else if (char === '"') inQuotes = true;
        else if (char === delimiter) {
            row.push(field);
            field = '';
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && text[i + 1] === '\n') i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else field += char;
    }
    if (field || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
};
