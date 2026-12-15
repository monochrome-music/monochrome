import { initCustomSelects } from './custom-select.ts';
import { initTooltips } from './tooltip.ts';
import { initCustomColorInputs } from './color-picker.ts';
import { initDisclosures } from './disclosure.ts';
import { initTabs } from './tabs.ts';

export { showAlertDialog, showConfirmDialog, showPromptDialog } from './dialogs.ts';
export { enhanceCustomSelect, initCustomSelects } from './custom-select.ts';
export { initTooltips } from './tooltip.ts';
export { enhanceCustomColorInput, initCustomColorInputs } from './color-picker.ts';
export { initDisclosures } from './disclosure.ts';

function labelSettingsFields(): void {
    for (const row of document.querySelectorAll('#page-settings .setting-item')) {
        const fields = row.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
            'input:not([type="hidden"], [type="file"]), select, textarea'
        );
        const [field] = fields;
        if (fields.length !== 1 || !field.id) continue;
        const label = row.querySelector<HTMLElement>(':scope > .info > .label');
        const description = row.querySelector<HTMLElement>(':scope > .info > .description');
        if (
            label &&
            !field.matches('[aria-label], [aria-labelledby]') &&
            ![...(field.labels ?? [])].some((el) => el.textContent?.trim())
        ) {
            label.id ||= `${field.id}-label`;
            field.setAttribute('aria-labelledby', label.id);
        }
        if (description && !field.hasAttribute('aria-describedby')) {
            description.id ||= `${field.id}-description`;
            field.setAttribute('aria-describedby', description.id);
        }
    }
}

/**
 * Initializes all custom accessible UI controls across the document.
 */
export function initCustomControls(): void {
    labelSettingsFields();
    initTooltips();
    initCustomSelects();
    initCustomColorInputs();
    initDisclosures();
    initTabs();
}
