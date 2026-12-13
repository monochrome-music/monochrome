import { Disc3 } from 'lucide-react';
import type { AlbumPage, Track } from '@/engine/types';
import { ConnectedTrackList, type PlaySource } from '@/features/shared';
import styles from './Album.module.css';

const groupByDisc = (tracks: readonly Track[]): [number, Track[]][] => {
    const discs = new Map<number, Track[]>();
    for (const track of tracks) discs.set(track.discNumber, [...(discs.get(track.discNumber) ?? []), track]);
    return [...discs];
};

export function AlbumTracks({ page }: { page: AlbumPage }) {
    const { album, tracks } = page;
    const discs = groupByDisc(tracks);
    const source: PlaySource = { key: `album:${album.id}`, artistId: album.artist.id };

    if (discs.length < 2) return <ConnectedTrackList tracks={tracks} context={source} label={album.title} />;

    return discs.map(([disc, discTracks]) => (
        <section key={disc} className={styles.disc} aria-label={`Disc ${disc}`}>
            <h3 className={styles.discTitle}>
                <Disc3 aria-hidden="true" />
                Disc {disc}
            </h3>
            <ConnectedTrackList
                tracks={discTracks}
                queue={tracks}
                context={source}
                label={`${album.title}, disc ${disc}`}
            />
        </section>
    ));
}
