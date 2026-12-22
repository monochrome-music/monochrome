import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSetting } from '../storage/settings';
import { fetchLyrics } from './fetch';
import { LYRICS_PROVIDER_ORDER, normalizeProviders } from './providers';
import { fetchLyricSources } from './remote';

vi.mock('./remote', async (original) => ({
    ...(await original<typeof import('./remote')>()),
    fetchLyricSources: vi.fn(),
}));

const track = (id: string) =>
    ({ id, title: 'Song', artist: { name: 'A' }, artists: [{ name: 'A' }], duration: 60 }) as never;
const plain = { source: 'Genius', kind: 'plain', body: 'One two' };
const line = { source: 'LRCLIB', kind: 'lrc', body: '[00:01.00]One two\n[00:03.00]Three' };
const word = {
    source: 'Apple Music',
    kind: 'ttml',
    body: '<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="1.0" end="2.0"><span begin="1.0" end="1.5">One</span> <span begin="1.5" end="2.0">two</span></p></div></body></tt>',
};
const serve = (...sources: unknown[]) => vi.mocked(fetchLyricSources).mockResolvedValue({ sources } as never);

beforeEach(() =>
    setSetting(
        LYRICS_PROVIDER_ORDER,
        normalizeProviders(['genius', 'lrclib', 'apple'].map((id) => ({ id, enabled: true })))
    )
);
afterEach(() => setSetting(LYRICS_PROVIDER_ORDER, normalizeProviders(null)));

describe('lyrics preference', () => {
    it('prefers word synced, then line synced, then plain over the chosen order', async () => {
        serve(plain, line, word);
        expect((await fetchLyrics(track('w')))?.ttml).toBeTruthy();
        serve(plain, line);
        expect((await fetchLyrics(track('l')))?.synced).toContain('One two');
        serve(plain);
        expect(await fetchLyrics(track('p'))).toMatchObject({ synced: null, plain: 'One two' });
    });

    it('uses the chosen order between equals', async () => {
        const other = { ...line, source: 'Genius', body: '[00:01.00]First choice' };
        serve(line, other);
        expect((await fetchLyrics(track('e')))?.synced).toContain('First choice');
    });
});
