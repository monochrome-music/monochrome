import { interpolate } from '../../autoeq-engine.js';

let _graphAbortController = null;
let _graphResizeObserver = null;

/** Dragging, scrolling, and touch on the graph. */
export function setupGraphInteraction(eq) {
    if (eq.autoeqCanvas) {
        eq.autoeqCanvas.addEventListener('mousedown', (e) => {
            hideEqContextMenu();
            hideEmptyContextMenu();
            const coords = eq.getCanvasCoords(e);
            const nodeIdx = eq.findClosestNode(coords.x, coords.y, 18);
            if (nodeIdx >= 0) {
                // Clicked directly on a node - start dragging
                eq.draggedNode = nodeIdx;
                eq.autoeqCanvas.style.cursor = 'grabbing';
                e.preventDefault();
            }
        });

        // Helper to compute canvas-relative coords from any mouse event (even outside the canvas)
        const getCanvasCoordsFromEvent = (e) => {
            const rect = eq.autoeqCanvas.getBoundingClientRect();
            return { x: e.clientX - rect.left, y: e.clientY - rect.top };
        };

        /** Recalculates, applies, and redraws the bands after an edit. */
        const refreshBands = (bands) => {
            eq.computeCorrectedCurve();
            eq.applyBandsToAudio(bands);
            eq.renderBandControls(bands);
            eq.drawAutoEQGraph();
        };

        const clampGain = (gain) => Math.max(-30, Math.min(30, gain));

        /** Moves the dragged band to the pointer, refreshing at most once per frame. */
        const moveDraggedBand = (coords) => {
            const bands = eq.getActiveBands();
            if (!bands) return;
            const band = bands[eq.draggedNode];
            const { padLeft, padTop, w, h, dbMin, dbMax } = eq.getPlotArea();

            band.freq = Math.max(20, Math.min(20000, eq.xToFreq(coords.x - padLeft, w)));
            const pointerDb = eq.yToDb(coords.y - padTop, h, dbMin, dbMax);
            if (eq.currentMode === 'parametric') {
                band.gain = clampGain(Math.round(pointerDb * 10) / 10);
            } else {
                const curveDb = interpolate(band.freq, eq.autoeqCorrectedCurve || []);
                band.gain = clampGain(band.gain + (pointerDb - curveDb) * 0.3);
            }

            if (!eq.graphAnimFrame) {
                eq.graphAnimFrame = requestAnimationFrame(() => {
                    refreshBands(bands);
                    eq.graphAnimFrame = null;
                });
            }
        };

        /** The bands being edited. AutoEQ has none before its first run, so it starts with an empty list. */
        const getEditableBands = () => {
            const bands = eq.getActiveBands();
            if (bands || eq.currentMode !== 'autoeq') return bands;
            eq.autoeqCurrentBands = [];
            return eq.autoeqCurrentBands;
        };

        /** Adds a band at the pointer. */
        const addBandAt = (bands, coords) => {
            const { padLeft, padTop, w, h, dbCenter, dbMin, dbMax } = eq.getPlotArea();
            const freq = Math.max(20, Math.min(20000, Math.round(eq.xToFreq(coords.x - padLeft, w))));
            const pointerDb = eq.yToDb(coords.y - padTop, h, dbMin, dbMax);
            const gain = clampGain(Math.round((pointerDb - dbCenter) * 10) / 10);
            bands.push({ id: bands.length, type: 'peaking', freq, gain, q: 1.0, enabled: true, channel: 'stereo' });
        };

        // Clean up previous document-level listeners and observer on re-initialization
        if (_graphAbortController) _graphAbortController.abort();
        _graphAbortController = new AbortController();
        const graphSignal = _graphAbortController.signal;
        if (_graphResizeObserver) {
            _graphResizeObserver.disconnect();
            _graphResizeObserver = null;
        }

        // Document-level mousemove so dragging continues outside the canvas
        document.addEventListener(
            'mousemove',
            (e) => {
                if (eq.draggedNode === null) return;
                moveDraggedBand(getCanvasCoordsFromEvent(e));
            },
            { signal: graphSignal }
        );

        // Canvas-only mousemove for hover cursor changes (when not dragging)
        eq.autoeqCanvas.addEventListener('mousemove', (e) => {
            if (eq.draggedNode !== null) return; // dragging is handled by document listener
            const coords = eq.getCanvasCoords(e);
            const padLeft = 40;
            if (coords.x <= padLeft + 10) {
                eq.autoeqCanvas.style.cursor = 'ns-resize';
                if (eq.hoveredNode !== null) {
                    eq.hoveredNode = null;
                    eq.drawAutoEQGraph();
                }
            } else {
                const newHovered = eq.findClosestNode(coords.x, coords.y, 18);
                if (newHovered !== eq.hoveredNode) {
                    eq.hoveredNode = newHovered;
                    eq.autoeqCanvas.style.cursor = eq.hoveredNode >= 0 ? 'grab' : 'crosshair';
                    eq.drawAutoEQGraph();
                }
            }
        });

        // Document-level mouseup so drag ends even if cursor is outside the canvas
        document.addEventListener(
            'mouseup',
            () => {
                if (eq.draggedNode !== null) {
                    eq.draggedNode = null;
                    eq.autoeqCanvas.style.cursor = eq.hoveredNode >= 0 ? 'grab' : 'crosshair';
                }
            },
            { signal: graphSignal }
        );

        eq.autoeqCanvas.addEventListener('mouseleave', () => {
            // Only reset hover state, NOT drag state (drag continues outside canvas)
            eq.hoveredNode = null;
            if (eq.draggedNode === null) {
                eq.autoeqCanvas.style.cursor = 'crosshair';
            }
            eq.drawAutoEQGraph();
        });

        // EQ Node Right-Click Context Menu
        const eqCtxMenu = document.getElementById('eq-node-context-menu');
        let contextMenuNodeIdx = null;

        const hideEqContextMenu = () => {
            if (eqCtxMenu) eqCtxMenu.style.display = 'none';
            contextMenuNodeIdx = null;
        };

        const showEqContextMenu = (x, y, nodeIdx) => {
            if (!eqCtxMenu) return;
            const bands = eq.getActiveBands();
            if (!bands || !bands[nodeIdx]) return;

            contextMenuNodeIdx = nodeIdx;
            const band = bands[nodeIdx];

            // Update active states for filter type items
            eqCtxMenu.querySelectorAll('.eq-ctx-type').forEach((li) => {
                const action = li.dataset.action;
                const isActive =
                    (action === 'eq-type-lowshelf' && band.type === 'lowshelf') ||
                    (action === 'eq-type-peaking' && band.type === 'peaking') ||
                    (action === 'eq-type-highshelf' && band.type === 'highshelf');
                li.classList.toggle('eq-ctx-active', isActive);
            });

            // Update active states for channel items (per-band M/S mode)
            const bandChannel = band.channel || 'stereo';
            eqCtxMenu.querySelectorAll('.eq-ctx-channel').forEach((li) => {
                const action = li.dataset.action;
                const isActive =
                    (action === 'eq-channel-stereo' && bandChannel === 'stereo') ||
                    (action === 'eq-channel-mid' && bandChannel === 'mid') ||
                    (action === 'eq-channel-side' && bandChannel === 'side');
                li.classList.toggle('eq-ctx-active', isActive);
            });

            // Position menu at cursor, clamped to viewport
            eqCtxMenu.style.display = 'block';
            const menuRect = eqCtxMenu.getBoundingClientRect();
            const clampedX = Math.min(x, window.innerWidth - menuRect.width - 4);
            const clampedY = Math.min(y, window.innerHeight - menuRect.height - 4);
            eqCtxMenu.style.left = `${clampedX}px`;
            eqCtxMenu.style.top = `${clampedY}px`;
        };

        if (eqCtxMenu) {
            // Handle menu item clicks
            eqCtxMenu.addEventListener('click', (e) => {
                const li = e.target.closest('li[data-action]');
                if (!li) return;

                const action = li.dataset.action;
                const bands = eq.getActiveBands();

                // Filter type actions
                if (
                    action.startsWith('eq-type-') &&
                    contextMenuNodeIdx !== null &&
                    bands &&
                    bands[contextMenuNodeIdx]
                ) {
                    const typeMap = {
                        'eq-type-lowshelf': 'lowshelf',
                        'eq-type-peaking': 'peaking',
                        'eq-type-highshelf': 'highshelf',
                    };
                    const newType = typeMap[action];
                    if (newType) {
                        bands[contextMenuNodeIdx].type = newType;
                        refreshBands(bands);
                    }
                }

                // Channel actions (per-band M/S mode)
                if (
                    action.startsWith('eq-channel-') &&
                    contextMenuNodeIdx !== null &&
                    bands &&
                    bands[contextMenuNodeIdx]
                ) {
                    const channelMap = {
                        'eq-channel-stereo': 'stereo',
                        'eq-channel-mid': 'mid',
                        'eq-channel-side': 'side',
                    };
                    const newChannel = channelMap[action];
                    if (newChannel) {
                        bands[contextMenuNodeIdx].channel = newChannel;
                        refreshBands(bands);
                    }
                }

                hideEqContextMenu();
            });
        }

        // Empty-space context menu (Add Node)
        const eqEmptyCtxMenu = document.getElementById('eq-empty-context-menu');
        let pendingAddCoords = null;

        const hideEmptyContextMenu = () => {
            if (eqEmptyCtxMenu) eqEmptyCtxMenu.style.display = 'none';
            pendingAddCoords = null;
        };

        const showEmptyContextMenu = (clientX, clientY, canvasCoords) => {
            if (!eqEmptyCtxMenu) return;
            pendingAddCoords = canvasCoords;
            eqEmptyCtxMenu.style.display = 'block';
            const menuRect = eqEmptyCtxMenu.getBoundingClientRect();
            eqEmptyCtxMenu.style.left = `${Math.min(clientX, window.innerWidth - menuRect.width - 4)}px`;
            eqEmptyCtxMenu.style.top = `${Math.min(clientY, window.innerHeight - menuRect.height - 4)}px`;
        };

        if (eqEmptyCtxMenu) {
            eqEmptyCtxMenu.addEventListener('click', (e) => {
                const li = e.target.closest('li[data-action]');
                if (!li || li.dataset.action !== 'eq-add-node' || !pendingAddCoords) return;

                const bands = getEditableBands();
                if (bands && bands.length < 32) {
                    addBandAt(bands, pendingAddCoords);
                    eq.setActiveBands(bands);
                    refreshBands(bands);
                }
                hideEmptyContextMenu();
            });
        }

        // Right-click on canvas: show node menu or empty-space menu
        eq.autoeqCanvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            hideEmptyContextMenu();
            hideEqContextMenu();
            const coords = eq.getCanvasCoords(e);
            const nodeIdx = eq.findClosestNode(coords.x, coords.y, 18);
            if (nodeIdx >= 0) {
                showEqContextMenu(e.clientX, e.clientY, nodeIdx);
            } else {
                showEmptyContextMenu(e.clientX, e.clientY, coords);
            }
        });

        // Dismiss context menus when clicking outside the EQ graph area
        document.addEventListener(
            'mousedown',
            (e) => {
                const graphWrapper = document.getElementById('autoeq-graph-wrapper');
                if (
                    contextMenuNodeIdx !== null &&
                    eqCtxMenu &&
                    !eqCtxMenu.contains(e.target) &&
                    (!graphWrapper || !graphWrapper.contains(e.target))
                ) {
                    hideEqContextMenu();
                }
                if (
                    pendingAddCoords &&
                    eqEmptyCtxMenu &&
                    !eqEmptyCtxMenu.contains(e.target) &&
                    (!graphWrapper || !graphWrapper.contains(e.target))
                ) {
                    hideEmptyContextMenu();
                }
            },
            { signal: graphSignal }
        );

        eq.autoeqCanvas.addEventListener('dblclick', (e) => {
            e.preventDefault();
            const coords = eq.getCanvasCoords(e);
            const isParam = eq.currentMode === 'parametric';

            const bands = getEditableBands();
            if (!bands) return;

            // findClosestNode needs autoeqCorrectedCurve in non-parametric modes.
            // Fall back to frequency-only (X-axis) matching when corrected curve is absent.
            let nodeIdx = eq.findClosestNode(coords.x, coords.y, 18);
            if (nodeIdx < 0 && !isParam && !eq.autoeqCorrectedCurve && bands.length > 0) {
                const { padLeft, w } = eq.getPlotArea();
                let best = Infinity;
                bands.forEach((band, i) => {
                    const dx = Math.abs(coords.x - (padLeft + eq.freqToX(band.freq, w)));
                    if (dx < 18 && dx < best) {
                        best = dx;
                        nodeIdx = i;
                    }
                });
            }

            if (nodeIdx >= 0) {
                bands.splice(nodeIdx, 1);
                bands.forEach((b, i) => {
                    b.id = i;
                });
                eq.draggedNode = null;
                eq.hoveredNode = null;
            } else {
                if (bands.length >= 32) return;
                addBandAt(bands, coords);
            }

            eq.setActiveBands(bands);
            refreshBands(bands);
        });

        eq.autoeqCanvas.addEventListener(
            'wheel',
            (e) => {
                const coords = eq.getCanvasCoords(e);
                const padLeft = 40;

                // Scroll on Y axis area (left edge) = dB zoom
                if (coords.x <= padLeft + 10) {
                    e.preventDefault();
                    const zoomStep = e.deltaY > 0 ? 2 : -2; // scroll down = zoom out (wider range), scroll up = zoom in
                    if (eq.currentMode === 'parametric') {
                        eq.graphDbHalfParametric = Math.max(5, Math.min(60, eq.graphDbHalfParametric + zoomStep));
                    } else {
                        eq.graphDbHalfAutoEQ = Math.max(5, Math.min(60, eq.graphDbHalfAutoEQ + zoomStep));
                    }
                    eq.drawAutoEQGraph();
                    return;
                }

                // Scroll on a node = Q adjust
                const wBands = eq.getActiveBands();
                if (eq.hoveredNode >= 0 && wBands && wBands[eq.hoveredNode]) {
                    e.preventDefault();
                    const band = wBands[eq.hoveredNode];
                    const delta = e.deltaY > 0 ? -0.15 : 0.15;
                    band.q = Math.max(0.1, Math.min(10, (band.q || 1) + delta));
                    refreshBands(wBands);
                }
            },
            { passive: false }
        );

        // Touch support - drag nodes on direct touch, continue drag outside canvas
        let touchNodeIdx = -1;
        eq.autoeqCanvas.addEventListener(
            'touchstart',
            (e) => {
                const coords = getCanvasCoordsFromEvent(e.touches[0]);
                touchNodeIdx = eq.findClosestNode(coords.x, coords.y, 25);
                if (touchNodeIdx >= 0) {
                    eq.draggedNode = touchNodeIdx;
                    e.preventDefault();
                }
            },
            { passive: false }
        );

        // Document-level touchmove so dragging continues outside canvas
        document.addEventListener(
            'touchmove',
            (e) => {
                if (eq.draggedNode === null) return;
                moveDraggedBand(getCanvasCoordsFromEvent(e.touches[0]));
                e.preventDefault();
            },
            { passive: false, signal: graphSignal }
        );

        document.addEventListener(
            'touchend',
            () => {
                if (eq.draggedNode !== null) {
                    eq.draggedNode = null;
                    touchNodeIdx = -1;
                }
            },
            { signal: graphSignal }
        );

        // Resize observer for graph
        if (eq.autoeqGraphWrapper) {
            _graphResizeObserver = new ResizeObserver(() => {
                eq.scheduleDrawAutoEQGraph();
            });
            _graphResizeObserver.observe(eq.autoeqGraphWrapper);
        }
    }
}
