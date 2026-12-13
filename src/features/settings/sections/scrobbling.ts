import { LastfmConnect, LibrefmConnect, SonosphereConnect } from '../panels/ConnectService';
import { LastfmCredentials } from '../panels/LastfmCredentials';
import { LastfmPasswordLogin } from '../panels/LastfmPasswordLogin';
import { wholePercent } from '../format';
import type { SettingsTab } from '../types';

const connectKeywords = 'connect disconnect love like scrobble account';

export const scrobblingTab: SettingsTab = {
    id: 'scrobbling',
    label: 'Scrobbling',
    groups: [
        {
            title: 'Scrobbling',
            items: [
                {
                    kind: 'slider',
                    setting: 'lastfmScrobblePercentage',
                    label: 'Scrobble Threshold',
                    description: 'How much of a track to play before it counts',
                    min: 1,
                    max: 100,
                    step: 1,
                    format: wholePercent,
                },
            ],
        },
        {
            title: 'Sonosphere',
            items: [{ kind: 'custom', label: 'Sonosphere', keywords: connectKeywords, Component: SonosphereConnect }],
        },
        {
            title: 'Last.fm',
            items: [
                { kind: 'custom', label: 'Last.fm', keywords: connectKeywords, Component: LastfmConnect },
                { kind: 'custom', label: 'Last.fm password sign in', Component: LastfmPasswordLogin },
                {
                    kind: 'custom',
                    label: 'Custom API Credentials',
                    description: 'Use your own Last.fm API key and secret',
                    Component: LastfmCredentials,
                },
            ],
        },
        {
            title: 'Libre.fm',
            items: [{ kind: 'custom', label: 'Libre.fm', keywords: connectKeywords, Component: LibrefmConnect }],
        },
        {
            title: 'ListenBrainz',
            items: [
                {
                    kind: 'toggle',
                    setting: 'listenbrainz',
                    label: 'ListenBrainz',
                    description: 'Submit listens to ListenBrainz',
                },
                {
                    kind: 'text',
                    setting: 'listenbrainzToken',
                    label: 'User Token',
                    description: 'Found in your ListenBrainz profile settings',
                    placeholder: 'Token',
                    secret: true,
                    showWhen: [{ setting: 'listenbrainz', equals: true }],
                },
                {
                    kind: 'text',
                    setting: 'listenbrainzCustomUrl',
                    label: 'Custom API URL',
                    description: 'For self-hosted instances; leave empty for listenbrainz.org',
                    placeholder: 'https://api.listenbrainz.org',
                    showWhen: [{ setting: 'listenbrainz', equals: true }],
                },
                {
                    kind: 'toggle',
                    setting: 'listenbrainzLoveOnLike',
                    label: 'Love on Like',
                    description: 'Love tracks on ListenBrainz when you like them here',
                    showWhen: [{ setting: 'listenbrainz', equals: true }],
                },
            ],
        },
        {
            title: 'Maloja',
            items: [
                {
                    kind: 'toggle',
                    setting: 'maloja',
                    label: 'Maloja',
                    description: 'Submit scrobbles to a self-hosted Maloja server',
                },
                {
                    kind: 'text',
                    setting: 'malojaToken',
                    label: 'API Key',
                    placeholder: 'API key',
                    secret: true,
                    showWhen: [{ setting: 'maloja', equals: true }],
                },
                {
                    kind: 'text',
                    setting: 'malojaCustomUrl',
                    label: 'Server URL',
                    placeholder: 'https://maloja.example.com',
                    showWhen: [{ setting: 'maloja', equals: true }],
                },
            ],
        },
    ],
};
