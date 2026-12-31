import { Download, Radio, Shuffle } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { discographyPlan } from '@/engine/downloads';
import { filterTracks } from '@/engine/storage/content-blocking';
import type { ArtistPage } from '@/engine/types';
import { ArtistMenu, coverSrc, LikeButton, playCollection, type PlaySource, usePageAccent } from '@/features/shared';
import { i18n } from '@/i18n';
import { shuffled } from '@/lib/random';
import { useDownloads } from '@/stores/downloads';
import { usePlayer } from '@/stores/player';
import { Button, IconButton, MoreMenu, PageHeader, toast } from '@/ui';
import styles from './Artist.module.css';
import { ArtistBio } from './ArtistBio';
import { loadDiscographyTracks } from './discography';
import { ArtistSocials } from './socials/ArtistSocials';

const RADIO_SEEDS = 5;

type Busy = 'radio' | 'shuffle' | null;

export function ArtistHero({ page }: { page: ArtistPage }) {
    const { t } = useTranslation();
    const { artist } = page;
    const [busy, setBusy] = useState<Busy>(null);
    const source: PlaySource = { key: `artist:${artist.id}`, artistId: artist.id };
    const banner = coverSrc(artist.banner, 1280);
    const bannerStyle = banner ? ({ '--banner': `url("${banner}")` } as CSSProperties) : undefined;
    usePageAccent(coverSrc(artist.picture, 160));

    const run = async (kind: Exclude<Busy, null>) => {
        setBusy(kind);
        try {
            const discography = await loadDiscographyTracks(page);
            const tracks = discography.length ? discography : page.topTracks;
            const playable = filterTracks(tracks.filter((track) => !track.unavailable));
            if (kind === 'radio' && playable.length) {
                await usePlayer.getState().enableRadio(shuffled(playable).slice(0, RADIO_SEEDS));
            } else {
                await playCollection(() => tracks, source, true);
            }
        } finally {
            setBusy(null);
        }
    };

    const downloadDiscography = () => {
        const releases = [...page.albums, ...page.eps, ...page.compilations];
        if (!releases.length) {
            toast.warning(i18n.t('catalog.artist.noReleasesToDownload'));
            return;
        }
        void useDownloads.getState().downloadCollection(discographyPlan(artist, releases), { cover: artist.picture });
    };

    return (
        <div className={styles.hero} data-banner={banner ? '' : undefined} style={bannerStyle}>
            <PageHeader
                title={artist.name}
                type={t('common.nouns.artist')}
                cover={coverSrc(artist.picture, 640)}
                round
                backdrop={banner ? undefined : coverSrc(artist.picture, 320)}
                description={artist.biography && <ArtistBio name={artist.name} biography={artist.biography} />}
                meta={artist.genres.slice(0, 3)}
                actions={
                    <>
                        <Button
                            variant="primary"
                            pill
                            icon={<Radio />}
                            loading={busy === 'radio'}
                            disabled={busy !== null}
                            onClick={() => void run('radio')}
                        >
                            {t('catalog.artist.radio')}
                        </Button>
                        <IconButton
                            label={t('common.actions.shuffle')}
                            icon={<Shuffle />}
                            variant="ghost"
                            round
                            disabled={busy !== null}
                            onClick={() => void run('shuffle')}
                        />
                        <IconButton
                            label={t('catalog.artist.downloadDiscography')}
                            icon={<Download />}
                            variant="ghost"
                            round
                            onClick={downloadDiscography}
                        />
                        <LikeButton kind="artist" item={artist} size="md" variant="ghost" round />
                        <MoreMenu label={t('catalog.moreOptions', { name: artist.name })} variant="ghost" round>
                            <ArtistMenu artist={artist} />
                        </MoreMenu>
                    </>
                }
            >
                <ArtistSocials name={artist.name} />
            </PageHeader>
        </div>
    );
}
