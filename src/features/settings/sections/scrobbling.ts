import { LastfmConnect, LibrefmConnect, SonosphereConnect } from '../panels/ConnectService';
import { isDesktop } from '@/engine/desktop';
import { DiscordRow } from '../panels/DiscordRow';
import { LastfmCredentials } from '../panels/LastfmCredentials';
import { LastfmPasswordLogin } from '../panels/LastfmPasswordLogin';
import { wholePercent } from '../format';
import { literal } from '../label';
import type { SettingsTab } from '../types';

const connectKeywords = 'settings.scrobbling.connect.keywords';

export const scrobblingTab: SettingsTab = {
    id: 'scrobbling',
    label: 'settings.tabs.scrobbling',
    groups: [
        {
            title: 'settings.scrobbling.groups.scrobbling',
            items: [
                {
                    kind: 'slider',
                    setting: 'lastfmScrobblePercentage',
                    label: 'settings.scrobbling.lastfmScrobblePercentage.label',
                    description: 'settings.scrobbling.lastfmScrobblePercentage.description',
                    min: 1,
                    max: 100,
                    step: 1,
                    format: wholePercent,
                },
            ],
        },
        ...(isDesktop()
            ? [
                  {
                      title: literal('Discord'),
                      items: [
                          {
                              kind: 'custom' as const,
                              label: 'engine.desktop.tray.enableDiscord' as const,
                              Component: DiscordRow,
                          },
                      ],
                  },
              ]
            : []),
        {
            title: literal('Sonosphere'),
            items: [
                {
                    kind: 'custom',
                    label: literal('Sonosphere'),
                    keywords: connectKeywords,
                    Component: SonosphereConnect,
                },
            ],
        },
        {
            title: literal('Last.fm'),
            items: [
                { kind: 'custom', label: literal('Last.fm'), keywords: connectKeywords, Component: LastfmConnect },
                { kind: 'custom', label: 'settings.scrobbling.lastfmPassword.label', Component: LastfmPasswordLogin },
                {
                    kind: 'custom',
                    label: 'settings.scrobbling.lastfmCredentials.label',
                    description: 'settings.scrobbling.lastfmCredentials.description',
                    Component: LastfmCredentials,
                },
            ],
        },
        {
            title: literal('Libre.fm'),
            items: [
                { kind: 'custom', label: literal('Libre.fm'), keywords: connectKeywords, Component: LibrefmConnect },
            ],
        },
        {
            title: literal('ListenBrainz'),
            items: [
                {
                    kind: 'toggle',
                    setting: 'listenbrainz',
                    label: literal('ListenBrainz'),
                    description: 'settings.scrobbling.listenbrainz.description',
                },
                {
                    kind: 'text',
                    setting: 'listenbrainzToken',
                    label: 'settings.scrobbling.listenbrainzToken.label',
                    description: 'settings.scrobbling.listenbrainzToken.description',
                    placeholder: 'settings.scrobbling.listenbrainzToken.placeholder',
                    secret: true,
                    showWhen: [{ setting: 'listenbrainz', equals: true }],
                },
                {
                    kind: 'text',
                    setting: 'listenbrainzCustomUrl',
                    label: 'settings.scrobbling.listenbrainzCustomUrl.label',
                    description: 'settings.scrobbling.listenbrainzCustomUrl.description',
                    placeholder: literal('https://api.listenbrainz.org'),
                    showWhen: [{ setting: 'listenbrainz', equals: true }],
                },
                {
                    kind: 'toggle',
                    setting: 'listenbrainzLoveOnLike',
                    label: 'settings.scrobbling.listenbrainzLoveOnLike.label',
                    description: 'settings.scrobbling.listenbrainzLoveOnLike.description',
                    showWhen: [{ setting: 'listenbrainz', equals: true }],
                },
            ],
        },
        {
            title: literal('Maloja'),
            items: [
                {
                    kind: 'toggle',
                    setting: 'maloja',
                    label: literal('Maloja'),
                    description: 'settings.scrobbling.maloja.description',
                },
                {
                    kind: 'text',
                    setting: 'malojaToken',
                    label: 'settings.scrobbling.malojaToken.label',
                    placeholder: 'settings.scrobbling.malojaToken.placeholder',
                    secret: true,
                    showWhen: [{ setting: 'maloja', equals: true }],
                },
                {
                    kind: 'text',
                    setting: 'malojaCustomUrl',
                    label: 'settings.scrobbling.malojaCustomUrl.label',
                    placeholder: literal('https://maloja.example.com'),
                    showWhen: [{ setting: 'maloja', equals: true }],
                },
            ],
        },
    ],
};
