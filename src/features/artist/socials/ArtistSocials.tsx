import { getArtistSocials } from '@/engine/api/artist-socials';
import { useQuery } from '@/features/shared';
import { groupSocialLinks, splitSocialGroups } from './group';
import { SocialGroupButton } from './SocialGroupButton';
import { SocialMoreMenu } from './SocialMoreMenu';
import styles from './Socials.module.css';

export function ArtistSocials({ name }: { name: string }) {
    const { data } = useQuery(`artist-socials:${name}`, (signal) => getArtistSocials(name, { signal }));
    if (!data?.length) return null;
    const { primary, rest } = splitSocialGroups(groupSocialLinks(data));

    return (
        <nav className={styles.socials} aria-label={`${name} links`}>
            {primary.map((group) => (
                <SocialGroupButton key={group.key} group={group} />
            ))}
            {rest.length > 0 && <SocialMoreMenu groups={rest} />}
        </nav>
    );
}
