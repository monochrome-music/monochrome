import { Popover } from '@base-ui/react/popover';
import { use } from 'react';
import { channelLabel, formatKhz, pcmKbps, qualityTier, servedLabel, type QualityTier } from '@/engine/api/probe';
import type { Quality, StreamProbe } from '@/engine/types';
import { useSetting } from '@/stores/settings';
import { PortalContext } from '@/ui/overlay/portalContext';
import styles from './QualityBadge.module.css';

type QualityBadgeProps = { quality: Quality; served?: never } | { served: StreamProbe; quality?: never };

const TIERS: Record<QualityTier, { title: string; level: number }> = {
    hires: { title: 'Hi-Res Lossless', level: 3 },
    lossless: { title: 'Lossless', level: 2 },
    lossy: { title: 'Lossy', level: 1 },
};

const CODEC_NAMES: Record<StreamProbe['codec'], string> = { flac: 'FLAC', aac: 'AAC', mp3: 'MP3', ogg: 'Ogg Vorbis' };

const specsOf = (served: StreamProbe): string[] =>
    [
        served.lossless && served.bitDepth ? `${served.bitDepth} bit` : null,
        served.lossless && served.sampleRateHz ? `${formatKhz(served.sampleRateHz)} kHz` : null,
        !served.lossless && served.bitrateKbps ? `${served.bitrateKbps} kbps` : null,
        served.lossless ? null : CODEC_NAMES[served.codec],
        channelLabel(served.channels),
    ].filter((spec): spec is string => Boolean(spec));

function QualityCard({ served }: { served: StreamProbe }) {
    const tier = qualityTier(served);
    const { title, level } = TIERS[tier];
    const pcm = pcmKbps(served);
    return (
        <div className={styles.card} data-tier={tier}>
            <div className={styles.head}>
                <span className={styles.title}>{title}</span>
                <span className={styles.meter} aria-label={`Quality level ${level} of 3`} role="img">
                    {[1, 2, 3].map((step) => (
                        <span key={step} data-on={step <= level || undefined} />
                    ))}
                </span>
            </div>
            <span className={styles.specs}>{specsOf(served).join(' · ')}</span>
            <span className={styles.foot}>
                {pcm && `${pcm.toLocaleString()} kbps · `}via {served.source || 'auto'}
            </span>
        </div>
    );
}

function ServedBadge({ served }: { served: StreamProbe }) {
    const root = use(PortalContext);
    return (
        <Popover.Root>
            <Popover.Trigger
                openOnHover
                delay={200}
                closeDelay={120}
                className={styles.badge}
                data-tier={qualityTier(served)}
                onClick={(event) => event.stopPropagation()}
            >
                {servedLabel(served)}
            </Popover.Trigger>
            <Popover.Portal container={root ?? undefined}>
                <Popover.Positioner side="top" sideOffset={8} className={styles.positioner}>
                    <Popover.Popup className={styles.popup}>
                        <QualityCard served={served} />
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    );
}

export function QualityBadge({ quality, served }: QualityBadgeProps) {
    const visible = useSetting('showQualityBadges');
    if (!visible) return null;
    if (served) return <ServedBadge served={served} />;
    return <span className={styles.badge}>{quality === 'LOSSLESS' ? 'FLAC' : 'AAC'}</span>;
}
