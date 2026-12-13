import { json } from '../storage/codecs';
import { defineSetting, type SettingDef } from '../storage/settings';

export interface ScrobbleSession {
    key: string;
    name: string;
}

const isSession = (value: unknown): value is ScrobbleSession =>
    !!value && typeof value === 'object' && typeof (value as ScrobbleSession).key === 'string';

const session = (key: string): SettingDef<ScrobbleSession | null> =>
    defineSetting<ScrobbleSession | null>({
        key,
        codec: json<ScrobbleSession | null>(),
        fallback: null,
        normalize: (value) => (isSession(value) ? { key: value.key, name: String(value.name ?? '') } : null),
    });

export const SESSIONS = {
    lastfm: session('lastfm-session'),
    librefm: session('librefm-session'),
    sonosphere: session('sonosphere-session'),
};
