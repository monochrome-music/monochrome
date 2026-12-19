const SESSION_RECHECK_INTERVAL_MS = 60000;

/**
 * Create the media failure handler shared by each playback element.
 *
 * Session checks are asynchronous, so the playback may change while the
 * request is in flight. Only the source and track that started the check may
 * apply its result.
 */
export function createStreamErrorHandler({
    player,
    isPlaybackSessionRejected,
    clearPlaybackSession,
    failStream,
    now = Date.now,
    warn = console.warn,
}) {
    let checkingSession = false;
    let lastRenew = 0;

    const isSamePlayback = (element, trackId, sources, playbackSequence) =>
        player.playbackSequence === playbackSequence &&
        player.activeElement === element &&
        player.currentTrack?.id === trackId &&
        element.currentSrc === sources.currentSrc &&
        element.src === sources.src;

    return function retryStream(element, reason) {
        const track = player.currentTrack;
        if (!track) return;

        const failedSources = {
            currentSrc: element.currentSrc,
            src: element.src,
        };
        const failedSource = failedSources.currentSrc || failedSources.src;
        const failedTrackId = track.id;
        const failedPlaybackSequence = player.playbackSequence;
        if (failedSource && !checkingSession && now() - lastRenew > SESSION_RECHECK_INTERVAL_MS) {
            checkingSession = true;
            void isPlaybackSessionRejected(failedSource)
                .then((rejected) => {
                    if (!isSamePlayback(element, failedTrackId, failedSources, failedPlaybackSequence)) {
                        return;
                    }
                    if (!rejected) return failStream(element, reason);

                    clearPlaybackSession();
                    lastRenew = now();
                    warn(`${reason}: playback session rejected, renewing`);
                    player.playTrackFromQueue(element.currentTime || 0);
                })
                .finally(() => {
                    checkingSession = false;
                });
            return;
        }

        failStream(element, reason);
    };
}
