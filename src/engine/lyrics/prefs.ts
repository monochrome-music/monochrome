import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { bool, num } from '../storage/codecs';
import { defineSetting, getSetting, setSetting } from '../storage/settings';

const flag = (key: string) => defineSetting({ key, codec: bool, fallback: false });

const toggleFlag = (key: string) =>
    defineSetting({
        key,
        codec: { decode: (raw: string) => raw === '1', encode: (value: boolean) => (value ? '1' : '0') },
        fallback: false,
    });

export const LYRICS_SETTINGS = {
    romajiMode: flag('lyricsRomajiMode'),
    romanize: toggleFlag('lyrics-romanize'),
    translate: toggleFlag('lyrics-translate'),
};

export const OFFSET_STEP_MS = 500;

const offsetSetting = (trackId: string) =>
    defineSetting({ key: `lyrics-offset-${trackId}`, codec: num, fallback: 0, normalize: Math.trunc });

export const getLyricsOffset = (trackId: string): number => getSetting(offsetSetting(trackId));

export const setLyricsOffset = (trackId: string, offsetMs: number): void =>
    setSetting(offsetSetting(trackId), offsetMs);

export const formatLyricsOffset = (offsetMs: number): string =>
    i18n.t('engine.lyrics.offset', {
        value: formatNumber(offsetMs / 1000, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
            signDisplay: 'always',
        }),
    });
