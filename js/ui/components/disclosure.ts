let disclosureListenerBound = false;

function syncDisclosureAttributes(trigger: HTMLButtonElement): void {
    const targetId = trigger.getAttribute('data-disclosure-target');
    const panel = targetId ? document.getElementById(targetId) : null;
    if (!panel) return;
    trigger.setAttribute('aria-controls', panel.id);
    trigger.setAttribute('aria-expanded', !panel.hidden ? 'true' : 'false');
}

/**
 * Wires custom accessible disclosure buttons (aria-expanded + aria-controls) replacing native <details>.
 */
export function initDisclosures(root: ParentNode = document): void {
    root.querySelectorAll<HTMLButtonElement>('[data-disclosure-target]').forEach((trigger) => {
        syncDisclosureAttributes(trigger);
    });

    if (disclosureListenerBound) return;
    disclosureListenerBound = true;

    document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;
        const trigger = event.target.closest<HTMLButtonElement>('[data-disclosure-target]');
        if (!trigger) return;

        const targetId = trigger.getAttribute('data-disclosure-target');
        const panel = targetId ? document.getElementById(targetId) : null;
        if (!panel) return;

        const nextExpanded = trigger.getAttribute('aria-expanded') !== 'true';
        trigger.setAttribute('aria-controls', panel.id);
        trigger.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
        panel.hidden = !nextExpanded;
    });
}
