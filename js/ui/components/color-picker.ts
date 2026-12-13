const PRESET_SWATCHES = [
    '#0a0a0a',
    '#141414',
    '#1f1f1f',
    '#2a2a2a',
    '#a3a3a3',
    '#f5f5f5',
    '#ffffff',
    '#3b82f6',
    '#06b6d4',
    '#10b981',
    '#f59e0b',
    '#ef4444',
];

const ENHANCED_ATTR = 'data-mono-color-enhanced';
let activePopover: { popover: HTMLDivElement; trigger: HTMLButtonElement; cleanup: () => void } | null = null;
let colorObserverStarted = false;

function normalizeHex(value: string): string | null {
    const trimmed = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
        const [, r, g, b] = trimmed;
        return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return null;
}

function closeActiveColorPopover(): void {
    if (!activePopover) return;
    activePopover.cleanup();
    activePopover = null;
}

/**
 * Replaces a native <input type="color"> visually with a custom accessible swatch button
 * and popover hex/preset picker, keeping the hidden input as form plumbing.
 */
export function enhanceCustomColorInput(input: HTMLInputElement): void {
    if (input.type !== 'color' || input.getAttribute(ENHANCED_ATTR) === '1') return;
    input.setAttribute(ENHANCED_ATTR, '1');

    const labelText =
        input.getAttribute('aria-label') || input.getAttribute('data-tooltip') || input.title || 'Choose Color';
    input.removeAttribute('title');

    const wrapper = document.createElement('div');
    wrapper.className = 'mono-color-picker';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'mono-color-swatch';
    trigger.setAttribute('aria-label', labelText);
    trigger.setAttribute('data-tooltip', labelText);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-haspopup', 'dialog');

    const swatchFill = document.createElement('span');
    swatchFill.className = 'mono-color-swatch-fill';
    swatchFill.style.backgroundColor = input.value || '#000000';
    trigger.appendChild(swatchFill);

    input.classList.add('mono-native-color-plumbing');
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');

    input.parentNode?.insertBefore(wrapper, input);
    wrapper.append(input, trigger);

    const syncSwatch = () => {
        swatchFill.style.backgroundColor = input.value || '#000000';
    };

    const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (nativeValueDesc?.get && nativeValueDesc.set) {
        const descriptor = nativeValueDesc;
        Object.defineProperty(input, 'value', {
            configurable: true,
            get() {
                return descriptor.get?.call(this) as string;
            },
            set(val: string) {
                descriptor.set?.call(this, val);
                syncSwatch();
            },
        });
    }

    input.addEventListener('input', syncSwatch);
    input.addEventListener('change', syncSwatch);

    trigger.addEventListener('click', () => {
        if (activePopover && activePopover.trigger === trigger) {
            closeActiveColorPopover();
            return;
        }
        closeActiveColorPopover();

        const popover = document.createElement('div');
        popover.className = 'mono-color-popover';
        popover.setAttribute('role', 'dialog');
        popover.setAttribute('aria-label', labelText);

        const hexRow = document.createElement('div');
        hexRow.className = 'mono-color-hex-row';

        const hexId = `mono-color-hex-${Math.random().toString(36).slice(2, 8)}`;
        const hexLabel = document.createElement('label');
        hexLabel.setAttribute('for', hexId);
        hexLabel.textContent = labelText;

        const hexInput = document.createElement('input');
        hexInput.id = hexId;
        hexInput.type = 'text';
        hexInput.className = 'modal-input mono-color-hex-input';
        hexInput.value = input.value || '#000000';
        hexInput.maxLength = 7;
        hexInput.spellcheck = false;
        hexInput.autocomplete = 'off';

        hexRow.append(hexLabel, hexInput);

        const grid = document.createElement('div');
        grid.className = 'mono-color-swatches-grid';

        const applyColor = (hex: string) => {
            input.value = hex;
            hexInput.value = hex;
            syncSwatch();
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        };

        for (const color of PRESET_SWATCHES) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mono-color-preset';
            btn.style.backgroundColor = color;
            btn.setAttribute('aria-label', `Select Color ${color}`);
            btn.addEventListener('click', () => {
                applyColor(color);
            });
            grid.appendChild(btn);
        }

        hexInput.addEventListener('input', () => {
            const parsed = normalizeHex(hexInput.value);
            if (parsed) {
                input.value = parsed;
                syncSwatch();
                input.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });

        hexInput.addEventListener('change', () => {
            const parsed = normalizeHex(hexInput.value);
            if (parsed) {
                applyColor(parsed);
            } else {
                hexInput.value = input.value;
            }
        });

        popover.append(hexRow, grid);
        document.body.appendChild(popover);

        const rect = trigger.getBoundingClientRect();
        const top = Math.min(window.innerHeight - popover.offsetHeight - 12, rect.bottom + 8);
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - popover.offsetWidth - 12));
        popover.style.top = `${Math.max(12, top)}px`;
        popover.style.left = `${left}px`;

        trigger.setAttribute('aria-expanded', 'true');
        hexInput.focus();

        const onPointerDown = (e: PointerEvent) => {
            const target = e.target as Node | null;
            if (target && (popover.contains(target) || trigger.contains(target))) return;
            closeActiveColorPopover();
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeActiveColorPopover();
                trigger.focus();
            }
        };

        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown, true);

        activePopover = {
            popover,
            trigger,
            cleanup: () => {
                document.removeEventListener('pointerdown', onPointerDown, true);
                document.removeEventListener('keydown', onKeyDown, true);
                trigger.setAttribute('aria-expanded', 'false');
                popover.remove();
            },
        };
    });
}

/**
 * Enhances all existing and dynamically added <input type="color"> controls.
 */
export function initCustomColorInputs(root: ParentNode = document): void {
    root.querySelectorAll<HTMLInputElement>('input[type="color"]').forEach(enhanceCustomColorInput);

    if (colorObserverStarted) return;
    colorObserverStarted = true;

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (!(node instanceof Element)) continue;
                if (node instanceof HTMLInputElement && node.type === 'color') {
                    enhanceCustomColorInput(node);
                } else {
                    node.querySelectorAll<HTMLInputElement>('input[type="color"]').forEach(enhanceCustomColorInput);
                }
            }
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}
