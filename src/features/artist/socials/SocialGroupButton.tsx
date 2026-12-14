import { useTranslation } from 'react-i18next';
import { Menu, MenuItem, MenuLabel } from '@/ui';
import type { SocialGroup } from './group';
import { openLink } from './openLink';
import { SocialIcon } from './SocialIcon';
import styles from './Socials.module.css';

export function SocialGroupButton({ group }: { group: SocialGroup }) {
    const { t } = useTranslation();
    const label = group.key === 'web' ? t('catalog.artist.socials.website') : group.label;
    const [only] = group.links;
    if (only && group.links.length === 1) {
        return (
            <a
                href={only.url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.link}
                title={label}
                aria-label={label}
            >
                <SocialIcon service={group.key} />
            </a>
        );
    }
    return (
        <Menu
            label={label}
            trigger={(props) => (
                <button
                    {...props}
                    type="button"
                    className={styles.link}
                    title={label}
                    aria-label={t('catalog.artist.socials.groupLinks', { name: label, count: group.links.length })}
                >
                    <SocialIcon service={group.key} />
                </button>
            )}
        >
            <MenuLabel>{label}</MenuLabel>
            {group.links.map((link) => (
                <MenuItem key={link.url} onSelect={() => openLink(link.url)}>
                    {link.text}
                </MenuItem>
            ))}
        </Menu>
    );
}
