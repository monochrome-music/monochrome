import type { PublicProfile, UserPlaylist } from '@/engine/types';
import { AlbumCard, coverSrc, userPlaylistPath } from '@/features/shared';
import { EmptyState, MediaCard, MediaGrid, Section } from '@/ui';
import styles from './Profile.module.css';
import { LastfmSections } from './LastfmSections';
import { ProfileHeader } from './ProfileHeader';

function PublicPlaylistCard({ playlist }: { playlist: UserPlaylist }) {
    return (
        <MediaCard
            title={playlist.name}
            subtitle={`${playlist.numberOfTracks} ${playlist.numberOfTracks === 1 ? 'track' : 'tracks'}`}
            cover={coverSrc(playlist.cover)}
            collage={playlist.images.map((image) => coverSrc(image, 160))}
            href={userPlaylistPath(playlist.id)}
        />
    );
}

export function ProfileContent({ profile, onEdit }: { profile: PublicProfile; onEdit?: () => void }) {
    const owner = !!onEdit;
    const showPlaylists = owner || profile.privacy.playlists !== 'private';
    const playlists = profile.playlists.filter((playlist) => owner || playlist.isPublic);
    const lastfm = profile.privacy.lastfm !== 'private' ? profile.lastfmUsername : null;

    return (
        <>
            <ProfileHeader profile={profile} onEdit={onEdit} />
            {profile.favoriteAlbums.length > 0 && (
                <Section title="Favorite albums of all time">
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
                <Section title={owner ? 'Playlists' : 'Public playlists'}>
                    {playlists.length ? (
                        <MediaGrid>
                            {playlists.map((playlist) => (
                                <PublicPlaylistCard key={playlist.id} playlist={playlist} />
                            ))}
                        </MediaGrid>
                    ) : (
                        <EmptyState title="No public playlists" compact />
                    )}
                </Section>
            )}
            {lastfm && <LastfmSections key={lastfm} user={lastfm} />}
        </>
    );
}
