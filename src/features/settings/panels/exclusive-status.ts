import type { OutputStatus } from '@/engine/playback/native';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import type { MessageKey } from '@/i18n/keys';

export type OutputTone = 'ok' | 'warn' | null;

export interface OutputDescription {
    text: string;
    tone: OutputTone;
    volumeNote: string | null;
}

const REASONS: Record<string, MessageKey> = {
    busy: 'settings.audio.exclusiveMode.reasons.busy',
    'not-allowed': 'settings.audio.exclusiveMode.reasons.notAllowed',
    format: 'settings.audio.exclusiveMode.reasons.format',
    unavailable: 'settings.audio.exclusiveMode.reasons.unavailable',
    stalled: 'settings.audio.exclusiveMode.reasons.stalled',
    resources: 'settings.audio.exclusiveMode.reasons.resources',
    stream: 'settings.audio.exclusiveMode.reasons.stream',
    error: 'settings.audio.exclusiveMode.reasons.error',
};

const kilohertz = (hz: number): string =>
    i18n.t('settings.format.kilohertz', { value: formatNumber(hz / 1000, { maximumFractionDigits: 1 }) });

const plain = (text: string, tone: OutputTone = null): OutputDescription => ({ text, tone, volumeNote: null });

export const describeOutput = (status: OutputStatus): OutputDescription => {
    if (status.failed) return plain(i18n.t('settings.audio.exclusiveMode.status.unavailable'), 'warn');
    if (!status.enabled || status.pending) return plain(i18n.t('settings.audio.exclusiveMode.status.opening'));
    if (status.web) return plain(i18n.t('settings.audio.exclusiveMode.status.web'), 'warn');
    const device = status.device;
    if (!device) {
        return status.error
            ? plain(i18n.t('settings.audio.exclusiveMode.status.noDevice'), 'warn')
            : plain(i18n.t('settings.audio.exclusiveMode.status.opening'));
    }
    if (device.mode !== 'exclusive') {
        const key = device.reason ? REASONS[device.reason] : undefined;
        const reason = key ? i18n.t(key) : device.reason || device.detail;
        return reason
            ? plain(i18n.t('settings.audio.exclusiveMode.status.sharedReason', { reason }), 'warn')
            : plain(i18n.t('settings.audio.exclusiveMode.status.shared'));
    }
    const rate = kilohertz(device.sampleRate ?? 0);
    const bits = device.bits ?? 0;
    const depth =
        device.format === 'float32'
            ? i18n.t('settings.audio.exclusiveMode.status.float')
            : i18n.t('settings.audio.exclusiveMode.status.bits', { bits });
    const volumeNote = device.hwVolume ? null : i18n.t('settings.audio.exclusiveMode.status.softwareVolume');
    if (device.bitPerfect) {
        const source = i18n.t('settings.audio.exclusiveMode.status.bits', { bits: device.srcBits || bits });
        return {
            text: i18n.t('settings.audio.exclusiveMode.status.bitPerfect', { depth: source, rate }),
            tone: 'ok',
            volumeNote,
        };
    }
    if (device.resampled) {
        return { text: i18n.t('settings.audio.exclusiveMode.status.resampled', { rate }), tone: 'warn', volumeNote };
    }
    if (!device.srcRate) {
        return {
            text: i18n.t('settings.audio.exclusiveMode.status.exclusive', { depth, rate }),
            tone: 'ok',
            volumeNote,
        };
    }
    const why =
        device.lossless === false
            ? i18n.t('settings.audio.exclusiveMode.why.lossy')
            : device.softVolume
              ? i18n.t('settings.audio.exclusiveMode.why.softwareVolume')
              : (device.srcBits ?? 0) > bits
                ? i18n.t('settings.audio.exclusiveMode.why.dithered', { bits })
                : i18n.t('settings.audio.exclusiveMode.why.converted');
    return {
        text: i18n.t('settings.audio.exclusiveMode.status.notBitPerfect', { depth, rate, why }),
        tone: 'warn',
        volumeNote,
    };
};
