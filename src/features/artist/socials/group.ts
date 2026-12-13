interface SocialLink {
    url: string;
    text: string;
}

export interface SocialGroup {
    key: string;
    label: string;
    order: number;
    links: SocialLink[];
}

const SERVICES: readonly (readonly [string, string, RegExp])[] = [
    ['ytmusic', 'YouTube Music', /(?:^|\.)(?:music\.youtube\.com)$/],
    ['youtube', 'YouTube', /(?:^|\.)(?:youtube\.com|youtu\.be)$/],
    ['x', 'X', /(?:^|\.)(?:twitter\.com|x\.com)$/],
    ['instagram', 'Instagram', /(?:^|\.)(?:instagram\.com)$/],
    ['facebook', 'Facebook', /(?:^|\.)(?:facebook\.com|fb\.com|fb\.me)$/],
    ['tiktok', 'TikTok', /(?:^|\.)(?:tiktok\.com)$/],
    ['threads', 'Threads', /(?:^|\.)(?:threads\.net|threads\.com)$/],
    ['bluesky', 'Bluesky', /(?:^|\.)(?:bsky\.app)$/],
    ['spotify', 'Spotify', /(?:^|\.)(?:spotify\.com|spotify\.link)$/],
    ['applemusic', 'Apple Music', /(?:^|\.)(?:music\.apple\.com|itunes\.apple\.com|apple\.co)$/],
    ['deezer', 'Deezer', /(?:^|\.)(?:deezer\.com|deezer\.page\.link)$/],
    ['soundcloud', 'SoundCloud', /(?:^|\.)(?:soundcloud\.com)$/],
    ['bandcamp', 'Bandcamp', /(?:^|\.)(?:bandcamp\.com)$/],
    ['audiomack', 'Audiomack', /(?:^|\.)(?:audiomack\.com)$/],
    ['mixcloud', 'Mixcloud', /(?:^|\.)(?:mixcloud\.com)$/],
    ['beatport', 'Beatport', /(?:^|\.)(?:beatport\.com)$/],
    ['napster', 'Napster', /(?:^|\.)(?:napster\.com)$/],
    ['pandora', 'Pandora', /(?:^|\.)(?:pandora\.com)$/],
    ['iheart', 'iHeartRadio', /(?:^|\.)(?:iheart\.com)$/],
    ['shazam', 'Shazam', /(?:^|\.)(?:shazam\.com)$/],
    ['netease', 'NetEase Cloud Music', /(?:^|\.)(?:music\.163\.com)$/],
    ['twitch', 'Twitch', /(?:^|\.)(?:twitch\.tv)$/],
    ['discord', 'Discord', /(?:^|\.)(?:discord\.gg|discord\.com)$/],
    ['reddit', 'Reddit', /(?:^|\.)(?:reddit\.com)$/],
    ['tumblr', 'Tumblr', /(?:^|\.)(?:tumblr\.com)$/],
    ['snapchat', 'Snapchat', /(?:^|\.)(?:snapchat\.com)$/],
    ['pinterest', 'Pinterest', /(?:^|\.)(?:pinterest\.[a-z.]+)$/],
    ['telegram', 'Telegram', /(?:^|\.)(?:t\.me|telegram\.me)$/],
    ['whatsapp', 'WhatsApp', /(?:^|\.)(?:whatsapp\.com|wa\.me)$/],
    ['vk', 'VK', /(?:^|\.)(?:vk\.com|vk\.ru)$/],
    ['weibo', 'Weibo', /(?:^|\.)(?:weibo\.com|weibo\.cn)$/],
    ['bilibili', 'bilibili', /(?:^|\.)(?:bilibili\.com)$/],
    ['line', 'LINE', /(?:^|\.)(?:line\.me)$/],
    ['naver', 'Naver', /(?:^|\.)(?:naver\.com)$/],
    ['vimeo', 'Vimeo', /(?:^|\.)(?:vimeo\.com)$/],
    ['dailymotion', 'Dailymotion', /(?:^|\.)(?:dailymotion\.com)$/],
    ['flickr', 'Flickr', /(?:^|\.)(?:flickr\.com)$/],
    ['myspace', 'Myspace', /(?:^|\.)(?:myspace\.com)$/],
    ['patreon', 'Patreon', /(?:^|\.)(?:patreon\.com)$/],
    ['kofi', 'Ko-fi', /(?:^|\.)(?:ko-fi\.com)$/],
    ['linktree', 'Linktree', /(?:^|\.)(?:linktr\.ee)$/],
    ['linkfire', 'Linkfire', /(?:^|\.)(?:lnk\.to)$/],
    ['substack', 'Substack', /(?:^|\.)(?:substack\.com)$/],
    ['medium', 'Medium', /(?:^|\.)(?:medium\.com)$/],
    ['amazonmusic', 'Amazon Music', /(?:^|\.)(?:music\.amazon\.[a-z.]+)$/],
    ['qobuz', 'Qobuz', /(?:^|\.)(?:qobuz\.com)$/],
    ['boomplay', 'Boomplay', /(?:^|\.)(?:boomplay\.com|boomplaymusic\.com)$/],
    ['audius', 'Audius', /(?:^|\.)(?:audius\.co)$/],
    ['anghami', 'Anghami', /(?:^|\.)(?:anghami\.com)$/],
    ['jiosaavn', 'JioSaavn', /(?:^|\.)(?:jiosaavn\.com|saavn\.com)$/],
    ['yandexmusic', 'Yandex Music', /(?:^|\.)(?:music\.yandex\.[a-z.]+)$/],
    ['kkbox', 'KKBOX', /(?:^|\.)(?:kkbox\.com)$/],
    ['melon', 'Melon', /(?:^|\.)(?:melon\.com)$/],
    ['github', 'GitHub', /(?:^|\.)(?:github\.com)$/],
    ['bandsintown', 'Bandsintown', /(?:^|\.)(?:bandsintown\.com)$/],
    ['songkick', 'Songkick', /(?:^|\.)(?:songkick\.com)$/],
    ['genius', 'Genius', /(?:^|\.)(?:genius\.com)$/],
    ['lastfm', 'Last.fm', /(?:^|\.)(?:last\.fm|lastfm\.[a-z.]+)$/],
    ['discogs', 'Discogs', /(?:^|\.)(?:discogs\.com)$/],
    ['musicbrainz', 'MusicBrainz', /(?:^|\.)(?:musicbrainz\.org)$/],
    ['wikipedia', 'Wikipedia', /(?:^|\.)(?:wikipedia\.org)$/],
    ['wikidata', 'Wikidata', /(?:^|\.)(?:wikidata\.org)$/],
    ['imdb', 'IMDb', /(?:^|\.)(?:imdb\.com)$/],
];

const HIDDEN_HOSTS = /(?:^|\.)(?:tidal\.com|plus\.google\.com)$/;

const PRIMARY = new Set([
    'spotify',
    'applemusic',
    'youtube',
    'ytmusic',
    'instagram',
    'x',
    'tiktok',
    'facebook',
    'soundcloud',
    'bandcamp',
]);

const MAX_PRIMARY = 7;

const parse = (raw: string): URL | null => {
    try {
        return new URL(raw);
    } catch {
        return null;
    }
};

const normalize = (url: URL) =>
    `${url.hostname.replace(/^(www|m|mobile)\./, '')}${url.pathname.replace(/\/+$/, '')}`.toLowerCase();

const describe = (url: URL) => {
    const host = url.hostname.replace(/^www\./, '');
    const path = decodeURIComponent(url.pathname.replace(/\/+$/, ''));
    return path && path !== '/' ? `${host}${path}` : host;
};

export const groupSocialLinks = (urls: readonly string[]): SocialGroup[] => {
    const groups = new Map<string, SocialGroup>();
    const seen = new Set<string>();
    for (const raw of urls) {
        const url = parse(raw);
        if (!url || !/^https?:$/.test(url.protocol) || HIDDEN_HOSTS.test(url.hostname)) continue;
        const id = normalize(url);
        if (seen.has(id)) continue;
        seen.add(id);
        const index = SERVICES.findIndex(([, , pattern]) => pattern.test(url.hostname));
        const [key, label] = SERVICES[index] ?? ['web', 'Website'];
        const group = groups.get(key) ?? { key, label, order: index < 0 ? Infinity : index, links: [] };
        groups.set(key, group);
        group.links.push({ url: url.href, text: describe(url) });
    }
    return [...groups.values()].sort((a, b) => a.order - b.order);
};

export const splitSocialGroups = (groups: readonly SocialGroup[]) => {
    const primary = groups.filter((group) => PRIMARY.has(group.key)).slice(0, MAX_PRIMARY);
    const rest = groups.filter((group) => !primary.includes(group));
    return rest.length === 1 ? { primary: [...primary, ...rest], rest: [] } : { primary, rest };
};
