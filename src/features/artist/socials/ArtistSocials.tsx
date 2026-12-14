import { useTranslation } from 'react-i18next';
import { getArtistSocials } from '@/engine/api/artist-socials';
import { useQuery } from '@/features/shared';
import { groupSocialLinks, splitSocialGroups } from './group';
import { SocialGroupButton } from './SocialGroupButton';
import { SocialMoreMenu } from './SocialMoreMenu';
import styles from './Socials.module.css';

export function ArtistSocials({ name }: { name: string }) {
    const { t } = useTranslation();
    const { data } = useQuery(`artist-socials:${name}`, (signal) => getArtistSocials(name, { signal }));
    if (!data?.length) return null;
    const { primary, rest } = splitSocialGroups(groupSocialLinks(data));

    return (
        <nav className={styles.socials} aria-label={t('catalog.artist.socials.label', { name })}>
            {primary.map((group) => (
                <SocialGroupButton key={group.key} group={group} />
            ))}
            {rest.length > 0 && <SocialMoreMenu groups={rest} />}
        </nav>
    );
}
