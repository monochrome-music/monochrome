import { Menu, MenuItem, MenuLabel } from '@/ui';
import type { SocialGroup } from './group';
import { openLink } from './openLink';
import { SocialIcon } from './SocialIcon';
import styles from './Socials.module.css';

export function SocialGroupButton({ group }: { group: SocialGroup }) {
    const [only] = group.links;
    if (only && group.links.length === 1) {
        return (
            <a
                href={only.url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.link}
                title={group.label}
                aria-label={group.label}
            >
                <SocialIcon service={group.key} />
            </a>
        );
    }
    return (
        <Menu
            label={group.label}
            trigger={(props) => (
                <button
                    {...props}
                    type="button"
                    className={styles.link}
                    title={group.label}
                    aria-label={`${group.label} (${group.links.length} links)`}
                >
                    <SocialIcon service={group.key} />
                    <span className={styles.count}>{group.links.length}</span>
                </button>
            )}
        >
            <MenuLabel>{group.label}</MenuLabel>
            {group.links.map((link) => (
                <MenuItem key={link.url} onSelect={() => openLink(link.url)}>
                    {link.text}
                </MenuItem>
            ))}
        </Menu>
    );
}
