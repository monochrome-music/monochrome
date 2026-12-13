import type { VisualizerFrame, VisualizerPreset } from '../types';
import { buildPalette } from './geometry';
import { createHistory, HISTORY_SIZE } from './history';
import { createSceneBuilder } from './scene';
import { createPrograms, deletePrograms, type Programs } from './shaders';
import { createTargets, deleteTargets, halfSize, resizeTargets, type RenderTargets } from './targets';

const GLOW_INTENSITY = 5;
const BLUR_ITERATIONS = 4;
const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
const CONTEXT_OPTIONS: WebGLContextAttributes = {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
};

interface GlState {
    readonly gl: WebGLRenderingContext;
    readonly programs: Programs;
    readonly targets: RenderTargets;
    readonly quad: WebGLBuffer | null;
    readonly lines: WebGLBuffer | null;
}

const createGlState = (canvas: HTMLCanvasElement): GlState | null => {
    const gl = canvas.getContext('webgl2', CONTEXT_OPTIONS) ?? canvas.getContext('webgl', CONTEXT_OPTIONS);
    const programs = gl ? createPrograms(gl) : null;
    if (!gl || !programs) return null;
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);
    return { gl, programs, quad, lines: gl.createBuffer(), targets: createTargets(gl, canvas.width, canvas.height) };
};

const drawQuad = ({ gl, quad }: GlState, position: number): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
};

const bindTexture = (gl: WebGLRenderingContext, unit: number, texture: WebGLTexture | null): void => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
};

const blurPasses = (state: GlState, blurW: number, blurH: number): WebGLTexture | null => {
    const { gl, programs, targets } = state;
    gl.useProgram(programs.blur);
    gl.uniform1i(programs.blurTexture, 0);
    gl.uniform2f(programs.blurResolution, blurW, blurH);
    let horizontal = true;
    for (let i = 0; i < BLUR_ITERATIONS * 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, (horizontal ? targets.blurB : targets.blurA).framebuffer);
        bindTexture(gl, 0, (horizontal ? targets.blurA : targets.blurB).texture);
        gl.uniform2f(programs.blurDirection, horizontal ? 1 : 0, horizontal ? 0 : 1);
        gl.uniform1f(programs.blurSpread, 1 + i * 0.75);
        drawQuad(state, programs.blurPosition);
        horizontal = !horizontal;
    }
    return (horizontal ? targets.blurA : targets.blurB).texture;
};

const clearComposite = (gl: WebGLRenderingContext, blended: boolean, isDark: boolean): void => {
    if (!blended) gl.clearColor(isDark ? 0.02 : 0.9, isDark ? 0.02 : 0.9, isDark ? 0.02 : 0.9, 1);
    else if (isDark) gl.clearColor(0, 0, 0, 0.4);
    else gl.clearColor(0.95, 0.95, 0.95, 0.4);
    gl.clear(gl.COLOR_BUFFER_BIT);
};

export const createUnknownPleasuresPreset = (): VisualizerPreset => {
    const scene = createSceneBuilder();
    let state: GlState | null = null;
    const history = createHistory();
    let sampleRate = 48000;
    let paletteColor = '';
    let palette: Float32Array = new Float32Array(HISTORY_SIZE * 3);

    const drawLines = ({ gl, programs, targets, lines }: GlState, frame: VisualizerFrame): void => {
        const { vertices, commands } = scene.build(history, frame.width, frame.height, frame.stats.kick);
        gl.bindFramebuffer(gl.FRAMEBUFFER, targets.scene.framebuffer);
        gl.viewport(0, 0, frame.width, frame.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(programs.line);
        gl.bindBuffer(gl.ARRAY_BUFFER, lines);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(programs.linePosEdge);
        gl.vertexAttribPointer(programs.linePosEdge, 3, gl.FLOAT, false, 0, 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, frame.isDark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        for (const { start, count, colorIndex } of commands) {
            const base = colorIndex * 3;
            gl.uniform3f(programs.lineColor, palette[base] ?? 1, palette[base + 1] ?? 1, palette[base + 2] ?? 1);
            gl.drawArrays(gl.TRIANGLES, start, count);
        }
        gl.disable(gl.BLEND);
    };

    const render = (current: GlState, frame: VisualizerFrame): void => {
        const { gl, programs, targets } = current;
        const blurW = halfSize(frame.width);
        const blurH = halfSize(frame.height);
        drawLines(current, frame);

        gl.bindFramebuffer(gl.FRAMEBUFFER, targets.blurA.framebuffer);
        gl.viewport(0, 0, blurW, blurH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(programs.copy);
        bindTexture(gl, 0, targets.scene.texture);
        gl.uniform1i(programs.copyTexture, 0);
        drawQuad(current, programs.copyPosition);
        const glow = blurPasses(current, blurW, blurH);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, frame.width, frame.height);
        clearComposite(gl, frame.mode === 'blended', frame.isDark);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(programs.composite);
        bindTexture(gl, 0, targets.scene.texture);
        gl.uniform1i(programs.compositeScene, 0);
        bindTexture(gl, 1, glow);
        gl.uniform1i(programs.compositeBlur, 1);
        gl.uniform1f(programs.compositeGlow, GLOW_INTENSITY * (1 + frame.stats.kick));
        gl.uniform1f(programs.compositeDark, frame.isDark ? 1 : 0);
        drawQuad(current, programs.compositePosition);
    };

    return {
        mount(canvas, analyser) {
            sampleRate = analyser.context.sampleRate;
            state = createGlState(canvas);
            if (!state) throw new Error('WebGL unavailable');
        },
        frame(frame) {
            if (!state) return;
            history.advance(frame.frequency, sampleRate);
            if (paletteColor !== frame.primaryColor) {
                paletteColor = frame.primaryColor;
                palette = buildPalette(paletteColor, HISTORY_SIZE);
            }
            render(state, frame);
        },
        resize(width, height) {
            if (state) resizeTargets(state.gl, state.targets, width, height);
        },
        destroy() {
            if (state) {
                deletePrograms(state.gl, state.programs);
                deleteTargets(state.gl, state.targets);
                state.gl.deleteBuffer(state.quad);
                state.gl.deleteBuffer(state.lines);
            }
            state = null;
        },
    };
};
