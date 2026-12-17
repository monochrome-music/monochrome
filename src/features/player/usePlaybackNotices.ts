import { useEffect } from 'react';
import { NoSourceError } from '@/engine/api/errors';
import { getPlayer } from '@/engine/playback/player';
import { i18n } from '@/i18n';
import { buildErrorReportUrl } from '@/lib/error-report';
import { toast } from '@/ui';

const ERROR_DURATION_MS = 10000;

export function usePlaybackNotices() {
    useEffect(
        () =>
            getPlayer().core.events.on('unavailable', (track, message, cause) => {
                if (cause instanceof NoSourceError && cause.missing) {
                    toast.error(message, { duration: ERROR_DURATION_MS });
                    return;
                }
                const details = { trackId: track.id, source: track.source.type, error: cause };
                toast.error(message, {
                    duration: ERROR_DURATION_MS,
                    action: {
                        label: i18n.t('player.notices.report'),
                        onClick: () => window.open(buildErrorReportUrl(message, details), '_blank', 'noopener'),
                    },
                });
            }),
        []
    );
}
