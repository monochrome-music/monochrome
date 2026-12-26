class SidePanelManager {
    constructor() {
        this.panel = document.getElementById('side-panel');
        this.titleElement = document.getElementById('side-panel-title');
        this.controlsElement = document.getElementById('side-panel-controls');
        this.contentElement = document.getElementById('side-panel-content');
        this.resizerElement = document.getElementById('side-panel-resizer');
        this.currentView = null; // 'queue' or 'lyrics'
        this.isResizing = false;

        if (this.resizerElement) {
            this.initResizer();
        }
    }

    emitChange() {
        window.dispatchEvent(
            new CustomEvent('side-panel-changed', {
                detail: {
                    active: this.isOpen(),
                    view: this.currentView,
                },
            })
        );
    }

    initResizer() {
        this.resizerElement.addEventListener('mousedown', this.startResize.bind(this));
        this.resizerElement.addEventListener('keydown', (event) => {
            const current = this.panel.offsetWidth;
            const next = {
                ArrowLeft: current + 24,
                ArrowRight: current - 24,
                Home: 300,
                End: Math.floor(window.innerWidth * 0.9),
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            this.setWidth(next);
            this.saveWidth();
        });
        window.addEventListener('resize', () => {
            if (this.isOpen()) this.updateWidthState();
        });

        // Restore saved width if available
        try {
            const savedWidth = parseInt(localStorage.getItem('side-panel-width'), 10);
            if (Number.isFinite(savedWidth) && savedWidth > 0) {
                this.panel.style.setProperty('--side-panel-width', savedWidth + 'px');
            }
        } catch {
            /* ignore storage/css errors */
        }
    }

    startResize(e) {
        e.preventDefault();
        this.isResizing = true;
        this.panel.style.transition = 'none'; // Disable transition for smooth resizing
        document.body.style.cursor = 'ew-resize';

        this.resizeBind = this.resize.bind(this);
        this.stopResizeBind = this.stopResize.bind(this);

        document.addEventListener('mousemove', this.resizeBind);
        document.addEventListener('mouseup', this.stopResizeBind);
    }

    resize(e) {
        if (!this.isResizing) return;
        this.setWidth(window.innerWidth - e.clientX);
    }

    updateWidthState() {
        this.resizerElement.setAttribute('aria-valuemax', Math.floor(window.innerWidth * 0.9));
        this.resizerElement.setAttribute('aria-valuenow', this.panel.offsetWidth);
    }

    setWidth(width) {
        const next = Math.min(window.innerWidth * 0.9, Math.max(300, width));
        this.panel.style.setProperty('--side-panel-width', `${Math.floor(next)}px`);
        this.updateWidthState();
    }

    stopResize() {
        this.isResizing = false;
        this.panel.style.transition = ''; // Restore transitions
        document.body.style.cursor = '';

        document.removeEventListener('mousemove', this.resizeBind);
        document.removeEventListener('mouseup', this.stopResizeBind);

        this.saveWidth();
    }

    saveWidth() {
        try {
            const currentWidth = this.panel.style.getPropertyValue('--side-panel-width').replace('px', '');
            if (currentWidth && Number.isFinite(parseInt(currentWidth, 10))) {
                localStorage.setItem('side-panel-width', currentWidth);
            }
        } catch {
            /* ignore storage errors */
        }
    }

    open(view, title, renderControlsCallback, renderContentCallback, forceOpen = false) {
        // If clicking the same view that is already open, close it
        if (!forceOpen && this.isActive(view)) {
            this.close();
            return;
        }

        if (!this.isOpen()) this.opener = document.activeElement;
        this.currentView = view;
        this.panel.dataset.view = view;
        this.titleElement.textContent = title;

        // Clear previous content
        this.controlsElement.innerHTML = '';
        this.contentElement.innerHTML = '';

        // Render new content
        if (renderControlsCallback) renderControlsCallback(this.controlsElement);
        if (renderContentCallback) renderContentCallback(this.contentElement);

        this.panel.classList.add('active');
        this.panel.inert = false;
        this.updateWidthState();
        this.titleElement.focus({ preventScroll: true });
        this.emitChange();
    }

    close() {
        if (!this.isOpen()) return;
        const shouldRestore = this.panel.contains(document.activeElement);
        this.panel.classList.remove('active');
        this.panel.inert = true;
        if (shouldRestore && this.opener?.isConnected) this.opener.focus({ preventScroll: true });
        this.opener = null;
        this.currentView = null;
        this.emitChange();
        // Optionally clear content after transition
        setTimeout(() => {
            if (!this.isOpen()) {
                this.controlsElement.innerHTML = '';
                this.contentElement.innerHTML = '';
            }
        }, 300);
    }

    isOpen() {
        return this.panel.classList.contains('active');
    }

    isActive(view) {
        return this.currentView === view && this.isOpen();
    }

    async refresh(view, renderControlsCallback, renderContentCallback, options = {}) {
        if (this.isActive(view)) {
            if (renderControlsCallback) {
                this.controlsElement.innerHTML = '';
                await renderControlsCallback(this.controlsElement);
            }
            if (renderContentCallback) {
                if (!options.noClear) {
                    this.contentElement.innerHTML = '';
                }
                await renderContentCallback(this.contentElement);
            }
        }
    }

    async updateContent(view, renderContentCallback) {
        if (this.isActive(view)) {
            this.contentElement.innerHTML = '';
            await renderContentCallback(this.contentElement);
        }
    }
}

export const sidePanelManager = new SidePanelManager();
