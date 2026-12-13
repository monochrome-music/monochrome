import { afterEach, describe, expect, test, vi } from 'vitest';
import { setSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { API_ROOT, catalogJson } from './http';

const requestedUrl = async (): Promise<string> => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await catalogJson('/tracks/1');
    return String(fetchMock.mock.calls[0]?.[0]);
};

describe('catalogJson dev mode', () => {
    afterEach(() => {
        localStorage.clear();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test('uses the catalog API by default', async () => {
        expect(await requestedUrl()).toBe(`${API_ROOT}/catalog/tracks/1`);
    });

    test('routes through the dev server when enabled', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        setSetting(SETTINGS.devMode, true);
        setSetting(SETTINGS.devModeUrl, ' http://localhost:9000// ');
        expect(await requestedUrl()).toBe('http://localhost:9000/tracks/1');
    });

    test('falls back to the default dev url when empty', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        setSetting(SETTINGS.devMode, true);
        expect(await requestedUrl()).toBe('http://127.0.0.1:8000/tracks/1');
    });
});
