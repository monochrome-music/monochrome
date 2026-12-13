import { describe, expect, test } from 'vitest';
import type { Track } from '../types';
import { embeddedLyricsText } from './fetch';
import { buildLrc, parseLrc } from './lrc';
import { buildTtml, formatTtmlTime, parseTtml, parseTtmlTime } from './ttml';

const track: Track = {
    kind: 'track',
    id: 't1',
    title: 'Duet Song',
    version: null,
    duration: 0,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Singer' },
    artists: [{ id: 'a', name: 'Singer' }],
    album: { id: 'al', title: 'Album', cover: null, releaseDate: null, label: null, copyright: null },
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
};

const synced = (text: string) => ({ synced: text, plain: null, provider: 'LRCLIB' });

describe('buildTtml', () => {
    test('returns null without synced subtitles', () => {
        expect(buildTtml(null, track)).toBeNull();
        expect(buildTtml({ synced: null, plain: 'x', provider: 'LRCLIB' }, track)).toBeNull();
        expect(buildTtml(synced(''), track)).toBeNull();
    });

    test('emits ttm:agent attributes for V1:/V2: prefixes and declares them', () => {
        const ttml = buildTtml(synced('[00:01.00] V1: Hello\n[00:05.00] V2: World\n[00:09.00] Both together'), track);
        expect(ttml).toContain('xmlns="http://www.w3.org/ns/ttml"');
        expect(ttml).toContain('xmlns:ttm="http://www.w3.org/ns/ttml#metadata"');
        expect(ttml).toContain('<ttm:agent type="person" xml:id="v1"/>');
        expect(ttml).toContain('<ttm:agent type="person" xml:id="v2"/>');
        expect(ttml).toContain('<p begin="00:00:01.000" end="00:00:05.000" ttm:agent="v1">Hello</p>');
        expect(ttml).toContain('<p begin="00:00:05.000" end="00:00:09.000" ttm:agent="v2">World</p>');
        expect(ttml).toContain('>Both together</p>');
        expect(ttml).not.toContain('V1:');
    });

    test('escapes XML special chars', () => {
        expect(buildTtml(synced('[00:01.00] Rock & Roll <forever>'), track)).toContain(
            'Rock &amp; Roll &lt;forever&gt;'
        );
    });

    test('clamps the last line to the track duration', () => {
        const ttml = buildTtml(synced('[00:01.00] Last'), { ...track, duration: 3 });
        expect(ttml).toContain('<p begin="00:00:01.000" end="00:00:03.000">Last</p>');
    });
});

describe('formatTtmlTime', () => {
    test('formats clock times', () => {
        expect(formatTtmlTime(0)).toBe('00:00:00.000');
        expect(formatTtmlTime(61.5)).toBe('00:01:01.500');
        expect(formatTtmlTime(3723.25)).toBe('01:02:03.250');
    });
});

describe('parseTtml', () => {
    test('round-trips generated TTML', () => {
        const lines = parseTtml(buildTtml(synced('[00:01.00] V1: Hello\n[00:05.50] World'), track));
        expect(lines.map((l) => [l.timeMs, l.endMs, l.text, l.agent])).toEqual([
            [1000, 5500, 'Hello', 'v1'],
            [5500, 9500, 'World', null],
        ]);
    });

    test('reads word timings from spans', () => {
        const xml =
            '<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="1.5s" end="3s"><span begin="1.5s">Hi</span> <span begin="00:02.250">there</span></p></div></body></tt>';
        const [line] = parseTtml(xml);
        expect(line?.text).toBe('Hi there');
        expect(line?.words).toEqual([
            { timeMs: 1500, text: 'Hi' },
            { timeMs: 2250, text: 'there' },
        ]);
    });

    test('rejects DOCTYPE payloads and parses time expressions', () => {
        expect(parseTtml('<!DOCTYPE x><tt/>')).toEqual([]);
        expect(parseTtmlTime('01:02:03.5')).toBe(3723500);
        expect(parseTtmlTime('250ms')).toBe(250);
        expect(parseTtmlTime('nope')).toBeNull();
    });
});

describe('parseLrc', () => {
    test('parses timestamps, skips metadata and blank lines, sorts', () => {
        const lines = parseLrc('[ti:Song]\n[00:12.50] Second\n[00:01.00]First\n[00:20.00]\n[01:02.345] Third');
        expect(lines.map((l) => [l.timeMs, l.text])).toEqual([
            [1000, 'First'],
            [12500, 'Second'],
            [62345, 'Third'],
        ]);
    });

    test('expands repeated timestamps and reads word-level tags', () => {
        const lines = parseLrc('[00:01.00][00:30.00] <00:01.00>Hey <00:01.50>you');
        expect(lines.map((l) => l.timeMs)).toEqual([1000, 30000]);
        expect(lines[0]?.text).toBe('Hey you');
        expect(lines[0]?.words).toEqual([
            { timeMs: 1000, text: 'Hey ' },
            { timeMs: 1500, text: 'you' },
        ]);
    });

    test('handles CRLF and empty input', () => {
        expect(parseLrc('[00:01.00] a\r\n[00:02.00] b').map((l) => l.text)).toEqual(['a', 'b']);
        expect(parseLrc(null)).toEqual([]);
    });
});

describe('buildLrc', () => {
    test('prefixes metadata tags', () => {
        expect(buildLrc(synced('[00:01.00] Hi'), track)).toBe(
            '[ti:Duet Song]\n[ar:Singer]\n[al:Album]\n[by:LRCLIB]\n\n[00:01.00] Hi'
        );
        expect(buildLrc(null, track)).toBeNull();
    });

    test('embedded text prefers synced over plain', () => {
        expect(embeddedLyricsText({ synced: 's', plain: 'p', provider: 'x' })).toBe('s');
        expect(embeddedLyricsText({ synced: null, plain: 'p', provider: 'x' })).toBe('p');
        expect(embeddedLyricsText(null)).toBeNull();
    });
});
