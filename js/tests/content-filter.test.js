import { describe, expect, it } from 'vitest';
import { isBlockedCopyright, isBlockedLabel, isBlockedMetadata } from '../content-filter.ts';

describe('content-filter label blocking', () => {
    it('blocks the Global Records label', () => {
        expect(isBlockedLabel('Global Records')).toBe(true);
        expect(isBlockedLabel('Global Records & Roka Records')).toBe(true);
        expect(isBlockedLabel('global records')).toBe(true);
    });

    it('does not block unrelated labels or imprints by name alone', () => {
        expect(isBlockedLabel('KHK')).toBe(false);
        expect(isBlockedLabel('Seek Music')).toBe(false);
        expect(isBlockedLabel('bedroom collective')).toBe(false);
        expect(isBlockedLabel('')).toBe(false);
        expect(isBlockedLabel(null)).toBe(false);
    });

    it('detects blocked copyright text, including arrays', () => {
        expect(isBlockedCopyright('2021 KHK distributed by Global Records')).toBe(true);
        expect(isBlockedCopyright([{ text: '2020 bedroom collective' }])).toBe(false);
    });

    it('checks label and copyright metadata together', () => {
        expect(isBlockedMetadata({ label: 'Global Records' })).toBe(true);
        expect(isBlockedMetadata({ label: 'KHK', copyright: '2021 KHK distributed by Global Records' })).toBe(true);
        expect(isBlockedMetadata({ copyright: '2025 Global Records' })).toBe(true);
        expect(isBlockedMetadata({ label: 'Seek Music', copyright: '2017 Seek Music' })).toBe(false);
        expect(isBlockedMetadata({ label: 'KHK' })).toBe(false);
        expect(isBlockedMetadata({})).toBe(false);
    });
});
