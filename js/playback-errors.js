const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

export function isUnsupportedMediaError(error) {
    const mediaError = error?.target?.error || error?.currentTarget?.error || error?.error || error;
    return error?.name === 'NotSupportedError' || mediaError?.code === MEDIA_ERR_SRC_NOT_SUPPORTED;
}

export function isSamePlaybackGeneration(player, playbackSequence) {
    return player.playbackSequence === playbackSequence;
}
