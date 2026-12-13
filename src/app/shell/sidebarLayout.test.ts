import { describe, expect, it } from 'vitest';
import { arrangeByOrder, type SidebarItemId } from './sidebarLayout';

const item = (name: string, id?: SidebarItemId) => ({ name, id });

describe('arrangeByOrder', () => {
    const items = [
        item('about', 'sidebar-nav-about-bottom'),
        item('download'),
        item('discord', 'sidebar-nav-discordbtn'),
        item('party', 'sidebar-nav-party'),
    ];

    it('keeps the default order', () => {
        const order = ['sidebar-nav-about-bottom', 'sidebar-nav-discordbtn', 'sidebar-nav-party'];
        expect(arrangeByOrder(items, order).map((entry) => entry.name)).toEqual([
            'about',
            'download',
            'discord',
            'party',
        ]);
    });

    it('reorders configurable items and leaves fixed ones in place', () => {
        const order = ['sidebar-nav-party', 'sidebar-nav-about-bottom', 'sidebar-nav-discordbtn'];
        expect(arrangeByOrder(items, order).map((entry) => entry.name)).toEqual([
            'party',
            'download',
            'about',
            'discord',
        ]);
    });
});
