const AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.flac', '.wav', '.ogg', '.aac'];

export const trackerAudioUrl = (url: string | null | undefined): string | null => {
    const raw = url?.trim();
    if (!raw) return null;
    const pillows = raw.match(/^https?:\/\/(?:www\.)?pillows\.su\/f\/([a-f0-9]+)/i);
    if (pillows) return `https://api.pillows.su/api/download/${pillows[1]}`;
    return AUDIO_EXTENSIONS.some((ext) => raw.toLowerCase().includes(ext)) ? raw : null;
};
