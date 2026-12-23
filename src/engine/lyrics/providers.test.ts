import { afterEach, describe, expect, it } from 'vitest';
import { setSetting } from '../storage/settings';
import { applyProviderPrefs, hasCustomProviders, LYRICS_PROVIDER_ORDER, normalizeProviders } from './providers';
import { buildTtml, parseTtml } from './ttml';
import { wordSyncedTtml } from './wire';

const track = { id: '1', title: 'Song', artist: { name: 'A' }, artists: [{ name: 'A' }], duration: 60 } as never;
const defaults = normalizeProviders(null);

afterEach(() => setSetting(LYRICS_PROVIDER_ORDER, defaults));

describe('lyrics providers', () => {
    it('repairs saved lists', () => {
        const saved = normalizeProviders([{ id: 'genius', enabled: false }, { id: 'gone' }, { id: 'genius' }, 4]);
        expect(saved).toHaveLength(defaults.length);
        expect(saved[0]).toEqual({ id: 'genius', enabled: false });
    });

    it('applies the chosen order and drops disabled sources', () => {
        const sources = [{ source: 'Apple Music' }, { source: 'LRCLIB' }, { source: 'Genius' }];
        expect(applyProviderPrefs(sources)).toEqual(sources);
        setSetting(
            LYRICS_PROVIDER_ORDER,
            normalizeProviders([
                { id: 'lrclib', enabled: true },
                { id: 'apple', enabled: true },
                { id: 'genius', enabled: false },
            ])
        );
        expect(hasCustomProviders()).toBe(true);
        expect(applyProviderPrefs(sources).map((s) => s.source)).toEqual(['LRCLIB', 'Apple Music']);
        const timed = [
            { source: 'LRCLIB', timing: 1 },
            { source: 'Apple Music', timing: 0 },
        ];
        expect(applyProviderPrefs(timed).map((s) => s.source)).toEqual(['Apple Music', 'LRCLIB']);
    });
});

describe('word synced TTML', () => {
    it('writes a span per word with background vocals', () => {
        const body = {
            type: 'Word',
            lyrics: [
                {
                    time: 1000,
                    duration: 2000,
                    text: 'Hello you',
                    syllabus: [
                        { time: 1000, duration: 500, text: 'Hello ' },
                        { time: 1500, duration: 500, text: 'you' },
                        { time: 2000, duration: 900, text: '(ooh)', isBackground: true },
                    ],
                },
            ],
        };
        const ttml = wordSyncedTtml({ source: 'x', kind: 'kpoe', body } as never, track)!;
        expect(ttml).toContain('<span begin="00:00:01.000" end="00:00:01.500">Hello</span> <span');
        expect(ttml).toContain('ttm:role="x-bg"');
        expect(parseTtml(ttml)[0]?.words.length).toBeGreaterThan(1);
        expect(buildTtml({ synced: '[00:01.00]Hello you', plain: null, provider: 'x', ttml }, track)).toBe(ttml);
    });

    it('passes word synced TTML through and rejects line synced TTML', () => {
        const wrap = (p: string) => `<tt xmlns="http://www.w3.org/ns/ttml"><body><div>${p}</div></body></tt>`;
        const word = wrap(
            '<p begin="1s" end="2s"><span begin="1s" end="1.5s">a</span> <span begin="1.5s" end="2s">b</span></p>'
        );
        expect(wordSyncedTtml({ source: 'x', kind: 'ttml', body: word } as never, track)).toBe(word);
        const line = wrap('<p begin="1s" end="2s">a b</p>');
        expect(wordSyncedTtml({ source: 'x', kind: 'ttml', body: line } as never, track)).toBeNull();
    });
});
