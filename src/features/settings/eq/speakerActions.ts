import type { TargetCurve } from '@/engine/audio/autoeq-data';
import { parseRawData } from '@/engine/audio/autoeq-parse';
import { measureRoom } from '@/engine/audio/room-measure';
import {
    SPEAKER_CONFIGS,
    SPEAKER_SAMPLE_RATE,
    exportSpeakerEq,
    importSpeakerEq,
    runSpeakerAutoEq,
    type SpeakerChannelId,
} from '@/engine/audio/speaker-eq';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import type { MessageKey } from '@/i18n/keys';
import { toast } from '@/ui';
import { downloadFile, pickFile, pickTextFile, today } from '../files';
import { applySpeakerChannel, useSpeakerEq } from './speakerStore';

export const CHANNEL_LABELS: Record<SpeakerChannelId, MessageKey> = {
    FL: 'settings.eq.speaker.channels.fl',
    FR: 'settings.eq.speaker.channels.fr',
    C: 'settings.eq.speaker.channels.c',
    LFE: 'settings.eq.speaker.channels.lfe',
    SL: 'settings.eq.speaker.channels.sl',
    SR: 'settings.eq.speaker.channels.sr',
    SBL: 'settings.eq.speaker.channels.sbl',
    SBR: 'settings.eq.speaker.channels.sbr',
};

const CUSTOM_TARGET_ID = 'custom_speaker_target';
const STATUS_CLEAR_MS = 2000;

const flash = (status: string) => {
    useSpeakerEq.getState().setStatus(status);
    setTimeout(() => {
        if (useSpeakerEq.getState().status === status) useSpeakerEq.getState().setStatus('');
    }, STATUS_CLEAR_MS);
};

export const findTarget = (targets: readonly TargetCurve[], id: string): TargetCurve | undefined =>
    id === CUSTOM_TARGET_ID ? (useSpeakerEq.getState().customTarget ?? undefined) : targets.find((t) => t.id === id);

const measureError = (error: unknown) =>
    error instanceof DOMException && error.name === 'NotAllowedError'
        ? i18n.t('settings.eq.speaker.micDenied')
        : i18n.t('settings.eq.speaker.measureFailed');

export const pointCount = (count: number): string => i18n.t('settings.eq.speaker.points', { count });

export const measureChannels = async (
    ids: readonly SpeakerChannelId[],
    onStatus: (status: string | null) => void
): Promise<void> => {
    onStatus(i18n.t('settings.eq.speaker.requestingMic'));
    const all = ids.length > 1;
    try {
        const points = await measureRoom((pct) => {
            const percent = formatNumber(pct / 100, { style: 'percent', maximumFractionDigits: 0 });
            onStatus(
                all
                    ? i18n.t('settings.eq.speaker.measuringAll', { percent })
                    : i18n.t('settings.eq.speaker.measuring', { percent })
            );
        });
        const { patchChannel } = useSpeakerEq.getState();
        ids.forEach((id) => patchChannel(id, { measurement: points }));
        onStatus(
            all
                ? i18n.t('settings.eq.speaker.measuredAll', {
                      points: pointCount(points.length),
                      channels: i18n.t('settings.eq.speaker.channelCount', { count: ids.length }),
                  })
                : i18n.t('settings.eq.speaker.measured', { points: pointCount(points.length) })
        );
    } catch (error) {
        onStatus(measureError(error));
    }
};

export const importMeasurement = async (id: SpeakerChannelId): Promise<void> => {
    const text = await pickTextFile('.txt,.csv');
    if (text === null) return;
    const data = parseRawData(text);
    if (!data.length) return void toast.error(i18n.t('settings.eq.speaker.measurementInvalid'));
    useSpeakerEq.getState().patchChannel(id, { measurement: data });
};

export const importTarget = async (): Promise<void> => {
    const file = await pickFile('.txt,.csv');
    if (!file) return;
    const data = parseRawData(await file.text().catch(() => ''));
    if (!data.length) return void toast.error(i18n.t('settings.eq.speaker.targetInvalid'));
    const state = useSpeakerEq.getState();
    state.setCustomTarget({ id: CUSTOM_TARGET_ID, label: file.name.replace(/\.(txt|csv)$/i, ''), data });
    state.patchChannel(state.active, { targetId: CUSTOM_TARGET_ID });
};

const optimize = (targets: readonly TargetCurve[], id: SpeakerChannelId): boolean => {
    const state = useSpeakerEq.getState();
    const channel = state.channels[id];
    const target = findTarget(targets, channel.targetId);
    if (!channel.measurement) return false;
    const result = runSpeakerAutoEq(channel.measurement, target?.data ?? [], {
        bandCount: state.bandCount,
        bassCutoff: state.bassCutoff,
        roomLimit: state.roomLimit,
        sampleRate: SPEAKER_SAMPLE_RATE,
    });
    state.patchChannel(id, result);
    return true;
};

export const autoEqActive = (targets: readonly TargetCurve[]): void => {
    const { active } = useSpeakerEq.getState();
    if (!optimize(targets, active)) return;
    applySpeakerChannel(useSpeakerEq.getState().channels[active]);
    flash(i18n.t('settings.eq.speaker.optimized', { channel: i18n.t(CHANNEL_LABELS[active]) }));
};

export const autoEqAll = (targets: readonly TargetCurve[]): void => {
    const { config } = useSpeakerEq.getState();
    const done = SPEAKER_CONFIGS[config].filter((id) => optimize(targets, id));
    if (!done.length) return;
    const state = useSpeakerEq.getState();
    applySpeakerChannel(state.channels[state.active]);
    flash(i18n.t('settings.eq.speaker.optimizedCount', { count: done.length }));
};

export const exportSpeakerJson = (): void => {
    const { config, channels } = useSpeakerEq.getState();
    const data = exportSpeakerEq(config, channels);
    downloadFile(`SpeakerEQ_${config}_${today()}.json`, JSON.stringify(data, null, 2), 'application/json');
};

export const importSpeakerJson = async (): Promise<void> => {
    const text = await pickTextFile('.json');
    if (text === null) return;
    try {
        const state = useSpeakerEq.getState();
        const result = importSpeakerEq(text, state.channels);
        state.loadChannels(result.config, result.channels);
        flash(i18n.t('settings.eq.speaker.loaded', { count: result.loaded }));
    } catch (error) {
        const message = error instanceof Error ? error.message : i18n.t('settings.eq.speaker.invalidJson');
        flash(i18n.t('settings.eq.speaker.error', { message }));
    }
};
