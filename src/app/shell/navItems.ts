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
import type { SidebarItemId } from './sidebarLayout';

export interface NavItem {
    label: string;
    href: string;
    icon: LucideIcon | { path: string; title: string };
    external?: boolean;
    id?: SidebarItemId;
}

export const PRIMARY_NAV: NavItem[] = [
    { label: 'Home', href: '/', icon: House, id: 'sidebar-nav-home' },
    { label: 'Library', href: '/library', icon: Library, id: 'sidebar-nav-library' },
    { label: 'Recent', href: '/recent', icon: History, id: 'sidebar-nav-recent' },
    { label: 'Unreleased', href: '/unreleased', icon: LayoutGrid, id: 'sidebar-nav-unreleased' },
    { label: 'Donate', href: '/donate', icon: HandHeart, id: 'sidebar-nav-donate' },
    { label: 'Settings', href: '/settings', icon: Settings, id: 'sidebar-nav-settings' },
];

export const SECONDARY_NAV: NavItem[] = [
    { label: 'About', href: '/about', icon: Info, id: 'sidebar-nav-about-bottom' },
    { label: 'Get the App', href: '/download', icon: Download },
    {
        label: 'Discord',
        href: 'https://discord.gg/bSC5EJYVgp',
        icon: siDiscord,
        external: true,
        id: 'sidebar-nav-discordbtn',
    },
    { label: 'Parties', href: '/parties', icon: Users, id: 'sidebar-nav-party' },
    {
        label: 'GitHub',
        href: 'https://github.com/monochrome-music/monochrome',
        icon: siGithub,
        external: true,
        id: 'sidebar-nav-githubbtn',
    },
];
