import { DiscordPreview } from '../panels/DiscordPreview';
import { DiscordRow } from '../panels/DiscordRow';
import { literal } from '../label';
import type { SettingOption, SettingsTab } from '../types';

const FIELD_OPTIONS: SettingOption[] = [
    { value: 'title', label: 'settings.discord.fields.title' },
    { value: 'artist', label: 'common.nouns.artist' },
    { value: 'album', label: 'common.nouns.album' },
    { value: 'quality', label: 'settings.discord.fields.quality' },
    { value: 'format', label: 'settings.discord.fields.format' },
    { value: 'bitDepth', label: 'settings.discord.fields.bitDepth' },
    { value: 'sampleRate', label: 'settings.discord.fields.sampleRate' },
    { value: 'off', label: 'settings.discord.off' },
];

const NAME_OPTIONS: SettingOption[] = [
    { value: 'app', label: 'settings.discord.fields.app' },
    { value: 'title', label: 'settings.discord.fields.title' },
    { value: 'artist', label: 'common.nouns.artist' },
];

const BUTTON_OPTIONS: SettingOption[] = [
    { value: 'listen', label: 'settings.discord.buttons.listen' },
    { value: 'album', label: 'settings.discord.buttons.album' },
    { value: 'artist', label: 'settings.discord.buttons.artist' },
    { value: 'off', label: 'settings.discord.off' },
];

export const discordTab: SettingsTab = {
    id: 'discord',
    label: 'settings.tabs.discord',
    groups: [
        {
            title: 'settings.discord.groups.preview',
            items: [
                {
                    kind: 'custom',
                    label: 'settings.discord.preview.label',
                    keywords: 'settings.discord.preview.reset',
                    Component: DiscordPreview,
                },
            ],
        },
        {
            title: 'settings.discord.groups.status',
            items: [
                { kind: 'custom', label: 'engine.desktop.tray.enableDiscord', Component: DiscordRow },
                {
                    kind: 'select',
                    setting: 'discordStatusText',
                    label: 'settings.discord.statusText.label',
                    description: 'settings.discord.statusText.description',
                    options: NAME_OPTIONS,
                },
                {
                    kind: 'select',
                    setting: 'discordAppName',
                    label: 'settings.discord.appName.label',
                    description: 'settings.discord.appName.description',
                    options: [...NAME_OPTIONS, { value: 'custom', label: 'settings.discord.fields.custom' }],
                },
                {
                    kind: 'text',
                    setting: 'discordCustomName',
                    label: 'settings.discord.customName.label',
                    placeholder: literal('Monochrome'),
                    showWhen: [{ setting: 'discordAppName', equals: 'custom' }],
                },
            ],
        },
        {
            title: 'settings.discord.groups.card',
            items: [
                {
                    kind: 'select',
                    setting: 'discordLine1',
                    label: 'settings.discord.line1.label',
                    description: 'settings.discord.line1.description',
                    options: FIELD_OPTIONS,
                },
                {
                    kind: 'select',
                    setting: 'discordLine2',
                    label: 'settings.discord.line2.label',
                    options: FIELD_OPTIONS,
                },
                {
                    kind: 'select',
                    setting: 'discordLine3',
                    label: 'settings.discord.line3.label',
                    options: FIELD_OPTIONS,
                },
                { kind: 'toggle', setting: 'discordProgress', label: 'settings.discord.progress.label' },
                {
                    kind: 'toggle',
                    setting: 'discordBadge',
                    label: 'settings.discord.badge.label',
                    description: 'settings.discord.badge.description',
                },
            ],
        },
        {
            title: 'settings.discord.groups.links',
            items: [
                {
                    kind: 'toggle',
                    setting: 'discordLinkLines',
                    label: 'settings.discord.linkLines.label',
                    description: 'settings.discord.linkLines.description',
                },
                { kind: 'toggle', setting: 'discordLinkCover', label: 'settings.discord.linkCover.label' },
                {
                    kind: 'toggle',
                    setting: 'discordLinkBadge',
                    label: 'settings.discord.linkBadge.label',
                    showWhen: [{ setting: 'discordBadge', equals: true }],
                },
            ],
        },
        {
            title: 'settings.discord.groups.buttons',
            items: [
                {
                    kind: 'select',
                    setting: 'discordButton1',
                    label: 'settings.discord.button1.label',
                    options: BUTTON_OPTIONS,
                },
                {
                    kind: 'select',
                    setting: 'discordButton2',
                    label: 'settings.discord.button2.label',
                    options: BUTTON_OPTIONS,
                },
            ],
        },
    ],
};
