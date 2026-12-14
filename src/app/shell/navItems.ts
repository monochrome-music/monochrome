import { siDiscord, siGithub } from 'simple-icons';
import {
    Download,
    HandHeart,
    History,
    House,
    Info,
    LayoutGrid,
    Library,
    Settings,
    Users,
    type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '@/i18n/keys';
import type { SidebarItemId } from './sidebarLayout';

export interface NavItem {
    label: MessageKey | { brand: string };
    href: string;
    icon: LucideIcon | { path: string; title: string };
    external?: boolean;
    id?: SidebarItemId;
}

export const PRIMARY_NAV: NavItem[] = [
    { label: 'shell.nav.home', href: '/', icon: House, id: 'sidebar-nav-home' },
    { label: 'shell.nav.library', href: '/library', icon: Library, id: 'sidebar-nav-library' },
    { label: 'shell.nav.recent', href: '/recent', icon: History, id: 'sidebar-nav-recent' },
    { label: 'shell.nav.unreleased', href: '/unreleased', icon: LayoutGrid, id: 'sidebar-nav-unreleased' },
    { label: 'shell.nav.donate', href: '/donate', icon: HandHeart, id: 'sidebar-nav-donate' },
    { label: 'shell.nav.settings', href: '/settings', icon: Settings, id: 'sidebar-nav-settings' },
];

export const SECONDARY_NAV: NavItem[] = [
    { label: 'shell.nav.about', href: '/about', icon: Info, id: 'sidebar-nav-about-bottom' },
    { label: 'shell.nav.getApp', href: '/download', icon: Download },
    {
        label: { brand: 'Discord' },
        href: 'https://discord.gg/bSC5EJYVgp',
        icon: siDiscord,
        external: true,
        id: 'sidebar-nav-discordbtn',
    },
    { label: 'shell.nav.parties', href: '/parties', icon: Users, id: 'sidebar-nav-party' },
    {
        label: { brand: 'GitHub' },
        href: 'https://github.com/monochrome-music/monochrome',
        icon: siGithub,
        external: true,
        id: 'sidebar-nav-githubbtn',
    },
];
