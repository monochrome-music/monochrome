/** Changes the text of a button and keeps its icon. */

/**
 * Updates a button's visible label text without wiping child SVG icons.
 * @param {HTMLElement | null} button
 * @param {string} label
 */
export function setButtonLabel(button, label) {
    if (!button) return;
    const textEl = button.querySelector('span');
    if (textEl) {
        textEl.textContent = label;
    } else {
        button.textContent = label;
    }
}
