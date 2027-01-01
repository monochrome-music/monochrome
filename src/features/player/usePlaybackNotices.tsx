import { useEffect } from 'react';
import { Trans } from 'react-i18next';
import { isRateLimit, onSourceFallback } from '@/engine/api/source-choice';
import { getPlayer } from '@/engine/playback/player';
import { sourceName } from '@/features/shared/sourceName';
import { i18n } from '@/i18n';
import { buildErrorReportUrl } from '@/lib/error-report';
import { toast } from '@/ui';

const ERROR_DURATION_MS = 10000;
const SPECTRIMA_URL = 'https://spectrima.org';

export function usePlaybackNotices() {
    useEffect(
        () =>
            getPlayer().core.events.on('unavailable', (track, message, cause, session) => {
                if (session === 'limited' || isRateLimit(cause)) {
                    toast.error(message, { duration: ERROR_DURATION_MS });
                    return;
                }
                if (!session) {
                    toast.error(
                        <>
                            {message}{' '}
                            <Trans
                                i18nKey="player.notices.spectrima"
                                components={{ a: <a href={SPECTRIMA_URL} target="_blank" rel="noopener" /> }}
                            />
                        </>,
                        { duration: ERROR_DURATION_MS }
                    );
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

    useEffect(
        () =>
            onSourceFallback((song, source) => {
                toast(i18n.t('shared.source.unavailable', { source: sourceName(source), title: song.title }), {
                    description: i18n.t('shared.source.usingAutomatic'),
                });
            }),
        []
    );
}
