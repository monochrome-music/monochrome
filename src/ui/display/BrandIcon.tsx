import type { SVGProps } from 'react';

interface BrandIconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
    icon: { path: string; title: string };
    size?: number;
}

export function BrandIcon({ icon, size = 24, ...rest }: BrandIconProps) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" {...rest}>
            <path d={icon.path} />
        </svg>
    );
}
