import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import clsx from 'clsx';
import { use, type ReactNode } from 'react';
import { placementProps } from './placement';
import { PortalContext } from './portalContext';
import styles from './Tooltip.module.css';
import type { Placement } from './useAnchoredPosition';

interface TooltipProps {
    content: ReactNode;
    children: ReactNode;
    placement?: Placement;
    delay?: number;
    className?: string;
}

export function Tooltip({ content, children, placement = 'top', delay = 400, className }: TooltipProps) {
    const root = use(PortalContext);
    return (
        <BaseTooltip.Root>
            <BaseTooltip.Trigger delay={delay} render={<span className={clsx(styles.anchor, className)} />}>
                {children}
            </BaseTooltip.Trigger>
            <BaseTooltip.Portal container={root ?? undefined}>
                <BaseTooltip.Positioner
                    className={styles.positioner}
                    sideOffset={8}
                    collisionPadding={8}
                    {...placementProps(placement)}
                >
                    <BaseTooltip.Popup className={styles.tooltip}>{content}</BaseTooltip.Popup>
                </BaseTooltip.Positioner>
            </BaseTooltip.Portal>
        </BaseTooltip.Root>
    );
}
