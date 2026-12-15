import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { initTooltips } from '../ui/components/tooltip.ts';
import { resolveTooltipMeta } from '../ui/components/tooltipsCatalog.ts';

describe('tooltips', () => {
    let styleEl;

    beforeAll(() => {
        styleEl = document.createElement('style');
        styleEl.textContent = `
            .mono-tooltip {
                position: fixed;
                top: 0;
                left: 0;
                opacity: 0;
                visibility: hidden;
                transition: opacity 150ms ease, visibility 150ms ease;
                transform: translate3d(var(--tip-x, 0), var(--tip-y, 0), 0);
            }
            .mono-tooltip[data-open] {
                opacity: 1;
                visibility: visible;
            }
        `;
        document.head.append(styleEl);
        initTooltips();
    });

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.classList.remove('sidebar-collapsed');
    });

    afterEach(() => {
        vi.useRealTimers();
        document.body.querySelectorAll('[data-test-root]').forEach((el) => el.remove());
    });

    test('renders only name and keyboard shortcut without descriptions', () => {
        const meta = resolveTooltipMeta(
            Object.assign(document.createElement('button'), { id: 'queue-btn' }),
            (action) => (action === 'queue' ? { key: 'q' } : null)
        );

        expect(meta).toEqual({
            title: 'Queue',
            shortcutKeys: ['Q'],
            ariaKeyshortcuts: 'q',
        });
        expect('description' in meta).toBe(false);
    });

    test('positions directly at each target without transform transitions', () => {
        const root = document.createElement('div');
        root.dataset.testRoot = 'true';
        root.innerHTML = `
            <button type="button" id="queue-btn" class="btn-icon" aria-label="Queue"
                style="position: fixed; left: 24px; top: 40px; width: 32px; height: 32px;">
                <svg width="16" height="16"></svg>
            </button>
            <button type="button" id="next-btn" class="btn-icon" aria-label="Next"
                style="position: fixed; right: 24px; bottom: 24px; width: 32px; height: 32px;">
                <svg width="16" height="16"></svg>
            </button>
        `;
        document.body.append(root);

        const queueBtn = root.querySelector('#queue-btn');
        const nextBtn = root.querySelector('#next-btn');
        const tip = document.getElementById('mono-tooltip');

        expect(getComputedStyle(tip).transitionProperty).not.toContain('transform');

        queueBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        vi.advanceTimersByTime(449);
        expect(tip.hasAttribute('data-open')).toBe(false);

        vi.advanceTimersByTime(1);
        expect(tip.hasAttribute('data-open')).toBe(true);
        expect(tip.querySelector('.mono-tooltip-title')?.textContent).toBe('Queue');
        expect(tip.querySelector('.mono-tooltip-shortcut kbd')?.textContent).toBe('Q');
        expect(tip.querySelector('.mono-tooltip-description')).toBeNull();

        const firstX = Number.parseFloat(tip.style.getPropertyValue('--tip-x'));
        const firstY = Number.parseFloat(tip.style.getPropertyValue('--tip-y'));
        expect(firstX).toBeLessThan(100);
        expect(firstY).toBeLessThan(150);

        queueBtn.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
        expect(tip.hasAttribute('data-open')).toBe(false);

        nextBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        vi.advanceTimersByTime(450);

        const secondX = Number.parseFloat(tip.style.getPropertyValue('--tip-x'));
        const secondY = Number.parseFloat(tip.style.getPropertyValue('--tip-y'));
        expect(secondX).toBeGreaterThan(firstX + 100);
        expect(secondY).toBeGreaterThan(firstY + 100);
    });

    test('skips obvious labeled controls and expanded sidebar links, but shows on collapsed sidebar links', () => {
        const root = document.createElement('div');
        root.dataset.testRoot = 'true';
        root.innerHTML = `
            <button type="button" id="labeled-btn">Save Changes</button>
            <button type="button" role="tab" id="tab-btn">Tracks</button>
            <input type="search" id="search-input" aria-label="Search" />
            <nav class="sidebar-nav">
                <div class="nav-item"><a href="/" id="nav-home"><span>Home</span></a></div>
            </nav>
        `;
        document.body.append(root);

        const tip = document.getElementById('mono-tooltip');
        for (const selector of ['#labeled-btn', '#tab-btn', '#search-input', '#nav-home']) {
            const el = root.querySelector(selector);
            el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
            vi.advanceTimersByTime(500);
            expect(tip.hasAttribute('data-open')).toBe(false);
            el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
        }

        document.body.classList.add('sidebar-collapsed');
        const navHome = root.querySelector('#nav-home');
        navHome.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        vi.advanceTimersByTime(450);
        expect(tip.hasAttribute('data-open')).toBe(true);
        expect(tip.querySelector('.mono-tooltip-title')?.textContent).toBe('Home');
    });
});
