import { initCustomSelects } from './custom-select.ts';
import { initTooltips } from './tooltip.ts';
import { initCustomColorInputs } from './color-picker.ts';
import { initDisclosures } from './disclosure.ts';

export { showAlertDialog, showConfirmDialog, showPromptDialog, showToast } from './dialogs.ts';
export { enhanceCustomSelect, initCustomSelects } from './custom-select.ts';
export { initTooltips } from './tooltip.ts';
export { enhanceCustomColorInput, initCustomColorInputs } from './color-picker.ts';
export { initDisclosures } from './disclosure.ts';

/**
 * Initializes all custom accessible UI controls across the document.
 */
export function initCustomControls(): void {
    initTooltips();
    initCustomSelects();
    initCustomColorInputs();
    initDisclosures();
}
