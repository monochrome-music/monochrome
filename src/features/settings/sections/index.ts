import type { SettingsTab } from '../types';
import { isDesktop } from '@/engine/desktop';
import { appearanceTab } from './appearance';
import { audioTab } from './audio';
import { discordTab } from './discord';
import { downloadsTab } from './downloads';
import { interfaceTab } from './interface';
import { scrobblingTab } from './scrobbling';
import { systemTab } from './system';

export const TABS: readonly SettingsTab[] = [
    appearanceTab,
    interfaceTab,
    audioTab,
    scrobblingTab,
    ...(isDesktop() ? [discordTab] : []),
    downloadsTab,
    systemTab,
];
