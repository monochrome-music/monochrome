import { useEffect, useState, useSyncExternalStore } from 'react';
import { subscribeSources } from '@/engine/api/source-choice';
import { loadWaveform, waveformKey } from '@/engine/playback/waveform';
import type { Track } from '@/engine/types';
import { waveformMask } from './waveformMask';

export function useWaveform(track: Track | null, enabled: boolean): string | null {
    const key = useSyncExternalStore(subscribeSources, () => (enabled && track ? waveformKey(track) : null));
    const [mask, setMask] = useState<{ key: string; url: string } | null>(null);

    useEffect(() => {
        if (!track || !key) return;
        const controller = new AbortController();
        void loadWaveform(track, controller.signal).then((peaks) => {
            if (!peaks || controller.signal.aborted) return;
            const url = waveformMask(peaks);
            if (url) setMask({ key, url });
        });
        return () => controller.abort();
    }, [track, key]);

    return mask?.key === key ? mask.url : null;
}
