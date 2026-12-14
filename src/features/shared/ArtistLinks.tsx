import clsx from 'clsx';
import { Fragment, type MouseEventHandler } from 'react';
import { useTranslation } from 'react-i18next';
import type { ArtistRef, Track } from '@/engine/types';
import { TextLink } from '@/ui';
import styles from './ArtistLinks.module.css';
import { useCatalogLinkClick } from './catalogLinks';
import { artistPath, trackAlbumPath, trackArtistPath, trackArtists } from './paths';

interface ArtistLinksProps {
    artists: readonly ArtistRef[];
    tone?: 'muted' | 'default';
    className?: string;
    inline?: boolean;
    hrefFor?: (artist: ArtistRef) => string | null;
    clickFor?: (artist: ArtistRef) => MouseEventHandler<HTMLAnchorElement> | undefined;
}

const catalogArtistPath = (artist: ArtistRef): string | null => (artist.id ? artistPath(artist.id) : null);

export function ArtistLinks({
    artists,
    tone = 'muted',
    className,
    inline = false,
    hrefFor = catalogArtistPath,
    clickFor,
}: ArtistLinksProps) {
    const { t } = useTranslation();
    return (
        <span className={clsx(styles.links, inline && styles.inline, className)}>
            {artists.map((artist, index) => {
                const href = hrefFor(artist);
                return (
                    <Fragment key={`${artist.id}-${index}`}>
                        {index > 0 && t('shared.artistSeparator')}
                        {href ? (
                            <TextLink href={href} tone={tone} onClick={clickFor?.(artist)}>
                                {artist.name}
                            </TextLink>
                        ) : (
                            artist.name
                        )}
                    </Fragment>
                );
            })}
        </span>
    );
}

interface TrackLinkProps {
    track: Track;
    tone?: 'muted' | 'default';
    className?: string;
}

export function TrackArtistLinks({ track, tone, className }: TrackLinkProps) {
    const clickFor = useCatalogLinkClick();
    return (
        <ArtistLinks
            artists={trackArtists(track)}
            tone={tone}
            className={className}
            hrefFor={(artist) => trackArtistPath(track, artist)}
            clickFor={(artist) => clickFor(track, 'artist', artist.id)}
        />
    );
}

export function TrackAlbumLink({ track, tone = 'muted', className }: TrackLinkProps) {
    const clickFor = useCatalogLinkClick();
    if (!track.album?.title) return null;
    const href = trackAlbumPath(track);
    if (!href) return <span className={className}>{track.album.title}</span>;
    return (
        <TextLink href={href} tone={tone} className={className} onClick={clickFor(track, 'album', track.album.id)}>
            {track.album.title}
        </TextLink>
    );
}
