function syncTabs(tablist: HTMLElement): void {
    const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const selected = tabs.find((tab) => tab.classList.contains('active')) ?? tabs[0];
    for (const tab of tabs) {
        const isSelected = tab === selected;
        tab.tabIndex = isSelected ? 0 : -1;
        tab.setAttribute('aria-selected', String(isSelected));
    }
}

let initialized = false;

export function initTabs(): void {
    if (initialized) return;
    initialized = true;

    for (const tablist of document.querySelectorAll<HTMLElement>('[role="tablist"]')) {
        syncTabs(tablist);
        new MutationObserver(() => syncTabs(tablist)).observe(tablist, {
            subtree: true,
            attributes: true,
            attributeFilter: ['class'],
        });
    }

    document.addEventListener('keydown', (event) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (!(event.target instanceof HTMLButtonElement) || event.target.getAttribute('role') !== 'tab') return;
        const tablist = event.target.closest('[role="tablist"]');
        if (!tablist) return;
        const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]:enabled')].filter((tab) =>
            tab.checkVisibility()
        );
        const index = tabs.indexOf(event.target);
        if (index === -1) return;
        const direction = getComputedStyle(tablist).direction === 'rtl' ? -1 : 1;
        let next: number;
        switch (event.key) {
            case 'ArrowRight':
                next = index + direction;
                break;
            case 'ArrowLeft':
                next = index - direction;
                break;
            case 'Home':
                next = 0;
                break;
            case 'End':
                next = tabs.length - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        tabs[(next + tabs.length) % tabs.length].focus();
    });
}
