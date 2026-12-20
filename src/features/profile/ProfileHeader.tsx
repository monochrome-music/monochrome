import { Pencil } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { Profile } from '@/engine/types';
import { Avatar, Button, TextLink } from '@/ui';
import styles from './Profile.module.css';
import { ProfileStatus } from './ProfileStatus';

const webLink = (raw: string) => {
    try {
        const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        return { href: url.href, label: url.host + url.pathname.replace(/\/$/, '') };
    } catch {
        return null;
    }
};

export function ProfileHeader({ profile, onEdit }: { profile: Profile; onEdit?: () => void }) {
    const { t } = useTranslation();
    const name = profile.displayName || profile.username;
    const showScrobbles = profile.privacy.lastfm !== 'private';
    const lastfm = showScrobbles ? profile.lastfmUsername : null;
    const sonosphere = showScrobbles ? profile.sonosphereUsername : null;
    const banner = profile.banner
        ? ({ '--banner': `url(${JSON.stringify(profile.banner)})` } as CSSProperties)
        : undefined;
    const website = profile.website ? webLink(profile.website) : null;

    return (
        <header className={styles.header}>
            <div className={styles.banner} style={banner} aria-hidden="true" />
            <div className={styles.identity}>
                <Avatar src={profile.avatarUrl} name={name} className={styles.avatar} />
                <h1 className={styles.name}>{name}</h1>
                <span className={styles.username}>{`@${profile.username}`}</span>
                <ProfileStatus status={profile.status} />
                {profile.about && <p className={styles.about}>{profile.about}</p>}
                {(website || lastfm || sonosphere) && (
                    <div className={styles.links}>
                        {website && (
                            <TextLink href={website.href} external>
                                {website.label}
                            </TextLink>
                        )}
                        {lastfm && (
                            <TextLink href={`https://www.last.fm/user/${encodeURIComponent(lastfm)}`} external>
                                Last.fm
                            </TextLink>
                        )}
                        {sonosphere && (
                            <TextLink href={`https://sonosphere.fm/user/${encodeURIComponent(sonosphere)}`} external>
                                Sonosphere
                            </TextLink>
                        )}
                    </div>
                )}
                {onEdit && (
                    <Button variant="secondary" pill icon={<Pencil />} onClick={onEdit} className={styles.edit}>
                        {t('account.profile.edit')}
                    </Button>
                )}
            </div>
        </header>
    );
}
