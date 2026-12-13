import { flushSync } from 'react-dom';

export function withViewTransition(update: () => void, scope?: string) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        update();
        return;
    }
    const root = document.documentElement;
    if (scope) root.setAttribute('data-transition', scope);
    const transition = document.startViewTransition(() => flushSync(update));
    if (scope) void transition.finished.finally(() => root.removeAttribute('data-transition'));
}
