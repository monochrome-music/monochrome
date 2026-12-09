import SI_YOUTUBEMUSIC from '!simpleicons/youtubemusic.svg?svg&fill=currentColor&icon';
import SI_YOUTUBE from '!simpleicons/youtube.svg?svg&fill=currentColor&icon';
import SI_X from '!simpleicons/x.svg?svg&fill=currentColor&icon';
import SI_INSTAGRAM from '!simpleicons/instagram.svg?svg&fill=currentColor&icon';
import SI_FACEBOOK from '!simpleicons/facebook.svg?svg&fill=currentColor&icon';
import SI_TIKTOK from '!simpleicons/tiktok.svg?svg&fill=currentColor&icon';
import SI_THREADS from '!simpleicons/threads.svg?svg&fill=currentColor&icon';
import SI_BLUESKY from '!simpleicons/bluesky.svg?svg&fill=currentColor&icon';
import SI_SPOTIFY from '!simpleicons/spotify.svg?svg&fill=currentColor&icon';
import SI_APPLEMUSIC from '!simpleicons/applemusic.svg?svg&fill=currentColor&icon';
import SI_DEEZER from '!simpleicons/deezer.svg?svg&fill=currentColor&icon';
import SI_SOUNDCLOUD from '!simpleicons/soundcloud.svg?svg&fill=currentColor&icon';
import SI_BANDCAMP from '!simpleicons/bandcamp.svg?svg&fill=currentColor&icon';
import SI_AUDIOMACK from '!simpleicons/audiomack.svg?svg&fill=currentColor&icon';
import SI_MIXCLOUD from '!simpleicons/mixcloud.svg?svg&fill=currentColor&icon';
import SI_BEATPORT from '!simpleicons/beatport.svg?svg&fill=currentColor&icon';
import SI_NAPSTER from '!simpleicons/napster.svg?svg&fill=currentColor&icon';
import SI_PANDORA from '!simpleicons/pandora.svg?svg&fill=currentColor&icon';
import SI_IHEARTRADIO from '!simpleicons/iheartradio.svg?svg&fill=currentColor&icon';
import SI_SHAZAM from '!simpleicons/shazam.svg?svg&fill=currentColor&icon';
import SI_NETEASECLOUDMUSIC from '!simpleicons/neteasecloudmusic.svg?svg&fill=currentColor&icon';
import SI_TWITCH from '!simpleicons/twitch.svg?svg&fill=currentColor&icon';
import SI_DISCORD from '!simpleicons/discord.svg?svg&fill=currentColor&icon';
import SI_REDDIT from '!simpleicons/reddit.svg?svg&fill=currentColor&icon';
import SI_TUMBLR from '!simpleicons/tumblr.svg?svg&fill=currentColor&icon';
import SI_SNAPCHAT from '!simpleicons/snapchat.svg?svg&fill=currentColor&icon';
import SI_PINTEREST from '!simpleicons/pinterest.svg?svg&fill=currentColor&icon';
import SI_TELEGRAM from '!simpleicons/telegram.svg?svg&fill=currentColor&icon';
import SI_WHATSAPP from '!simpleicons/whatsapp.svg?svg&fill=currentColor&icon';
import SI_VK from '!simpleicons/vk.svg?svg&fill=currentColor&icon';
import SI_SINAWEIBO from '!simpleicons/sinaweibo.svg?svg&fill=currentColor&icon';
import SI_BILIBILI from '!simpleicons/bilibili.svg?svg&fill=currentColor&icon';
import SI_LINE from '!simpleicons/line.svg?svg&fill=currentColor&icon';
import SI_NAVER from '!simpleicons/naver.svg?svg&fill=currentColor&icon';
import SI_VIMEO from '!simpleicons/vimeo.svg?svg&fill=currentColor&icon';
import SI_DAILYMOTION from '!simpleicons/dailymotion.svg?svg&fill=currentColor&icon';
import SI_FLICKR from '!simpleicons/flickr.svg?svg&fill=currentColor&icon';
import SI_MYSPACE from '!simpleicons/myspace.svg?svg&fill=currentColor&icon';
import SI_PATREON from '!simpleicons/patreon.svg?svg&fill=currentColor&icon';
import SI_KOFI from '!simpleicons/kofi.svg?svg&fill=currentColor&icon';
import SI_LINKTREE from '!simpleicons/linktree.svg?svg&fill=currentColor&icon';
import SI_LINKFIRE from '!simpleicons/linkfire.svg?svg&fill=currentColor&icon';
import SI_SUBSTACK from '!simpleicons/substack.svg?svg&fill=currentColor&icon';
import SI_MEDIUM from '!simpleicons/medium.svg?svg&fill=currentColor&icon';
import SI_GITHUB from '!simpleicons/github.svg?svg&fill=currentColor&icon';
import SI_BANDSINTOWN from '!simpleicons/bandsintown.svg?svg&fill=currentColor&icon';
import SI_SONGKICK from '!simpleicons/songkick.svg?svg&fill=currentColor&icon';
import SI_GENIUS from '!simpleicons/genius.svg?svg&fill=currentColor&icon';
import SI_LASTDOTFM from '!simpleicons/lastdotfm.svg?svg&fill=currentColor&icon';
import SI_DISCOGS from '!simpleicons/discogs.svg?svg&fill=currentColor&icon';
import SI_MUSICBRAINZ from '!simpleicons/musicbrainz.svg?svg&fill=currentColor&icon';
import SI_WIKIPEDIA from '!simpleicons/wikipedia.svg?svg&fill=currentColor&icon';
import SI_WIKIDATA from '!simpleicons/wikidata.svg?svg&fill=currentColor&icon';
import SI_IMDB from '!simpleicons/imdb.svg?svg&fill=currentColor&icon';
import { SVG_GLOBE } from './icons.ts';
import { escapeHtml } from './utils.js';

function letterIcon(ch) {
    return (size = 20) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><text x="12" y="16.5" text-anchor="middle" font-size="13" font-weight="700" font-family="system-ui, sans-serif" fill="var(--secondary, #222)">${ch}</text></svg>`;
}

const SERVICES = [
    ['ytmusic', 'YouTube Music', SI_YOUTUBEMUSIC, /(?:^|\.)(?:music\.youtube\.com)$/],
    ['youtube', 'YouTube', SI_YOUTUBE, /(?:^|\.)(?:youtube\.com|youtu\.be)$/],
    ['x', 'X', SI_X, /(?:^|\.)(?:twitter\.com|x\.com)$/],
    ['instagram', 'Instagram', SI_INSTAGRAM, /(?:^|\.)(?:instagram\.com)$/],
    ['facebook', 'Facebook', SI_FACEBOOK, /(?:^|\.)(?:facebook\.com|fb\.com|fb\.me)$/],
    ['tiktok', 'TikTok', SI_TIKTOK, /(?:^|\.)(?:tiktok\.com)$/],
    ['threads', 'Threads', SI_THREADS, /(?:^|\.)(?:threads\.net|threads\.com)$/],
    ['bluesky', 'Bluesky', SI_BLUESKY, /(?:^|\.)(?:bsky\.app)$/],
    ['spotify', 'Spotify', SI_SPOTIFY, /(?:^|\.)(?:spotify\.com|spotify\.link)$/],
    ['applemusic', 'Apple Music', SI_APPLEMUSIC, /(?:^|\.)(?:music\.apple\.com|itunes\.apple\.com|apple\.co)$/],
    ['deezer', 'Deezer', SI_DEEZER, /(?:^|\.)(?:deezer\.com|deezer\.page\.link)$/],
    ['soundcloud', 'SoundCloud', SI_SOUNDCLOUD, /(?:^|\.)(?:soundcloud\.com)$/],
    ['bandcamp', 'Bandcamp', SI_BANDCAMP, /(?:^|\.)(?:bandcamp\.com)$/],
    ['audiomack', 'Audiomack', SI_AUDIOMACK, /(?:^|\.)(?:audiomack\.com)$/],
    ['mixcloud', 'Mixcloud', SI_MIXCLOUD, /(?:^|\.)(?:mixcloud\.com)$/],
    ['beatport', 'Beatport', SI_BEATPORT, /(?:^|\.)(?:beatport\.com)$/],
    ['napster', 'Napster', SI_NAPSTER, /(?:^|\.)(?:napster\.com)$/],
    ['pandora', 'Pandora', SI_PANDORA, /(?:^|\.)(?:pandora\.com)$/],
    ['iheart', 'iHeartRadio', SI_IHEARTRADIO, /(?:^|\.)(?:iheart\.com)$/],
    ['shazam', 'Shazam', SI_SHAZAM, /(?:^|\.)(?:shazam\.com)$/],
    ['netease', 'NetEase Cloud Music', SI_NETEASECLOUDMUSIC, /(?:^|\.)(?:music\.163\.com)$/],
    ['twitch', 'Twitch', SI_TWITCH, /(?:^|\.)(?:twitch\.tv)$/],
    ['discord', 'Discord', SI_DISCORD, /(?:^|\.)(?:discord\.gg|discord\.com)$/],
    ['reddit', 'Reddit', SI_REDDIT, /(?:^|\.)(?:reddit\.com)$/],
    ['tumblr', 'Tumblr', SI_TUMBLR, /(?:^|\.)(?:tumblr\.com)$/],
    ['snapchat', 'Snapchat', SI_SNAPCHAT, /(?:^|\.)(?:snapchat\.com)$/],
    ['pinterest', 'Pinterest', SI_PINTEREST, /(?:^|\.)(?:pinterest\.[a-z.]+)$/],
    ['telegram', 'Telegram', SI_TELEGRAM, /(?:^|\.)(?:t\.me|telegram\.me)$/],
    ['whatsapp', 'WhatsApp', SI_WHATSAPP, /(?:^|\.)(?:whatsapp\.com|wa\.me)$/],
    ['vk', 'VK', SI_VK, /(?:^|\.)(?:vk\.com|vk\.ru)$/],
    ['weibo', 'Weibo', SI_SINAWEIBO, /(?:^|\.)(?:weibo\.com|weibo\.cn)$/],
    ['bilibili', 'bilibili', SI_BILIBILI, /(?:^|\.)(?:bilibili\.com)$/],
    ['line', 'LINE', SI_LINE, /(?:^|\.)(?:line\.me)$/],
    ['naver', 'Naver', SI_NAVER, /(?:^|\.)(?:naver\.com)$/],
    ['vimeo', 'Vimeo', SI_VIMEO, /(?:^|\.)(?:vimeo\.com)$/],
    ['dailymotion', 'Dailymotion', SI_DAILYMOTION, /(?:^|\.)(?:dailymotion\.com)$/],
    ['flickr', 'Flickr', SI_FLICKR, /(?:^|\.)(?:flickr\.com)$/],
    ['myspace', 'Myspace', SI_MYSPACE, /(?:^|\.)(?:myspace\.com)$/],
    ['patreon', 'Patreon', SI_PATREON, /(?:^|\.)(?:patreon\.com)$/],
    ['kofi', 'Ko-fi', SI_KOFI, /(?:^|\.)(?:ko-fi\.com)$/],
    ['linktree', 'Linktree', SI_LINKTREE, /(?:^|\.)(?:linktr\.ee)$/],
    ['linkfire', 'Linkfire', SI_LINKFIRE, /(?:^|\.)(?:lnk\.to)$/],
    ['substack', 'Substack', SI_SUBSTACK, /(?:^|\.)(?:substack\.com)$/],
    ['medium', 'Medium', SI_MEDIUM, /(?:^|\.)(?:medium\.com)$/],
    ['amazonmusic', 'Amazon Music', letterIcon('a'), /(?:^|\.)(?:music\.amazon\.[a-z.]+)$/],
    ['qobuz', 'Qobuz', letterIcon('Q'), /(?:^|\.)(?:qobuz\.com)$/],
    ['boomplay', 'Boomplay', letterIcon('B'), /(?:^|\.)(?:boomplay\.com|boomplaymusic\.com)$/],
    ['audius', 'Audius', letterIcon('A'), /(?:^|\.)(?:audius\.co)$/],
    ['anghami', 'Anghami', letterIcon('A'), /(?:^|\.)(?:anghami\.com)$/],
    ['jiosaavn', 'JioSaavn', letterIcon('J'), /(?:^|\.)(?:jiosaavn\.com|saavn\.com)$/],
    ['yandexmusic', 'Yandex Music', letterIcon('Y'), /(?:^|\.)(?:music\.yandex\.[a-z.]+)$/],
    ['kkbox', 'KKBOX', letterIcon('K'), /(?:^|\.)(?:kkbox\.com)$/],
    ['melon', 'Melon', letterIcon('M'), /(?:^|\.)(?:melon\.com)$/],
    ['github', 'GitHub', SI_GITHUB, /(?:^|\.)(?:github\.com)$/],
    ['bandsintown', 'Bandsintown', SI_BANDSINTOWN, /(?:^|\.)(?:bandsintown\.com)$/],
    ['songkick', 'Songkick', SI_SONGKICK, /(?:^|\.)(?:songkick\.com)$/],
    ['genius', 'Genius', SI_GENIUS, /(?:^|\.)(?:genius\.com)$/],
    ['lastfm', 'Last.fm', SI_LASTDOTFM, /(?:^|\.)(?:last\.fm|lastfm\.[a-z.]+)$/],
    ['discogs', 'Discogs', SI_DISCOGS, /(?:^|\.)(?:discogs\.com)$/],
    ['musicbrainz', 'MusicBrainz', SI_MUSICBRAINZ, /(?:^|\.)(?:musicbrainz\.org)$/],
    ['wikipedia', 'Wikipedia', SI_WIKIPEDIA, /(?:^|\.)(?:wikipedia\.org)$/],
    ['wikidata', 'Wikidata', SI_WIKIDATA, /(?:^|\.)(?:wikidata\.org)$/],
    ['imdb', 'IMDb', SI_IMDB, /(?:^|\.)(?:imdb\.com)$/],
];

const HIDDEN_HOSTS = /(?:^|\.)(?:tidal\.com|plus\.google\.com)$/;

const parse = (raw) => {
    try {
        return new URL(raw);
    } catch {
        return null;
    }
};

const normalize = (u) =>
    `${u.hostname.replace(/^(www|m|mobile)\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();

const describe = (u) => {
    const host = u.hostname.replace(/^www\./, '');
    const path = decodeURIComponent(u.pathname.replace(/\/+$/, ''));
    return path && path !== '/' ? `${host}${path}` : host;
};

export function groupSocialLinks(links) {
    const groups = new Map();
    const seen = new Set();
    for (const link of links || []) {
        const u = parse(link?.url);
        if (!u || !/^https?:$/.test(u.protocol) || HIDDEN_HOSTS.test(u.hostname)) continue;
        const id = normalize(u);
        if (seen.has(id)) continue;
        seen.add(id);
        const svc = SERVICES.find(([, , , rx]) => rx.test(u.hostname));
        const [key, label, icon] = svc || ['web', 'Website', SVG_GLOBE];
        if (!groups.has(key))
            groups.set(key, { key, label, icon, order: svc ? SERVICES.indexOf(svc) : Infinity, links: [] });
        groups.get(key).links.push({ url: u.href, text: describe(u) });
    }
    return [...groups.values()].sort((a, b) => a.order - b.order);
}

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

const linkAttrs = (url) => `href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"`;
let menuSeq = 0;

function renderPrimary(g) {
    const icon = g.icon(20);
    const label = escapeHtml(g.label);
    if (g.links.length === 1) {
        return `<a ${linkAttrs(g.links[0].url)} class="social-link" data-tooltip="${label}" aria-label="${label}">${icon}</a>`;
    }
    const id = `social-menu-${++menuSeq}`;
    const items = g.links
        .map((l) => `<a ${linkAttrs(l.url)} class="social-menu-item" role="menuitem">${escapeHtml(l.text)}</a>`)
        .join('');
    return `<button type="button" class="social-link" data-social-menu="${id}" data-tooltip="${label}" aria-label="${label} (${g.links.length} links)" aria-haspopup="menu" aria-expanded="false">${icon}<span class="social-count">${g.links.length}</span></button>
        <div class="social-menu" id="${id}" role="menu" popover="manual"><div class="social-menu-title">${label}</div>${items}</div>`;
}

function renderMoreItem(g) {
    const icon = `<span class="social-menu-icon">${g.icon(16)}</span>`;
    const label = escapeHtml(g.key === 'web' ? 'Websites' : g.label);
    if (g.links.length === 1) {
        return `<a ${linkAttrs(g.links[0].url)} class="social-menu-item has-icon" role="menuitem" data-tooltip="${escapeHtml(g.links[0].text)}">${icon}<span class="social-menu-text">${label}</span></a>`;
    }
    const subId = `social-submenu-${++menuSeq}`;
    const subs = g.links
        .map(
            (l) =>
                `<a ${linkAttrs(l.url)} class="social-menu-item social-sub-item" role="menuitem">${escapeHtml(l.text)}</a>`
        )
        .join('');
    return `<div class="social-submenu"><button type="button" class="social-menu-item has-icon social-submenu-toggle" data-disclosure-target="${subId}" aria-expanded="false" aria-controls="${subId}">${icon}<span class="social-menu-text">${label}</span><span class="social-sub-count">${g.links.length}</span></button><div id="${subId}" class="social-sub-list" hidden>${subs}</div></div>`;
}

export function renderSocialLinksHTML(links) {
    const groups = groupSocialLinks(links);
    const primary = groups.filter((g) => PRIMARY.has(g.key)).slice(0, MAX_PRIMARY);
    const rest = groups.filter((g) => !primary.includes(g));
    if (rest.length === 1) primary.push(rest.pop());
    let html = primary.map(renderPrimary).join('');
    if (rest.length) {
        const id = `social-menu-${++menuSeq}`;
        html += `<button type="button" class="social-link social-more" data-social-menu="${id}" data-tooltip="More links" aria-label="More links (${rest.length})" aria-haspopup="menu" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
            <div class="social-menu social-menu-more" id="${id}" role="menu" popover="manual">${rest.map(renderMoreItem).join('')}</div>`;
    }
    return html;
}

let openMenu = null;
let closeTimer = 0;

function place(trigger, menu) {
    const r = trigger.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const below = vh - r.bottom - gap - 8;
    const above = r.top - gap - 8;
    const up = below < 220 && above > below;
    menu.style.maxHeight = `${Math.min(420, up ? above : below)}px`;
    const w = menu.offsetWidth;
    menu.style.left = `${Math.max(8, Math.min(r.left, vw - w - 8))}px`;
    menu.style.top = up ? 'auto' : `${r.bottom + gap}px`;
    menu.style.bottom = up ? `${vh - r.top + gap}px` : 'auto';
}

function show(trigger) {
    const menu = document.getElementById(trigger.dataset.socialMenu);
    if (!menu) return;
    clearTimeout(closeTimer);
    if (openMenu && openMenu.menu !== menu) hide();
    if (!menu.matches(':popover-open')) menu.showPopover?.();
    place(trigger, menu);
    trigger.setAttribute('aria-expanded', 'true');
    openMenu = { trigger, menu };
}

function hide() {
    clearTimeout(closeTimer);
    if (!openMenu) return;
    const { trigger, menu } = openMenu;
    if (menu.matches(':popover-open')) menu.hidePopover?.();
    trigger.setAttribute('aria-expanded', 'false');
    openMenu = null;
}

const hideSoon = () => {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(hide, 180);
};

if (typeof document !== 'undefined') {
    const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
    document.addEventListener('click', (e) => {
        const trigger = e.target instanceof Element ? e.target.closest('[data-social-menu]') : null;
        if (trigger) {
            e.preventDefault();
            if (openMenu?.trigger === trigger && !finePointer()) hide();
            else show(trigger);
            return;
        }
        if (openMenu && !openMenu.menu.contains(e.target)) hide();
    });
    document.addEventListener('pointerover', (e) => {
        if (!finePointer()) return;
        const trigger = e.target instanceof Element ? e.target.closest('[data-social-menu]') : null;
        if (trigger) return show(trigger);
        if (!openMenu) return;
        if (openMenu.menu.contains(e.target) || openMenu.trigger.contains(e.target)) clearTimeout(closeTimer);
        else hideSoon();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && openMenu) {
            const { trigger } = openMenu;
            hide();
            trigger.focus();
        }
    });
    window.addEventListener('scroll', (e) => openMenu && !openMenu.menu.contains(e.target) && hide(), {
        capture: true,
        passive: true,
    });
    window.addEventListener('resize', () => openMenu && hide());
}
