import type { SettingsTab } from '../types';
import { appearanceTab } from './appearance';
import { audioTab } from './audio';
import { downloadsTab } from './downloads';
import { interfaceTab } from './interface';
import { scrobblingTab } from './scrobbling';
import { systemTab } from './system';

export const TABS: readonly SettingsTab[] = [
    appearanceTab,
    interfaceTab,
    audioTab,
    scrobblingTab,
    downloadsTab,
    systemTab,
];
