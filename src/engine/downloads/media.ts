import { detectAudioFormat } from '@/lib/audio-format';

export type AudioExtension = 'flac' | 'm4a' | 'mp4' | 'mp3' | 'ogg' | 'opus' | 'm3u8' | 'ts';

export const extensionFromBlob = async (blob: Blob): Promise<AudioExtension> => {
    const format = detectAudioFormat(new DataView(await blob.slice(0, 200).arrayBuffer()), blob.type);
    if (format === 'mp4') return blob.type.includes('video') ? 'mp4' : 'm4a';
    if (format === 'ogg' && blob.type === 'audio/opus') return 'opus';
    return format ?? 'flac';
};

const REVOKE_AFTER_MS = 120_000;

export const saveBlob = (blob: Blob, filename: string): void => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
};
