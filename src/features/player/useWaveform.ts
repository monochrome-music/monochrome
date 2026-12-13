import { useEffect, useState } from 'react';
import { loadWaveform } from '@/engine/playback/waveform';
import type { Track } from '@/engine/types';
import { waveformMask } from './waveformMask';

export function useWaveform(track: Track | null, enabled: boolean): string | null {
    const [mask, setMask] = useState<{ id: string; url: string } | null>(null);

    useEffect(() => {
        if (!track || !enabled) return;
        let live = true;
        void loadWaveform(track).then((peaks) => {
            const url = peaks && waveformMask(peaks);
            if (live && url) setMask({ id: track.id, url });
        });
        return () => {
            live = false;
        };
    }, [track, enabled]);

    return enabled && mask && mask.id === track?.id ? mask.url : null;
}
