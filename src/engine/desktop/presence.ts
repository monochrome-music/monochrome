import { formatKhz } from '@/engine/api/probe';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS, type DiscordButton, type DiscordField } from '@/engine/storage/settings-schema';
import type { StreamProbe, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { getTrackArtists, getTrackTitle } from '@/lib/track';

const SITE = 'https://monochrome.st';
const FORMATS: Record<StreamProbe['codec'], string> = { flac: 'FLAC', aac: 'AAC', mp3: 'MP3', ogg: 'Ogg Vorbis' };
const STATUS = { name: 0, state: 1, details: 2 } as const;
const QUALITY_FIELDS: readonly DiscordField[] = ['format', 'bitDepth', 'sampleRate', 'quality'];

export const DISCORD_SETTINGS = [
    SETTINGS.discordStatusText,
    SETTINGS.discordAppName,
    SETTINGS.discordCustomName,
    SETTINGS.discordLine1,
    SETTINGS.discordLine2,
    SETTINGS.discordLine3,
    SETTINGS.discordBadge,
    SETTINGS.discordProgress,
    SETTINGS.discordLinkLines,
    SETTINGS.discordLinkBadge,
    SETTINGS.discordLinkCover,
    SETTINGS.discordButton1,
    SETTINGS.discordButton2,
] as const;

const lineFields = () => [SETTINGS.discordLine1, SETTINGS.discordLine2, SETTINGS.discordLine3].map(getSetting);

export const showsQuality = (): boolean => lineFields().some((field) => QUALITY_FIELDS.includes(field));

export const presenceLinks = (track: Track) => {
    const { source, album, artist, artists } = track;
    const catalog = !source || source.type === 'catalog';
    const artistId = artist?.id || artists?.[0]?.id;
    return {
        track:
            source?.type === 'local'
                ? null
                : source?.type === 'podcast'
                  ? `${SITE}/podcasts/${source.feedId}`
                  : `${SITE}/track/${track.id}`,
        album: catalog && album?.id ? `${SITE}/album/${album.id}` : null,
        artist: catalog && artistId ? `${SITE}/artist/${artistId}` : null,
    };
};

export const presenceCard = (track: Track, served: StreamProbe | null) => {
    const links = presenceLinks(track);
    const format = served ? FORMATS[served.codec] : null;
    const bitDepth = served?.lossless && served.bitDepth ? `${served.bitDepth}-bit` : null;
    const sampleRate = served?.lossless && served.sampleRateHz ? `${formatKhz(served.sampleRateHz)} kHz` : null;
    const text: Record<DiscordField, string | null> = {
        title: getTrackTitle(track) || i18n.t('engine.unknown.title'),
        artist: getTrackArtists(track) || i18n.t('engine.unknown.artist'),
        album: track.album?.title || null,
        format,
        bitDepth,
        sampleRate,
        quality: [format, bitDepth, sampleRate].filter(Boolean).join(' · ') || null,
        off: null,
    };
    const linkOf = (field: DiscordField) =>
        field === 'album' ? links.album : field === 'artist' ? links.artist : links.track;
    const fields = lineFields();
    const [line1, line2, line3] = fields.map((field) => ({
        text: text[field],
        url: getSetting(SETTINGS.discordLinkLines) && text[field] ? linkOf(field) : null,
    }));

    const appName = getSetting(SETTINGS.discordAppName);
    const status = getSetting(SETTINGS.discordStatusText);
    let name =
        appName === 'custom'
            ? getSetting(SETTINGS.discordCustomName).trim() || null
            : appName === 'app'
              ? null
              : text[appName];
    let display: number = STATUS.name;
    if (status !== 'app') {
        if (fields[0] === status) display = STATUS.details;
        else if (fields[1] === status) display = STATUS.state;
        else name = text[status];
    }

    const targets: Record<DiscordButton, { label: string; url: string | null } | null> = {
        listen: { label: 'Listen on Monochrome', url: links.track ?? SITE },
        album: { label: 'View album', url: links.album },
        artist: { label: 'View artist', url: links.artist },
        off: null,
    };
    const chosen = new Set([getSetting(SETTINGS.discordButton1), getSetting(SETTINGS.discordButton2)]);

    return {
        name,
        status: display,
        details: line1?.text ?? null,
        details_url: line1?.url ?? null,
        state: line2?.text ?? null,
        state_url: line2?.url ?? null,
        large_text: line3?.text ?? (fields[2] === 'album' ? 'Monochrome' : null),
        large_url: getSetting(SETTINGS.discordLinkCover) ? (links.album ?? links.track) : null,
        badge: getSetting(SETTINGS.discordBadge),
        badge_url: getSetting(SETTINGS.discordLinkBadge) ? SITE : null,
        progress: getSetting(SETTINGS.discordProgress),
        buttons: [...chosen].map((button) => targets[button]).filter((button) => button?.url),
    };
};
