import Fuse from 'fuse.js';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { search } from '@/engine/api/search';
import { useDebounced } from '@/features/profile/useDebounced';
import { albumPath, artistPath, coverSrc, playTracksFrom, useQuery } from '@/features/shared';
import { useCovers } from '@/stores/customCovers';
import { buildCommands, type Command } from './commands';
import { settingsResults } from './settingsResults';
import { i18n } from '@/i18n';

export interface PaletteItem {
    id: string;
    label: string;
    group: string;
    detail?: string;
    icon?: Command['icon'];
    cover?: string | null;
    hint?: string;
    round?: boolean;
    keepOpen?: boolean;
    run: () => void;
}

const MAX_COMMANDS = 12;
const MUSIC_PER_KIND = 4;
const DEBOUNCE_MS = 300;

export function usePaletteResults(
    query: string,
    navigate: (path: string) => void,
    settingsMode: boolean
): { items: PaletteItem[]; searching: boolean } {
    const { i18n: translator } = useTranslation();
    const language = translator.language;
    const commands = useMemo(() => buildCommands(navigate, language), [navigate, language]);
    const fuse = useMemo(
        () =>
            new Fuse(commands, {
                keys: [
                    { name: 'label', weight: 0.6 },
                    { name: 'keywords', weight: 0.3 },
                    { name: 'group', weight: 0.1 },
                ],
                threshold: 0.4,
            }),
        [commands]
    );
    const covers = useCovers();
    const trimmed = query.trim();
    const debounced = useDebounced(trimmed, DEBOUNCE_MS);
    const musicKey =
        !settingsMode && debounced.length >= 2 && debounced === trimmed ? `palette:${debounced.toLowerCase()}` : null;
    const music = useQuery(musicKey, (signal) => search(debounced, { signal }));

    if (settingsMode) return { items: settingsResults(trimmed, navigate), searching: false };
    const matched = trimmed ? fuse.search(trimmed, { limit: MAX_COMMANDS }).map((result) => result.item) : commands;
    const items: PaletteItem[] = [...matched];
    const searching = trimmed.length >= 2 && (trimmed !== debounced || music.loading);
    if (!musicKey || !music.data) return { items, searching };

    const { tracks, albums, artists } = music.data;
    items.push(
        ...tracks.slice(0, MUSIC_PER_KIND).map((track) => ({
            id: `track:${track.id}`,
            label: track.title,
            detail: track.artist.name,
            group: i18n.t('common.nouns.tracks'),
            cover: covers.track(track, 160),
            run: () => void playTracksFrom([track]),
        })),
        ...albums.slice(0, MUSIC_PER_KIND).map((album) => ({
            id: `album:${album.id}`,
            label: album.title,
            detail: album.artist?.name,
            group: i18n.t('common.nouns.albums'),
            cover: covers.album(album, 160),
            run: () => navigate(albumPath(album.id)),
        })),
        ...artists.slice(0, MUSIC_PER_KIND).map((artist) => ({
            id: `artist:${artist.id}`,
            label: artist.name,
            group: i18n.t('common.nouns.artists'),
            round: true,
            cover: coverSrc(artist.picture, 160),
            run: () => navigate(artistPath(artist.id)),
        }))
    );
    return { items, searching };
}
