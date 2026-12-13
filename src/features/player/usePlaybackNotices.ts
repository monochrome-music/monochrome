import { useEffect } from 'react';
import { getPlayer } from '@/engine/playback/player';
import { buildErrorReportUrl } from '@/lib/error-report';
import { toast } from '@/ui';

const ERROR_DURATION_MS = 10000;

export function usePlaybackNotices() {
    useEffect(
        () =>
            getPlayer().core.events.on('unavailable', (track, message, cause) => {
                const details = { trackId: track.id, source: track.source.type, error: cause };
                toast.error(message, {
                    duration: ERROR_DURATION_MS,
                    action: {
                        label: 'Report this issue',
                        onClick: () => window.open(buildErrorReportUrl(message, details), '_blank', 'noopener'),
                    },
                });
            }),
        []
    );
}
