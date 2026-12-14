import { Disc3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AlbumPage, Track } from '@/engine/types';
import { ConnectedTrackList, type PlaySource } from '@/features/shared';
import styles from './Album.module.css';

const groupByDisc = (tracks: readonly Track[]): [number, Track[]][] => {
    const discs = new Map<number, Track[]>();
    for (const track of tracks) discs.set(track.discNumber, [...(discs.get(track.discNumber) ?? []), track]);
    return [...discs];
};

export function AlbumCredits({ page }: { page: AlbumPage }) {
    const { album, tracks } = page;
    const copyright = album.copyright || tracks.find((track) => track.album?.copyright)?.album?.copyright;
    if (!copyright && !album.label) return null;
    return (
        <footer className={styles.credits}>
            {album.label && <p>{album.label}</p>}
            {copyright && <p>{copyright}</p>}
        </footer>
    );
}

export function AlbumTracks({ page }: { page: AlbumPage }) {
    const { t } = useTranslation();
    const { album, tracks } = page;
    const discs = groupByDisc(tracks);
    const source: PlaySource = { key: `album:${album.id}`, artistId: album.artist.id };

    if (discs.length < 2) return <ConnectedTrackList tracks={tracks} context={source} label={album.title} />;

    return discs.map(([disc, discTracks]) => (
        <section key={disc} className={styles.disc} aria-label={t('catalog.album.disc', { number: disc })}>
            <h3 className={styles.discTitle}>
                <Disc3 aria-hidden="true" />
                {t('catalog.album.disc', { number: disc })}
            </h3>
            <ConnectedTrackList
                tracks={discTracks}
                queue={tracks}
                context={source}
                label={t('catalog.album.discLabel', { title: album.title, number: disc })}
            />
        </section>
    ));
}
