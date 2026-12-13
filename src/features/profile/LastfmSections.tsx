import { useLocation } from 'wouter';
import {
    getLastfmRecentTracks,
    getLastfmTopAlbums,
    getLastfmTopArtists,
    getLastfmTopTracks,
    type LastfmEntry,
} from '@/engine/scrobble/lastfm-profile';
import type { RequestOptions } from '@/engine/api/http';
import { albumPath, artistPath, coverSrc, playTracksFrom, useQuery } from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { MediaCard, MediaGrid, Section, toast, TrackList, TrackRow } from '@/ui';
import {
    fallbackImage,
    findCatalogAlbumId,
    findCatalogArtistId,
    findCatalogTrack,
    plays,
    scrobbleTime,
    type LastfmKind,
} from './lastfm';
import styles from './Profile.module.css';

type Loader = (user: string, options: RequestOptions) => Promise<LastfmEntry[]>;

const useLastfmList = (name: string, user: string, load: Loader) =>
    useQuery(`lastfm:${name}:${user.toLowerCase()}`, (signal) => load(user, { signal })).data ?? [];

const useImage = (kind: LastfmKind, entry: LastfmEntry): string | null => {
    const key = entry.image ? null : `lastfm:cover:${kind}:${entry.artist}:${entry.name}`.toLowerCase();
    const fallback = useQuery(key, (signal) => fallbackImage(kind, entry, signal)).data;
    return coverSrc(entry.image ?? fallback, 160);
};

const run = (task: () => Promise<unknown>) => () =>
    void task().catch((error: unknown) => toast.error('Lookup failed', { description: errorMessage(error) }));

const playEntry = async (entry: LastfmEntry) => {
    const track = await findCatalogTrack(entry);
    if (track) await playTracksFrom([track]);
    else toast.warning('Track not found');
};

function LastfmTrackRow({ entry, aside }: { entry: LastfmEntry; aside: string }) {
    const cover = useImage('track', entry);
    return (
        <TrackRow
            title={entry.name}
            cover={cover}
            artists={entry.artist}
            duration={aside}
            menuButton={false}
            onPlay={run(() => playEntry(entry))}
        />
    );
}

function LastfmCard({ kind, entry }: { kind: Exclude<LastfmKind, 'track'>; entry: LastfmEntry }) {
    const [, navigate] = useLocation();
    const cover = useImage(kind, entry);
    const open = run(async () => {
        const id = kind === 'artist' ? await findCatalogArtistId(entry) : await findCatalogAlbumId(entry);
        if (id) navigate(kind === 'artist' ? artistPath(id) : albumPath(id));
        else toast.warning(`${kind === 'artist' ? 'Artist' : 'Album'} not found in library`);
    });
    return (
        <MediaCard
            title={entry.name}
            subtitle={kind === 'artist' ? plays(entry) : entry.artist}
            cover={cover}
            round={kind === 'artist'}
            onClick={open}
        />
    );
}

interface TrackSectionProps {
    title: string;
    entries: LastfmEntry[];
    aside: (entry: LastfmEntry) => string;
    note?: string;
}

const TrackSection = ({ title, entries, aside, note }: TrackSectionProps) =>
    entries.length > 0 && (
        <Section title={title} actions={note && <span className={styles.note}>{note}</span>}>
            <TrackList label={title}>
                {entries.map((entry, index) => (
                    <LastfmTrackRow key={`${entry.name}-${index}`} entry={entry} aside={aside(entry)} />
                ))}
            </TrackList>
        </Section>
    );

interface CardSectionProps {
    title: string;
    kind: Exclude<LastfmKind, 'track'>;
    entries: LastfmEntry[];
}

const CardSection = ({ title, kind, entries }: CardSectionProps) =>
    entries.length > 0 && (
        <Section title={title}>
            <MediaGrid>
                {entries.map((entry, index) => (
                    <LastfmCard key={`${entry.name}-${index}`} kind={kind} entry={entry} />
                ))}
            </MediaGrid>
        </Section>
    );

export function LastfmSections({ user }: { user: string }) {
    const recent = useLastfmList('recent', user, getLastfmRecentTracks);
    const artists = useLastfmList('artists', user, getLastfmTopArtists);
    const albums = useLastfmList('albums', user, getLastfmTopAlbums);
    const tracks = useLastfmList('tracks', user, getLastfmTopTracks);
    return (
        <>
            <TrackSection title="Recent Scrobbling" entries={recent} aside={scrobbleTime} note="Powered by Last.fm" />
            <CardSection title="Top Artists" kind="artist" entries={artists} />
            <CardSection title="Top Albums" kind="album" entries={albums} />
            <TrackSection title="Top Tracks" entries={tracks} aside={plays} />
        </>
    );
}
