import { Ellipsis } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Menu, MenuItem, MenuLabel } from '@/ui';
import type { SocialGroup } from './group';
import { openLink } from './openLink';
import { SocialIcon } from './SocialIcon';
import styles from './Socials.module.css';

function MoreGroup({ group }: { group: SocialGroup }) {
    const { t } = useTranslation();
    const icon = <SocialIcon service={group.key} />;
    const label = group.key === 'web' ? t('catalog.artist.socials.websites') : group.label;
    const [only] = group.links;
    if (only && group.links.length === 1) {
        return (
            <MenuItem icon={icon} onSelect={() => openLink(only.url)}>
                {label}
            </MenuItem>
        );
    }
    return (
        <>
            <MenuLabel>{label}</MenuLabel>
            {group.links.map((link) => (
                <MenuItem key={link.url} icon={icon} onSelect={() => openLink(link.url)}>
                    {link.text}
                </MenuItem>
            ))}
        </>
    );
}

export function SocialMoreMenu({ groups }: { groups: SocialGroup[] }) {
    const { t } = useTranslation();
    return (
        <Menu
            label={t('catalog.artist.socials.moreLinks')}
            trigger={(props) => (
                <button
                    {...props}
                    type="button"
                    className={styles.link}
                    title={t('catalog.artist.socials.moreLinks')}
                    aria-label={t('catalog.artist.socials.moreLinksCount', { count: groups.length })}
                >
                    <Ellipsis />
                </button>
            )}
        >
            {groups.map((group) => (
                <MoreGroup key={group.key} group={group} />
            ))}
        </Menu>
    );
}
