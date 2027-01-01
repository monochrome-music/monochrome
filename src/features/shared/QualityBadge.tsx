import { Popover } from '@base-ui/react/popover';
import { use } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { formatKhz, pcmKbps, qualityTier, servedLabel, type QualityTier } from '@/engine/api/probe';
import type { Quality, StreamProbe, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import type { MessageKey } from '@/i18n/keys';
import { useOfflineProbe } from '@/stores/offline';
import { useSetting } from '@/stores/settings';
import { PortalContext } from '@/ui/overlay/portalContext';
import styles from './QualityBadge.module.css';
import { SpectrimaMark } from './SpectrimaMark';

type QualityBadgeProps =
    { quality: Quality; served?: never } | { served: StreamProbe; quality?: never; spectrima?: boolean };

const TIERS: Record<QualityTier, { title: MessageKey; level: number }> = {
    hires: { title: 'shared.quality.tiers.hires', level: 3 },
    lossless: { title: 'shared.quality.tiers.lossless', level: 2 },
    lossy: { title: 'shared.quality.tiers.lossy', level: 1 },
};

const LEVELS = 3;
const SPEC_SEPARATOR = ' · ';

const channelText = (channels: number | null): string | null => {
    if (!channels) return null;
    if (channels === 1) return i18n.t('shared.quality.mono');
    if (channels === 2) return i18n.t('shared.quality.stereo');
    return i18n.t('shared.quality.channels', { count: channels });
};

const CODEC_NAMES: Record<StreamProbe['codec'], string> = { flac: 'FLAC', aac: 'AAC', mp3: 'MP3', ogg: 'Ogg Vorbis' };

const specsOf = (served: StreamProbe): string[] =>
    [
        served.lossless && served.bitDepth ? i18n.t('shared.quality.bitDepth', { value: served.bitDepth }) : null,
        served.lossless && served.sampleRateHz
            ? i18n.t('shared.quality.sampleRate', { value: formatKhz(served.sampleRateHz) })
            : null,
        !served.lossless && served.bitrateKbps ? i18n.t('shared.quality.bitrate', { value: served.bitrateKbps }) : null,
        served.lossless ? null : CODEC_NAMES[served.codec],
        channelText(served.channels),
    ].filter((spec): spec is string => Boolean(spec));

function QualityCard({ served, spectrima }: { served: StreamProbe; spectrima: boolean }) {
    const tier = qualityTier(served);
    const { title, level } = TIERS[tier];
    const pcm = pcmKbps(served);
    const { t } = useTranslation();
    const source = served.source || t('shared.quality.auto');
    return (
        <div className={styles.card} data-tier={tier}>
            <div className={styles.head}>
                <span className={styles.title}>{t(title)}</span>
                <span
                    className={styles.meter}
                    aria-label={t('shared.quality.level', { level, max: LEVELS })}
                    role="img"
                >
                    {Array.from({ length: LEVELS }, (_, index) => index + 1).map((step) => (
                        <span key={step} data-on={step <= level || undefined} />
                    ))}
                </span>
            </div>
            <span className={styles.specs}>{specsOf(served).join(SPEC_SEPARATOR)}</span>
            <span className={styles.foot} data-wrap={spectrima || undefined}>
                {spectrima ? (
                    <Trans
                        i18nKey="shared.quality.spectrima"
                        components={{ a: <a href="https://spectrima.org" target="_blank" rel="noopener" /> }}
                    />
                ) : pcm ? (
                    t('shared.quality.pcmVia', { kbps: formatNumber(pcm), source })
                ) : (
                    t('shared.quality.via', { source })
                )}
            </span>
        </div>
    );
}

function ServedBadge({ served, spectrima }: { served: StreamProbe; spectrima: boolean }) {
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
                {spectrima && <SpectrimaMark className={styles.mark} />}
                {servedLabel(served)}
            </Popover.Trigger>
            <Popover.Portal container={root ?? undefined}>
                <Popover.Positioner side="top" sideOffset={8} className={styles.positioner}>
                    <Popover.Popup className={styles.popup}>
                        <QualityCard served={served} spectrima={spectrima} />
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    );
}

export function QualityBadge(props: QualityBadgeProps) {
    const visible = useSetting('showQualityBadges');
    if (!visible) return null;
    if (props.served) return <ServedBadge served={props.served} spectrima={props.spectrima ?? false} />;
    return <span className={styles.badge}>{props.quality === 'LOSSLESS' ? 'FLAC' : 'AAC'}</span>;
}

export function TrackQualityBadge({ track }: { track: Track }) {
    const { t } = useTranslation();
    const saved = useOfflineProbe(track.id);
    const local = track.source.type === 'local' ? track.source.probe : undefined;
    const probe = saved ?? (local && { ...local, source: t('library.tabs.localFiles') });
    return probe ? <QualityBadge served={probe} /> : <QualityBadge quality={track.audioQuality} />;
}
