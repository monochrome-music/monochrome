import { useEffect } from 'react';

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusableIn(container: HTMLElement) {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => !element.closest('[inert]') && element.getClientRects().length > 0
    );
}

export function useFocusTrap(container: HTMLElement | null, active: boolean) {
    useEffect(() => {
        if (!active || !container) return;
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const initial = container.querySelector<HTMLElement>('[data-autofocus]') ?? focusableIn(container)[0];
        (initial ?? container).focus({ preventScroll: true });

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            const items = focusableIn(container);
            const first = items[0];
            const last = items.at(-1);
            if (!first || !last) {
                event.preventDefault();
                return;
            }
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        container.addEventListener('keydown', onKeyDown);
        return () => {
            container.removeEventListener('keydown', onKeyDown);
            if (previous?.isConnected) previous.focus({ preventScroll: true });
        };
    }, [container, active]);
}
