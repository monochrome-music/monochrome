/**
 * Titles, descriptions, and answers that search engines, link previews, and AI assistants read.
 * The app, the build (vite-plugin-site-meta.js), and the crawler pages in functions/ all use this one copy.
 */

export const SITE_NAME = 'Monochrome';
export const SITE_ORIGIN = 'https://monochrome.st';
export const SITE_IMAGE = `${SITE_ORIGIN}/assets/banner.jpg`;
export const SITE_ICON = `${SITE_ORIGIN}/assets/appicon.png`;
export const SOURCE_URL = 'https://github.com/monochrome-music/monochrome';

export const SITE_DESCRIPTION =
    'Monochrome is a free, open-source music player for the web. Stream lossless and Hi-Res FLAC, change pitch and speed, follow synced lyrics, and listen together, with no ads.';

/** Fixed pages. Pages with `index: false` hold personal or temporary content and stay out of search results. */
export const PAGES = {
    '/': {
        title: 'Free Lossless Music Player for the Web',
        description: SITE_DESCRIPTION,
    },
    '/search': {
        title: 'Search Music and Browse Genres',
        description:
            'Search songs, albums, artists, playlists, videos, and podcasts, or browse new and trending music by genre.',
    },
    '/podcasts': {
        title: 'Podcasts',
        description: 'Browse trending podcasts and play full episodes in the browser with speed control.',
    },
    '/unreleased': {
        title: 'Unreleased Music',
        description: 'Browse unreleased songs, demos, and eras by artist, using trackers provided by ArtistGrid.',
    },
    '/parties': {
        title: 'Listening Parties',
        description: 'Host a room and listen to the same music in real time with friends, with chat and song requests.',
    },
    '/about': {
        title: 'About, Features, and FAQ',
        description:
            'What Monochrome is, what it can do, and answers about audio quality, pitch and speed control, accounts, and privacy.',
    },
    '/download': {
        title: 'Get the App',
        description: 'Install Monochrome on Android, iOS, Windows, macOS, and Linux, or add it to your home screen.',
    },
    '/donate': {
        title: 'Donate',
        description: 'Monochrome is free with no ads. Donations cover its servers and domains.',
    },
    '/library': { title: 'Library', description: 'Your saved songs, albums, artists, and playlists.', index: false },
    '/recent': { title: 'Recently Played', description: 'The songs you played last.', index: false },
    '/stats': { title: 'Listening Stats', description: 'Your most played songs and artists.', index: false },
    '/settings': { title: 'Settings', description: 'Appearance, audio, download, and account settings.', index: false },
    '/account': { title: 'Account', description: 'Sign in to sync your library across devices.', index: false },
    '/me': { title: 'More', description: 'Your account, pages, and settings.', index: false },
    '/reset-password': { title: 'Reset Password', description: 'Choose a new password.', index: false },
};

export const FEATURES = [
    ['Lossless and Hi-Res Audio', 'Streams FLAC where the source has it, with a quality menu for slower connections.'],
    [
        'Studio Controls',
        'Changes pitch and speed separately, keeps voices natural, reduces vocals, adds reverb, and loops any section.',
    ],
    ['Synced Lyrics', 'Follows the song line by line or word by word, with translation and romanization.'],
    ['Equalizer', 'Offers a parametric equalizer, headphone correction with AutoEQ, and a graphic equalizer.'],
    ['Listening Parties', 'Plays the same song for everyone in a room, with chat and requests.'],
    [
        'Local Files',
        'Turns music folders on your device into a library of albums, artists, and songs. Files are never uploaded.',
    ],
    [
        'Looks and Themes',
        'Switches between black and white and full color, square and rounded corners, and Liquid Glass, with ready-made color schemes and a custom theme from two colors.',
    ],
    ['Downloads', 'Saves songs, albums, and playlists with cover art, tags, and lyrics.'],
    ['Scrobbling', 'Sends plays to Last.fm, Libre.fm, ListenBrainz, or Maloja.'],
];

export const FAQ = [
    {
        question: 'What Is Monochrome?',
        answer: 'Monochrome is a free, open-source music player that runs in the browser. It streams lossless audio, plays local files, and has no ads.',
    },
    {
        question: 'Is Monochrome Free?',
        answer: 'Yes. Every feature is free and there are no ads. Donations pay for the servers.',
    },
    {
        question: 'Do I Need an Account?',
        answer: 'No. You can search, play, and save music without signing in. An account only syncs your library across devices.',
    },
    {
        question: 'How Do I Change the Pitch of a Song Without Changing Its Speed?',
        answer: 'Open Studio in the player and move Pitch. It shifts the song by up to 12 semitones in either direction while the tempo stays the same. Turn on Natural Voice to keep vocals from sounding like a chipmunk or a giant.',
    },
    {
        question: 'How Do I Hear a Female Vocal in a Lower Register?',
        answer: 'Open Studio and choose the Lower Voice preset, which lowers the song by four semitones and moves the voice with it. Adjust Pitch from there until it sounds right.',
    },
    {
        question: 'Can I Slow Down a Song or Loop a Section to Practice?',
        answer: 'Yes. Studio sets the speed from 0.25× to 4×, and Loop Section repeats the part between two points you mark.',
    },
    {
        question: 'What Audio Quality Does Monochrome Stream?',
        answer: 'Up to 24-bit Hi-Res FLAC where the source offers it, and CD-quality FLAC or AAC otherwise. The player shows the format of the current song.',
    },
    {
        question: 'Which Devices Does Monochrome Work On?',
        answer: 'Any device with a current browser. You can also install it as an app on Android, iOS, Windows, macOS, and Linux.',
    },
];

/** Builds the full page title. The site name goes last, so the specific part survives truncation. */
export const formatPageTitle = (title) => (title ? `${title} | ${SITE_NAME}` : SITE_NAME);

/** Schema.org description of the site, used on every fixed page. */
export function getSiteSchema() {
    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Organization',
                '@id': `${SITE_ORIGIN}/#organization`,
                name: SITE_NAME,
                url: `${SITE_ORIGIN}/`,
                logo: SITE_ICON,
                sameAs: [SOURCE_URL],
            },
            {
                '@type': 'WebSite',
                '@id': `${SITE_ORIGIN}/#website`,
                name: SITE_NAME,
                url: `${SITE_ORIGIN}/`,
                description: SITE_DESCRIPTION,
                inLanguage: 'en',
                publisher: { '@id': `${SITE_ORIGIN}/#organization` },
                potentialAction: {
                    '@type': 'SearchAction',
                    target: {
                        '@type': 'EntryPoint',
                        urlTemplate: `${SITE_ORIGIN}/search/{search_term_string}`,
                    },
                    'query-input': 'required name=search_term_string',
                },
            },
            {
                '@type': 'WebApplication',
                '@id': `${SITE_ORIGIN}/#app`,
                name: SITE_NAME,
                url: `${SITE_ORIGIN}/`,
                description: SITE_DESCRIPTION,
                image: SITE_IMAGE,
                applicationCategory: 'MultimediaApplication',
                operatingSystem: 'Any',
                browserRequirements: 'Requires JavaScript and a current browser.',
                license: 'https://www.apache.org/licenses/LICENSE-2.0',
                isAccessibleForFree: true,
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
                featureList: FEATURES.map(([name]) => name),
                publisher: { '@id': `${SITE_ORIGIN}/#organization` },
            },
        ],
    };
}

/** Schema.org version of the questions shown on the About page. */
export function getFaqSchema() {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQ.map(({ question, answer }) => ({
            '@type': 'Question',
            name: question,
            acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
    };
}
