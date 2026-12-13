import { Ellipsis } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton, type IconButtonProps } from '../controls/IconButton';
import { Menu } from './Menu';
import type { Placement } from './useAnchoredPosition';

interface MoreMenuProps {
    label: string;
    children: ReactNode;
    variant?: IconButtonProps['variant'];
    size?: IconButtonProps['size'];
    round?: boolean;
    placement?: Placement;
}

export function MoreMenu({ label, children, variant = 'outline', size, round, placement }: MoreMenuProps) {
    return (
        <Menu
            label={label}
            placement={placement}
            trigger={(props) => (
                <IconButton {...props} label={label} icon={<Ellipsis />} variant={variant} size={size} round={round} />
            )}
        >
            {children}
        </Menu>
    );
}
