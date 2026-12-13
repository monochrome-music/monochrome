import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { IDLE_DELAY_MS, IDLE_HOLD_ATTRIBUTE, watchIdle } from './idle';

describe('watchIdle', () => {
    let root: HTMLElement;
    let control: HTMLElement;
    let stop: () => void = () => undefined;

    beforeEach(() => {
        vi.useFakeTimers();
        root = document.createElement('div');
        control = document.createElement('button');
        const holder = document.createElement('div');
        holder.setAttribute(IDLE_HOLD_ATTRIBUTE, '');
        holder.append(control);
        root.append(holder);
        document.body.append(root);
    });

    afterEach(() => {
        stop();
        root.remove();
        vi.useRealTimers();
    });

    test('goes idle after the delay and wakes on activity', () => {
        const onChange = vi.fn();
        stop = watchIdle(root, { onChange });
        vi.advanceTimersByTime(IDLE_DELAY_MS - 1);
        expect(onChange).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onChange).toHaveBeenLastCalledWith(true);
        root.dispatchEvent(new Event('mousemove'));
        expect(onChange).toHaveBeenLastCalledWith(false);
        window.dispatchEvent(new Event('keydown'));
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    test('activity restarts the countdown', () => {
        const onChange = vi.fn();
        stop = watchIdle(root, { onChange });
        vi.advanceTimersByTime(IDLE_DELAY_MS - 500);
        root.dispatchEvent(new Event('touchstart'));
        vi.advanceTimersByTime(IDLE_DELAY_MS - 500);
        expect(onChange).not.toHaveBeenCalled();
        vi.advanceTimersByTime(500);
        expect(onChange).toHaveBeenCalledWith(true);
    });

    test('stays visible while the pointer is over the controls', () => {
        const onChange = vi.fn();
        stop = watchIdle(root, { onChange });
        control.dispatchEvent(new Event('pointerover', { bubbles: true }));
        vi.advanceTimersByTime(IDLE_DELAY_MS * 3);
        expect(onChange).not.toHaveBeenCalled();
        root.dispatchEvent(new Event('pointerleave'));
        vi.advanceTimersByTime(IDLE_DELAY_MS);
        expect(onChange).toHaveBeenCalledWith(true);
    });

    test('stays visible while held', () => {
        const onChange = vi.fn();
        let open = true;
        stop = watchIdle(root, { onChange, hold: () => open });
        vi.advanceTimersByTime(IDLE_DELAY_MS * 2);
        expect(onChange).not.toHaveBeenCalled();
        open = false;
        vi.advanceTimersByTime(IDLE_DELAY_MS);
        expect(onChange).toHaveBeenCalledWith(true);
    });

    test('stops listening once disposed', () => {
        const onChange = vi.fn();
        watchIdle(root, { onChange })();
        vi.advanceTimersByTime(IDLE_DELAY_MS * 2);
        expect(onChange).not.toHaveBeenCalled();
    });
});
