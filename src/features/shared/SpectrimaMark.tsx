import { useId } from 'react';

export function SpectrimaMark({ className }: { className?: string }) {
    const id = useId();
    return (
        <svg viewBox="7 11 50 42" className={className} role="img" aria-label="Spectrima">
            <defs>
                <linearGradient id={`${id}warm`}>
                    <stop stopColor="#ff4d6d" />
                    <stop offset=".5" stopColor="#ff9a3d" />
                    <stop offset="1" stopColor="#ffe066" />
                </linearGradient>
                <linearGradient id={`${id}cool`}>
                    <stop stopColor="#38d996" />
                    <stop offset=".5" stopColor="#38a3ff" />
                    <stop offset="1" stopColor="#9a6bff" />
                </linearGradient>
            </defs>
            <path
                fill={`url(#${id}warm)`}
                d="M18.39 35.57A20.01 20.01 0 0 1 56 21.88L42.84 26.67A6 6 0 0 0 31.56 30.78Z"
            />
            <path
                fill={`url(#${id}cool)`}
                d="M45.61 28.43A20.01 20.01 0 0 1 8 42.12L21.16 37.33A6 6 0 0 0 32.44 33.22Z"
            />
        </svg>
    );
}
