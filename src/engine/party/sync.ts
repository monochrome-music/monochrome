import type { Party, PlaybackController } from './types';

const PLAYING_DRIFT_SEC = 1.2;
const PAUSED_DRIFT_SEC = 0.5;

export const syncGuestPlayback = async (
    controller: PlaybackController,
    party: Party,
    now = Date.now()
): Promise<void> => {
    const local = controller.getSnapshot();
    const target = party.currentTrack;
    if (!target) {
        if (local.track) controller.pause();
        return;
    }
    if (local.track?.id !== target.id) {
        await controller.playQueue([target], 0, party.playbackTime);
        if (!party.isPlaying) controller.pause();
        return;
    }
    if (party.isPlaying) {
        if (!local.isPlaying) await controller.resume();
        const expected = party.playbackTime + (now - party.playbackTimestamp) / 1000;
        if (Math.abs(local.positionSec - expected) > PLAYING_DRIFT_SEC) controller.seek(expected);
        return;
    }
    if (local.isPlaying) controller.pause();
    if (Math.abs(local.positionSec - party.playbackTime) > PAUSED_DRIFT_SEC) controller.seek(party.playbackTime);
};
