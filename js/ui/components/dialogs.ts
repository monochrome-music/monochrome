import { createModal } from '../../modal.js';

export interface AlertDialogOptions {
    title?: string;
    message: string;
    confirmLabel?: string;
}

export interface ConfirmDialogOptions {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDanger?: boolean;
}

export interface PromptDialogOptions {
    title: string;
    message?: string;
    label: string;
    placeholder?: string;
    defaultValue?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    validate?: (value: string) => string | null;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Displays a non-blocking status toast for transient feedback.
 */
export function showToast(message: string, variant: 'info' | 'success' | 'error' = 'info'): void {
    let region = document.getElementById('mono-toast-region');
    if (!region) {
        region = document.createElement('div');
        region.id = 'mono-toast-region';
        region.className = 'mono-toast-region';
        region.setAttribute('aria-live', 'polite');
        region.setAttribute('aria-atomic', 'true');
        document.body.appendChild(region);
    }

    region.textContent = '';
    const toast = document.createElement('div');
    toast.className = `mono-toast mono-toast--${variant}`;
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    region.appendChild(toast);

    if (toastTimer) {
        clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(() => {
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 180);
    }, 3200);
}

/**
 * Opens an accessible custom alert modal replacing browser alert().
 */
export function showAlertDialog({
    title = 'Notice',
    message,
    confirmLabel = 'Close',
}: AlertDialogOptions): Promise<void> {
    return new Promise((resolve) => {
        const bodyEl = document.createElement('p');
        bodyEl.className = 'mono-dialog-message';
        bodyEl.textContent = message;

        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
        };

        const { modal } = createModal({
            title,
            content: bodyEl,
            size: 'sm',
            className: 'mono-alert-dialog',
            actions: [
                {
                    label: confirmLabel,
                    variant: 'primary',
                    onClick: () => {
                        finish();
                    },
                },
            ],
            onClose: finish,
        });

        const content = modal.querySelector('.modal-content');
        content?.setAttribute('role', 'alertdialog');
    });
}

/**
 * Opens an accessible custom confirmation modal replacing browser confirm().
 */
export function showConfirmDialog({
    title = 'Confirm action',
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    isDanger = false,
}: ConfirmDialogOptions): Promise<boolean> {
    return new Promise((resolve) => {
        const bodyEl = document.createElement('p');
        bodyEl.className = 'mono-dialog-message';
        bodyEl.textContent = message;

        let settled = false;
        const finish = (result: boolean) => {
            if (settled) return;
            settled = true;
            resolve(result);
        };

        const { modal } = createModal({
            title,
            content: bodyEl,
            size: 'sm',
            className: 'mono-confirm-dialog',
            actions: [
                {
                    label: cancelLabel,
                    variant: 'secondary',
                    onClick: () => {
                        finish(false);
                    },
                },
                {
                    label: confirmLabel,
                    variant: isDanger ? 'danger' : 'primary',
                    onClick: () => {
                        finish(true);
                    },
                },
            ],
            onClose: () => finish(false),
        });

        const content = modal.querySelector('.modal-content');
        content?.setAttribute('role', 'alertdialog');

        if (isDanger) {
            const cancelBtn = modal.querySelector<HTMLButtonElement>('.modal-actions .btn-secondary');
            cancelBtn?.setAttribute('autofocus', '');
        }
    });
}

/**
 * Opens an accessible custom input modal replacing browser prompt().
 */
export function showPromptDialog({
    title,
    message,
    label,
    placeholder = '',
    defaultValue = '',
    confirmLabel = 'Save',
    cancelLabel = 'Cancel',
    validate,
}: PromptDialogOptions): Promise<string | null> {
    return new Promise((resolve) => {
        const form = document.createElement('form');
        form.className = 'mono-prompt-form';
        form.noValidate = true;

        if (message) {
            const desc = document.createElement('p');
            desc.className = 'mono-dialog-message';
            desc.textContent = message;
            form.appendChild(desc);
        }

        const fieldId = `mono-prompt-input-${Math.random().toString(36).slice(2, 8)}`;
        const errorId = `${fieldId}-error`;

        const labelEl = document.createElement('label');
        labelEl.className = 'modal-label';
        labelEl.setAttribute('for', fieldId);
        labelEl.textContent = label;

        const input = document.createElement('input');
        input.type = 'text';
        input.id = fieldId;
        input.className = 'modal-input';
        input.placeholder = placeholder;
        input.value = defaultValue;
        input.setAttribute('autofocus', '');
        input.setAttribute('aria-describedby', errorId);

        const errorEl = document.createElement('p');
        errorEl.id = errorId;
        errorEl.className = 'mono-field-error';
        errorEl.setAttribute('role', 'status');
        errorEl.hidden = true;

        form.appendChild(labelEl);
        form.appendChild(input);
        form.appendChild(errorEl);

        let settled = false;
        const finish = (value: string | null) => {
            if (settled) return;
            settled = true;
            resolve(value);
        };

        let closeModalFn: (() => void) | null = null;

        const submitValue = (): boolean => {
            const trimmed = input.value.trim();
            const validationError = validate ? validate(trimmed) : null;
            if (validationError) {
                input.setAttribute('aria-invalid', 'true');
                errorEl.textContent = validationError;
                errorEl.hidden = false;
                input.focus();
                return false;
            }
            input.removeAttribute('aria-invalid');
            errorEl.hidden = true;
            finish(trimmed);
            return true;
        };

        input.addEventListener('input', () => {
            if (input.getAttribute('aria-invalid') === 'true') {
                input.removeAttribute('aria-invalid');
                errorEl.hidden = true;
            }
        });

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            if (submitValue()) {
                closeModalFn?.();
            }
        });

        const { close } = createModal({
            title,
            content: form,
            size: 'sm',
            className: 'mono-prompt-dialog',
            actions: [
                {
                    label: cancelLabel,
                    variant: 'secondary',
                    onClick: () => {
                        finish(null);
                    },
                },
                {
                    label: confirmLabel,
                    variant: 'primary',
                    onClick: () => submitValue(),
                },
            ],
            onClose: () => finish(null),
        });

        closeModalFn = close;
        requestAnimationFrame(() => input.focus());
    });
}
