import { Ellipsis } from 'lucide-react';
import { Menu, MenuItem, MenuLabel } from '@/ui';
import type { SocialGroup } from './group';
import { openLink } from './openLink';
import { SocialIcon } from './SocialIcon';
import styles from './Socials.module.css';

function MoreGroup({ group }: { group: SocialGroup }) {
    const icon = <SocialIcon service={group.key} />;
    const label = group.key === 'web' ? 'Websites' : group.label;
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
    return (
        <Menu
            label="More links"
            trigger={(props) => (
                <button
                    {...props}
                    type="button"
                    className={styles.link}
                    title="More links"
                    aria-label={`More links (${groups.length})`}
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
