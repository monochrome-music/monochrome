import { Globe } from 'lucide-react';
import {
    siApplemusic,
    siAudiomack,
    siBandcamp,
    siBandsintown,
    siBeatport,
    siBilibili,
    siBluesky,
    siDailymotion,
    siDeezer,
    siDiscogs,
    siDiscord,
    siFacebook,
    siFlickr,
    siGenius,
    siGithub,
    siIheartradio,
    siImdb,
    siInstagram,
    siKofi,
    siLastdotfm,
    siLine,
    siLinkfire,
    siLinktree,
    siMedium,
    siMixcloud,
    siMusicbrainz,
    siMyspace,
    siNapster,
    siNaver,
    siNeteasecloudmusic,
    siPandora,
    siPatreon,
    siPinterest,
    siReddit,
    siShazam,
    siSinaweibo,
    siSnapchat,
    siSongkick,
    siSoundcloud,
    siSpotify,
    siSubstack,
    siTelegram,
    siThreads,
    siTiktok,
    siTumblr,
    siTwitch,
    siVimeo,
    siVk,
    siWhatsapp,
    siWikidata,
    siWikipedia,
    siX,
    siYoutube,
    siYoutubemusic,
} from 'simple-icons';
import { BrandIcon } from '@/ui';
import styles from './Socials.module.css';

const BRANDS: Record<string, { path: string; title: string }> = {
    ytmusic: siYoutubemusic,
    youtube: siYoutube,
    x: siX,
    instagram: siInstagram,
    facebook: siFacebook,
    tiktok: siTiktok,
    threads: siThreads,
    bluesky: siBluesky,
    spotify: siSpotify,
    applemusic: siApplemusic,
    deezer: siDeezer,
    soundcloud: siSoundcloud,
    bandcamp: siBandcamp,
    audiomack: siAudiomack,
    mixcloud: siMixcloud,
    beatport: siBeatport,
    napster: siNapster,
    pandora: siPandora,
    iheart: siIheartradio,
    shazam: siShazam,
    netease: siNeteasecloudmusic,
    twitch: siTwitch,
    discord: siDiscord,
    reddit: siReddit,
    tumblr: siTumblr,
    snapchat: siSnapchat,
    pinterest: siPinterest,
    telegram: siTelegram,
    whatsapp: siWhatsapp,
    vk: siVk,
    weibo: siSinaweibo,
    bilibili: siBilibili,
    line: siLine,
    naver: siNaver,
    vimeo: siVimeo,
    dailymotion: siDailymotion,
    flickr: siFlickr,
    myspace: siMyspace,
    patreon: siPatreon,
    kofi: siKofi,
    linktree: siLinktree,
    linkfire: siLinkfire,
    substack: siSubstack,
    medium: siMedium,
    github: siGithub,
    bandsintown: siBandsintown,
    songkick: siSongkick,
    genius: siGenius,
    lastfm: siLastdotfm,
    discogs: siDiscogs,
    musicbrainz: siMusicbrainz,
    wikipedia: siWikipedia,
    wikidata: siWikidata,
    imdb: siImdb,
};

const LETTERS: Record<string, string> = {
    amazonmusic: 'a',
    qobuz: 'Q',
    boomplay: 'B',
    audius: 'A',
    anghami: 'A',
    jiosaavn: 'J',
    yandexmusic: 'Y',
    kkbox: 'K',
    melon: 'M',
};

function LetterIcon({ letter }: { letter: string }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="currentColor" />
            <text x="12" y="16.5" textAnchor="middle" className={styles.letter}>
                {letter}
            </text>
        </svg>
    );
}

export function SocialIcon({ service }: { service: string }) {
    const brand = BRANDS[service];
    if (brand) return <BrandIcon icon={brand} />;
    const letter = LETTERS[service];
    if (letter) return <LetterIcon letter={letter} />;
    return <Globe />;
}
