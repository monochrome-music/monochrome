import { useTranslation } from 'react-i18next';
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
import { i18n } from '@/i18n';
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
    void task().catch((error: unknown) =>
        toast.error(i18n.t('account.profile.lastfm.lookupFailed'), { description: errorMessage(error) })
    );

const playEntry = async (entry: LastfmEntry) => {
    const track = await findCatalogTrack(entry);
    if (track) await playTracksFrom([track]);
    else toast.warning(i18n.t('account.profile.lastfm.trackNotFound'));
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
        else
            toast.warning(
                kind === 'artist'
                    ? i18n.t('account.profile.lastfm.artistNotFound')
                    : i18n.t('account.profile.lastfm.albumNotFound')
            );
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
    const { t } = useTranslation();
    const recent = useLastfmList('recent', user, getLastfmRecentTracks);
    const artists = useLastfmList('artists', user, getLastfmTopArtists);
    const albums = useLastfmList('albums', user, getLastfmTopAlbums);
    const tracks = useLastfmList('tracks', user, getLastfmTopTracks);
    return (
        <>
            <TrackSection
                title={t('account.profile.lastfm.recent')}
                entries={recent}
                aside={scrobbleTime}
                note={t('account.profile.lastfm.poweredBy')}
            />
            <CardSection title={t('account.profile.lastfm.topArtists')} kind="artist" entries={artists} />
            <CardSection title={t('account.profile.lastfm.topAlbums')} kind="album" entries={albums} />
            <TrackSection title={t('account.profile.lastfm.topTracks')} entries={tracks} aside={plays} />
        </>
    );
}
