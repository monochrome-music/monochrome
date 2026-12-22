import { useTranslation } from 'react-i18next';
import type { PublicProfile, UserPlaylist } from '@/engine/types';
import { AlbumCard, userPlaylistPath } from '@/features/shared';
import { EmptyState, MediaCard, MediaGrid, Section } from '@/ui';
import styles from './Profile.module.css';
import { LastfmSections } from './LastfmSections';
import { ProfileHeader } from './ProfileHeader';
import { useCovers } from '@/stores/customCovers';

function PublicPlaylistCard({ playlist }: { playlist: UserPlaylist }) {
    const covers = useCovers();
    const { t } = useTranslation();
    return (
        <MediaCard
            title={playlist.name}
            subtitle={t('common.entities.track', { count: playlist.numberOfTracks })}
            cover={covers.cover(playlist.cover)}
            collage={playlist.images.map((image) => covers.cover(image, 160))}
            href={userPlaylistPath(playlist.id)}
        />
    );
}

export function ProfileContent({ profile, onEdit }: { profile: PublicProfile; onEdit?: () => void }) {
    const { t } = useTranslation();
    const owner = !!onEdit;
    const showPlaylists = owner || profile.privacy.playlists !== 'private';
    const playlists = profile.playlists.filter((playlist) => owner || playlist.isPublic);
    const lastfm = profile.privacy.lastfm !== 'private' ? profile.lastfmUsername : null;

    return (
        <>
            <ProfileHeader profile={profile} onEdit={onEdit} />
            {profile.favoriteAlbums.length > 0 && (
                <Section title={t('account.profile.favorites.title')}>
                    <div className={styles.favorites}>
                        {profile.favoriteAlbums.map((album) => (
                            <div key={album.id} className={styles.favorite}>
                                <div className={styles.favoriteCard}>
                                    <AlbumCard album={album} />
                                </div>
                                {album.description && <p className={styles.favoriteWhy}>{album.description}</p>}
                            </div>
                        ))}
                    </div>
                </Section>
            )}
            {showPlaylists && (
                <Section title={owner ? t('common.nouns.playlists') : t('account.profile.publicPlaylists')}>
                    {playlists.length ? (
                        <MediaGrid>
                            {playlists.map((playlist) => (
                                <PublicPlaylistCard key={playlist.id} playlist={playlist} />
                            ))}
                        </MediaGrid>
                    ) : (
                        <EmptyState title={t('account.profile.noPublicPlaylists')} compact />
                    )}
                </Section>
            )}
            {lastfm && <LastfmSections key={lastfm} user={lastfm} />}
        </>
    );
}
