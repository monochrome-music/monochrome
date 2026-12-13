import { SPEAKER_TARGETS, TARGETS } from '../../autoeq-data.js';
import { calculateBiquadResponse, getNormalizationOffset, interpolate } from '../../autoeq-engine.js';
import { audioContextManager } from '../../audio-context.js';
import { equalizerSettings } from '../../storage.js';

/** Draws the frequency response graph and its curves. */
export function setupGraph(eq) {
    const FREQ_MIN = 20;
    const FREQ_MAX = 20000;
    // The graph keeps one dark surface in every theme, so its palette is fixed too
    const rootStyle = getComputedStyle(document.documentElement);
    eq.GRAPH_COLORS = {
        original: rootStyle.getPropertyValue('--graph-original').trim(),
        target: rootStyle.getPropertyValue('--graph-target').trim(),
        corrected: rootStyle.getPropertyValue('--graph-corrected').trim(),
    };
    const GRAPH_FREQS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
    const LOG_MIN = Math.log10(FREQ_MIN);
    const LOG_MAX = Math.log10(FREQ_MAX);
    const LOG_RANGE = LOG_MAX - LOG_MIN;

    eq.freqToX = (freq, width) => ((Math.log10(Math.max(FREQ_MIN, freq)) - LOG_MIN) / LOG_RANGE) * width;
    eq.xToFreq = (x, width) => Math.pow(10, (x / width) * LOG_RANGE + LOG_MIN);
    const dbToY = (db, height, dbMin, dbMax) => height - ((db - dbMin) / (dbMax - dbMin)) * height;
    eq.yToDb = (y, height, dbMin, dbMax) => dbMin + (1 - y / height) * (dbMax - dbMin);

    eq.formatFreq = (freq) => {
        if (freq >= 1000) return (freq / 1000).toFixed(freq % 1000 === 0 ? 0 : 1) + 'k';
        return Math.round(freq).toString();
    };

    /**
     * Draw the frequency response graph with Original, Target, and Corrected curves
     */
    let _drawGraphRafId = null;
    eq.scheduleDrawAutoEQGraph = () => {
        if (_drawGraphRafId) return;
        _drawGraphRafId = requestAnimationFrame(() => {
            _drawGraphRafId = null;
            eq.drawAutoEQGraph();
        });
    };

    eq.drawAutoEQGraph = () => {
        if (!eq.autoeqCanvas) return;
        const activeBands = eq.getActiveBands();
        const ctx = eq.autoeqCanvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = eq.autoeqCanvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        eq.autoeqCanvas.width = rect.width * dpr;
        eq.autoeqCanvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const padLeft = 40,
            padRight = 10,
            padTop = 10,
            padBottom = 30;
        const w = rect.width - padLeft - padRight;
        const h = rect.height - padTop - padBottom;

        ctx.clearRect(0, 0, rect.width, rect.height);

        // dB scale: fixed 75dB center for AutoEQ, 0dB center for Parametric
        const isParametricMode = eq.currentMode === 'parametric';
        const dbCenter = isParametricMode ? 0 : 75;
        const dbHalfRange = isParametricMode ? eq.graphDbHalfParametric : eq.graphDbHalfAutoEQ;
        const dbMin = dbCenter - dbHalfRange;
        const dbMax = dbCenter + dbHalfRange;

        // Helper mappings (local to graph area)
        const gx = (freq) => padLeft + eq.freqToX(freq, w);
        const gy = (db) => padTop + dbToY(db, h, dbMin, dbMax);

        // Fixed curve colors (work across all themes)
        const gridColor = 'rgba(255,255,255,0.06)';
        const textColor = 'rgba(255,255,255,0.4)';

        // Draw grid
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        // Horizontal grid lines (dB)
        for (let db = Math.ceil(dbMin / 5) * 5; db <= dbMax; db += 5) {
            const y = gy(db);
            ctx.beginPath();
            ctx.moveTo(padLeft, y);
            ctx.lineTo(padLeft + w, y);
            ctx.stroke();
        }
        // Vertical grid lines (freq)
        for (const freq of GRAPH_FREQS) {
            const x = gx(freq);
            ctx.beginPath();
            ctx.moveTo(x, padTop);
            ctx.lineTo(x, padTop + h);
            ctx.stroke();
        }

        // Y axis labels
        ctx.fillStyle = textColor;
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let db = Math.ceil(dbMin / 5) * 5; db <= dbMax; db += 5) {
            ctx.fillText(db.toString(), padLeft - 5, gy(db));
        }

        // X axis labels
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const freq of GRAPH_FREQS) {
            ctx.fillText(eq.formatFreq(freq), gx(freq), padTop + h + 8);
        }

        // Draw curve helper
        const drawCurve = (data, color, lineWidth, dashed = false) => {
            if (!data || data.length < 2) return;
            ctx.save();
            ctx.beginPath();
            ctx.strokeStyle = color;
            ctx.lineWidth = lineWidth;
            if (dashed) ctx.setLineDash([6, 4]);
            let started = false;
            for (const p of data) {
                if (p.freq < FREQ_MIN || p.freq > FREQ_MAX) continue;
                const x = gx(p.freq);
                const y = gy(p.gain);
                if (!started) {
                    ctx.moveTo(x, y);
                    started = true;
                } else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.restore();
        };

        // Normalize all data to center around dbCenter
        let targetId, targetEntry, targetData, graphMeasurement;
        if (eq.currentMode === 'speaker') {
            const sCh = eq.speakerChannels[eq.speakerActiveChannel];
            targetId = sCh?.targetId || 'harman_room';
            targetEntry = SPEAKER_TARGETS.find((t) => t.id === targetId);
            targetData = targetEntry?.data;
            graphMeasurement = sCh?.measurement;
        } else {
            targetId = eq.autoeqTargetSelect ? eq.autoeqTargetSelect.value : 'harman_oe_2018';
            targetEntry = TARGETS.find((t) => t.id === targetId);
            targetData = targetEntry?.data;
            graphMeasurement = eq.autoeqSelectedMeasurement;
        }

        let graphShift = 0;

        if (isParametricMode) {
            // Parametric mode: flat 0dB reference line
            ctx.strokeStyle = 'rgba(255,255,255,0.2)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padLeft, gy(0));
            ctx.lineTo(padLeft + w, gy(0));
            ctx.stroke();

            if (activeBands && activeBands.length > 0) {
                const sampleRate = eq.autoeqSampleRate ? parseInt(eq.autoeqSampleRate.value, 10) : 48000;
                const nodeColors = [
                    '#f472b6',
                    '#fb923c',
                    '#facc15',
                    '#4ade80',
                    '#22d3ee',
                    '#818cf8',
                    '#c084fc',
                    '#f87171',
                    '#34d399',
                    '#60a5fa',
                    '#a78bfa',
                    '#fb7185',
                    '#fbbf24',
                    '#2dd4bf',
                    '#38bdf8',
                    '#a3e635',
                ];

                // Draw individual band bell curves (filled)
                activeBands.forEach((band, i) => {
                    if (!band.enabled || Math.abs(band.gain) < 0.1) return;
                    const color = nodeColors[i % nodeColors.length];
                    const r = parseInt(color.slice(1, 3), 16);
                    const g2 = parseInt(color.slice(3, 5), 16);
                    const b2 = parseInt(color.slice(5, 7), 16);

                    // Draw filled bell shape
                    ctx.save();
                    ctx.beginPath();
                    ctx.moveTo(padLeft, gy(0));
                    for (let f = FREQ_MIN; f <= FREQ_MAX; f *= 1.02) {
                        const resp = calculateBiquadResponse(f, band, sampleRate);
                        ctx.lineTo(gx(f), gy(resp));
                    }
                    ctx.lineTo(padLeft + w, gy(0));
                    ctx.closePath();
                    ctx.fillStyle = `rgba(${r},${g2},${b2},0.12)`;
                    ctx.fill();

                    // Draw bell curve outline
                    ctx.beginPath();
                    let started = false;
                    for (let f = FREQ_MIN; f <= FREQ_MAX; f *= 1.02) {
                        const resp = calculateBiquadResponse(f, band, sampleRate);
                        const bx = gx(f);
                        const by = gy(resp);
                        if (!started) {
                            ctx.moveTo(bx, by);
                            started = true;
                        } else ctx.lineTo(bx, by);
                    }
                    ctx.strokeStyle = `rgba(${r},${g2},${b2},0.5)`;
                    ctx.lineWidth = 1;
                    ctx.stroke();
                    ctx.restore();
                });

                // Draw combined EQ response curve (sum of all bands)
                const eqCurve = [];
                for (let f = FREQ_MIN; f <= FREQ_MAX; f *= 1.02) {
                    let totalGain = 0;
                    for (const band of activeBands) {
                        if (band.enabled) totalGain += calculateBiquadResponse(f, band, sampleRate);
                    }
                    eqCurve.push({ freq: f, gain: totalGain });
                }
                drawCurve(eqCurve, 'rgba(255,255,255,0.8)', 2);
            }
        } else {
            // AutoEQ / Speaker mode: draw measurement, target, corrected
            if (targetData) {
                const targetMidAvg = getNormalizationOffset(targetData);
                graphShift = dbCenter - targetMidAvg;
            } else if (graphMeasurement) {
                const measMidAvg = getNormalizationOffset(graphMeasurement);
                graphShift = dbCenter - measMidAvg;
            }

            // Draw Target curve (shifted)
            if (targetData) {
                const shiftedTarget = targetData.map((p) => ({ freq: p.freq, gain: p.gain + graphShift }));
                drawCurve(shiftedTarget, eq.GRAPH_COLORS.target, 1.5, true);
            }

            // Draw Original measurement (normalized + shifted)
            if (graphMeasurement) {
                const normOff = targetData ? getNormalizationOffset(graphMeasurement, targetData) : 0;
                const normalized = graphMeasurement.map((p) => ({ freq: p.freq, gain: p.gain + normOff + graphShift }));
                drawCurve(normalized, eq.GRAPH_COLORS.original, 1.5);
            }

            // Draw Corrected curve (shifted)
            if (eq.autoeqCorrectedCurve) {
                const shiftedCorrected = eq.autoeqCorrectedCurve.map((p) => ({
                    freq: p.freq,
                    gain: p.gain + graphShift,
                }));
                drawCurve(shiftedCorrected, eq.GRAPH_COLORS.corrected, 2);
            }
        }

        // Speaker EQ: draw bass limit & room limit markers
        if (eq.currentMode === 'speaker') {
            const bassHz = eq.speakerBassCutoff ? parseInt(eq.speakerBassCutoff.value, 10) : 40;
            const roomHz = eq.speakerRoomLimit ? parseInt(eq.speakerRoomLimit.value, 10) : 500;

            // Shaded regions outside EQ range
            ctx.fillStyle = 'rgba(34, 211, 238, 0.04)';
            ctx.fillRect(padLeft, padTop, gx(bassHz) - padLeft, h);
            ctx.fillStyle = 'rgba(245, 158, 11, 0.04)';
            ctx.fillRect(gx(roomHz), padTop, padLeft + w - gx(roomHz), h);

            // Bass limit line (cyan dashed)
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.moveTo(gx(bassHz), padTop);
            ctx.lineTo(gx(bassHz), padTop + h);
            ctx.stroke();
            ctx.restore();

            // Bass limit label
            ctx.save();
            ctx.font = 'bold 9px system-ui';
            ctx.fillStyle = 'rgba(34, 211, 238, 0.7)';
            ctx.textAlign = 'center';
            ctx.fillText(bassHz + ' Hz', gx(bassHz), padTop - 2);
            ctx.restore();

            // Room limit line (amber dashed)
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.moveTo(gx(roomHz), padTop);
            ctx.lineTo(gx(roomHz), padTop + h);
            ctx.stroke();
            ctx.restore();

            // Room limit label
            ctx.save();
            ctx.font = 'bold 9px system-ui';
            ctx.fillStyle = 'rgba(245, 158, 11, 0.7)';
            ctx.textAlign = 'center';
            ctx.fillText(roomHz + ' Hz', gx(roomHz), padTop - 2);
            ctx.restore();
        }

        // Draw interactive nodes
        if (activeBands && activeBands.length > 0 && (eq.autoeqCorrectedCurve || isParametricMode)) {
            const sampleRate = eq.autoeqSampleRate ? parseInt(eq.autoeqSampleRate.value, 10) : 48000;
            activeBands.forEach((band, i) => {
                if (!band.enabled) return;
                const x = gx(band.freq);
                // In parametric mode: node Y = band's individual response at its freq (basically its gain)
                // In AutoEQ mode: node Y = corrected curve value at band freq (shifted)
                let nodeGain, sumGain;
                if (isParametricMode) {
                    // Node sits at individual band gain; sum is for tooltip only
                    nodeGain = band.gain;
                    sumGain = 0;
                    for (const b of activeBands) {
                        if (b.enabled) sumGain += calculateBiquadResponse(band.freq, b, sampleRate);
                    }
                } else {
                    nodeGain = interpolate(band.freq, eq.autoeqCorrectedCurve) + graphShift;
                    sumGain = nodeGain;
                }
                const y = gy(nodeGain);

                // Draw node circle with unique color per band
                const nodeColors = [
                    '#f472b6',
                    '#fb923c',
                    '#facc15',
                    '#4ade80',
                    '#22d3ee',
                    '#818cf8',
                    '#c084fc',
                    '#f87171',
                    '#34d399',
                    '#60a5fa',
                    '#a78bfa',
                    '#fb7185',
                    '#fbbf24',
                    '#2dd4bf',
                    '#38bdf8',
                    '#a3e635',
                ];
                const nodeColor = nodeColors[i % nodeColors.length];
                const isHovered = i === eq.hoveredNode;
                const isDragged = i === eq.draggedNode;
                const radius = isDragged ? 9 : isHovered ? 7 : 5;

                // Glow effect on hover/drag
                if (isHovered || isDragged) {
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
                    ctx.fillStyle = nodeColor.replace(')', ', 0.25)').replace('rgb', 'rgba').replace('#', '');
                    // Use hex to rgba
                    const r2 = parseInt(nodeColor.slice(1, 3), 16);
                    const g2 = parseInt(nodeColor.slice(3, 5), 16);
                    const b2 = parseInt(nodeColor.slice(5, 7), 16);
                    ctx.fillStyle = `rgba(${r2},${g2},${b2},0.25)`;
                    ctx.fill();
                    ctx.restore();
                }

                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fillStyle = isDragged ? '#fff' : nodeColor;
                ctx.fill();
                ctx.strokeStyle = isDragged ? nodeColor : 'rgba(0,0,0,0.5)';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                // Show M/S channel label inside node for non-stereo bands
                const bandChannel = band.channel || 'stereo';
                if (bandChannel !== 'stereo') {
                    ctx.save();
                    ctx.font = `bold ${isDragged ? 10 : isHovered ? 9 : 7}px system-ui, sans-serif`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = isDragged ? nodeColor : '#fff';
                    ctx.fillText(bandChannel === 'mid' ? 'M' : 'S', x, y + 0.5);
                    ctx.restore();
                }

                // Show tooltip on drag
                if (isDragged) {
                    ctx.save();
                    ctx.font = 'bold 11px system-ui, sans-serif';
                    const chLabel = bandChannel !== 'stereo' ? ` [${bandChannel.toUpperCase()}]` : '';
                    const line1 = `${Math.round(band.freq)} Hz  ${band.gain > 0 ? '+' : ''}${band.gain.toFixed(1)} dB  Q${band.q.toFixed(2)}${chLabel}`;
                    const line2 = `Sum: ${sumGain > 0 ? '+' : ''}${sumGain.toFixed(1)} dB`;
                    const tw1 = ctx.measureText(line1).width;
                    const tw2 = ctx.measureText(line2).width;
                    const tw = Math.max(tw1, tw2) + 12;
                    const th = 34;
                    const tx = Math.max(5, Math.min(x - tw / 2, rect.width - tw - 5));
                    const ty = y - 44;
                    ctx.fillStyle = 'rgba(0,0,0,0.8)';
                    ctx.fillRect(tx, ty, tw, th);
                    ctx.fillStyle = '#fff';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(line1, tx + tw / 2, ty + 10);
                    ctx.fillStyle = 'rgba(255,255,255,0.7)';
                    ctx.fillText(line2, tx + tw / 2, ty + 24);
                    ctx.restore();
                }
            });
        }
    };

    /**
     * Compute corrected curve from measurement + bands
     */
    eq.computeCorrectedCurve = () => {
        let measurement, bands, tId, tList;
        if (eq.currentMode === 'speaker') {
            const sCh = eq.speakerChannels[eq.speakerActiveChannel];
            measurement = sCh?.measurement;
            bands = sCh?.bands;
            tId = sCh?.targetId || 'harman_room';
            tList = SPEAKER_TARGETS;
        } else {
            measurement = eq.autoeqSelectedMeasurement;
            bands = eq.autoeqCurrentBands;
            tId = eq.autoeqTargetSelect ? eq.autoeqTargetSelect.value : 'harman_oe_2018';
            tList = TARGETS;
        }

        if (!measurement || !bands) {
            eq.autoeqCorrectedCurve = null;
            return;
        }
        const targetEntry = tList.find((t) => t.id === tId);
        const targetData = targetEntry?.data;
        const normOff = targetData ? getNormalizationOffset(measurement, targetData) : 0;
        const sampleRate = eq.autoeqSampleRate ? parseInt(eq.autoeqSampleRate.value, 10) : 48000;

        eq.autoeqCorrectedCurve = measurement.map((p) => {
            let correction = 0;
            for (const band of bands) {
                if (band.enabled) correction += calculateBiquadResponse(p.freq, band, sampleRate);
            }
            return { freq: p.freq, gain: p.gain + normOff + correction };
        });
    };

    /**
     * Get canvas coordinates from mouse event
     */
    eq.getCanvasCoords = (e) => {
        const rect = eq.autoeqCanvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    /** The plot area in canvas pixels and the dB range it shows in the current mode. */
    eq.getPlotArea = () => {
        const rect = eq.autoeqCanvas.getBoundingClientRect();
        const isParam = eq.currentMode === 'parametric';
        const padding = { left: 40, right: 10, top: 10, bottom: 30 };
        const dbCenter = isParam ? 0 : 75;
        const dbHalfRange = isParam ? eq.graphDbHalfParametric : eq.graphDbHalfAutoEQ;
        return {
            padLeft: padding.left,
            padTop: padding.top,
            w: rect.width - padding.left - padding.right,
            h: rect.height - padding.top - padding.bottom,
            dbCenter,
            dbMin: dbCenter - dbHalfRange,
            dbMax: dbCenter + dbHalfRange,
        };
    };

    /**
     * Find closest node to coordinates
     */
    eq.findClosestNode = (mx, my, threshold = 15) => {
        const activeBands = eq.getActiveBands();
        if (!activeBands || !eq.autoeqCanvas) return -1;
        const isParam = eq.currentMode === 'parametric';
        if (!isParam && !eq.autoeqCorrectedCurve) return -1;

        const { padLeft, padTop, w, h, dbMin, dbMax } = eq.getPlotArea();

        let graphShift = 0;
        if (!isParam) {
            let tId, tList, meas;
            if (eq.currentMode === 'speaker') {
                const sCh = eq.speakerChannels[eq.speakerActiveChannel];
                tId = sCh?.targetId || 'harman_room';
                tList = SPEAKER_TARGETS;
                meas = sCh?.measurement;
            } else {
                tId = eq.autoeqTargetSelect ? eq.autoeqTargetSelect.value : 'harman_oe_2018';
                tList = TARGETS;
                meas = eq.autoeqSelectedMeasurement;
            }
            const targetEntry = tList.find((t) => t.id === tId);
            const targetData = targetEntry?.data;
            if (targetData) graphShift = 75 - getNormalizationOffset(targetData);
            else if (meas) graphShift = 75 - getNormalizationOffset(meas);
        }

        let closest = -1,
            closestDist = Infinity;
        activeBands.forEach((band, i) => {
            if (!band.enabled) return;
            const x = padLeft + eq.freqToX(band.freq, w);
            let nodeGain;
            if (isParam) {
                nodeGain = band.gain;
            } else {
                nodeGain = interpolate(band.freq, eq.autoeqCorrectedCurve) + graphShift;
            }
            const y = padTop + dbToY(nodeGain, h, dbMin, dbMax);
            const dist = Math.sqrt((mx - x) ** 2 + (my - y) ** 2);
            if (dist < threshold && dist < closestDist) {
                closest = i;
                closestDist = dist;
            }
        });
        return closest;
    };

    /**
     * Auto preamp compensation state
     */
    eq.autoPreampEnabled = false;
    eq.autoPreampToggle = document.getElementById('autoeq-auto-preamp-toggle');

    /**
     * Apply current bands to audio engine
     */
    eq.applyBandsToAudio = (bands) => {
        if (bands && bands.length > 0) {
            // Pass skipPreamp=true when auto preamp is off so the engine doesn't override manual preamp
            audioContextManager.applyAutoEQBands(bands, !eq.autoPreampEnabled);
            eq.currentPreamp = equalizerSettings.getPreamp();
            if (eq.eqPreampSlider) eq.eqPreampSlider.value = eq.currentPreamp;
            if (eq.autoeqPreampValue) eq.autoeqPreampValue.textContent = `${eq.currentPreamp} dB`;
        }
    };
}
