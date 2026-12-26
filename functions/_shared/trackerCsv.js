// functions/_shared/trackerCsv.js

import { fetchUpstream } from './upstream.js';

export const ARTISTS_CSV_URL = 'https://artists.artistgrid.cx/artists.csv';
export const ASSETS_BASE_URL = 'https://assets.artistgrid.cx';

/**
 * Extracts a tracker sheet id or domain from an Artistgrid CSV URL entry.
 *
 * @param {string} url
 * @returns {string | null}
 */
export function getSheetId(url) {
    if (!url) return null;
    const match = url.match(/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) return match[1];
    return url.trim() || null;
}

/**
 * Normalizes an artist name into lowercase alphanumeric form for asset lookups.
 *
 * @param {string} name
 * @returns {string}
 */
export function normalizeArtistName(name) {
    return String(name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Parses RFC 4180 CSV text into raw string rows.
 *
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCSVRows(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (inQuotes) {
            if (char === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                field += char;
            }
        } else if (char === '"') {
            inQuotes = true;
        } else if (char === ',') {
            row.push(field);
            field = '';
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && text[i + 1] === '\n') i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else {
            field += char;
        }
    }

    if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
    }

    return rows;
}

/**
 * Parses the Artistgrid CSV into keyed records.
 *
 * @param {string} text
 * @returns {Array<Record<string, string>>}
 */
export function parseArtistsCSV(text) {
    const rows = parseCSVRows(text).filter((r) => r.length > 1 || r[0]);
    if (rows.length < 2) return [];
    const headers = rows[0];
    return rows.slice(1).map((row) => {
        const obj = {};
        headers.forEach((header, i) => {
            obj[header] = row[i] ?? '';
        });
        return obj;
    });
}

/**
 * Fetches and parses the Artistgrid artist directory CSV.
 *
 * @returns {Promise<Array<Record<string, string>>>}
 */
export async function loadArtistsData() {
    try {
        const response = await fetchUpstream(ARTISTS_CSV_URL);
        if (!response.ok) throw new Error(`HTTP error: ${response.status}`);
        return parseArtistsCSV(await response.text());
    } catch (error) {
        console.error('Failed to load Artists List:', error);
        return [];
    }
}
