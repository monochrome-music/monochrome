import { createProgram, FULLSCREEN_VERTEX_SHADER } from '../webgl';

const LINE_VERTEX = `
    attribute vec3 a_posEdge;
    varying float v_edge;
    void main() {
        gl_Position = vec4(a_posEdge.xy, 0.0, 1.0);
        v_edge = a_posEdge.z;
    }
`;

const LINE_FRAGMENT = `
    precision mediump float;
    uniform vec3 u_color;
    varying float v_edge;
    void main() {
        float aa = 1.0 - smoothstep(0.6, 1.0, abs(v_edge));
        gl_FragColor = vec4(u_color * aa, aa);
    }
`;

const COPY_FRAGMENT = `
    precision mediump float;
    varying vec2 v_uv;
    uniform sampler2D u_texture;
    void main() {
        gl_FragColor = texture2D(u_texture, v_uv);
    }
`;

const BLUR_FRAGMENT = `
    precision mediump float;
    varying vec2 v_uv;
    uniform sampler2D u_texture;
    uniform vec2 u_resolution;
    uniform vec2 u_direction;
    uniform float u_spread;
    void main() {
        vec2 off1 = vec2(1.3846153846) * u_direction * u_spread;
        vec2 off2 = vec2(3.2307692308) * u_direction * u_spread;
        vec4 color = texture2D(u_texture, v_uv) * 0.2270270270;
        color += texture2D(u_texture, v_uv + (off1 / u_resolution)) * 0.3162162162;
        color += texture2D(u_texture, v_uv - (off1 / u_resolution)) * 0.3162162162;
        color += texture2D(u_texture, v_uv + (off2 / u_resolution)) * 0.0702702703;
        color += texture2D(u_texture, v_uv - (off2 / u_resolution)) * 0.0702702703;
        gl_FragColor = color;
    }
`;

const COMPOSITE_FRAGMENT = `
    precision mediump float;
    varying vec2 v_uv;
    uniform sampler2D u_scene;
    uniform sampler2D u_blur;
    uniform float u_glowStrength;
    uniform float u_isDarkTheme;
    void main() {
        vec4 original = texture2D(u_scene, v_uv);
        vec4 blur = texture2D(u_blur, v_uv);
        vec3 rawGlow = blur.rgb * (u_glowStrength * mix(1.5, 1.0, u_isDarkTheme));
        float glowIntensity = max(rawGlow.r, max(rawGlow.g, rawGlow.b));
        float glowAlpha = 1.0 - exp(-(glowIntensity * glowIntensity * 1.5));
        vec3 glow = glowIntensity > 0.0 ? (rawGlow / glowIntensity) * glowAlpha : vec3(0.0);
        gl_FragColor = vec4(original.rgb + glow, clamp(original.a + glowAlpha, 0.0, 1.0));
    }
`;

export interface Programs {
    readonly line: WebGLProgram;
    readonly copy: WebGLProgram;
    readonly blur: WebGLProgram;
    readonly composite: WebGLProgram;
    readonly linePosEdge: number;
    readonly lineColor: WebGLUniformLocation | null;
    readonly copyPosition: number;
    readonly copyTexture: WebGLUniformLocation | null;
    readonly blurPosition: number;
    readonly blurTexture: WebGLUniformLocation | null;
    readonly blurResolution: WebGLUniformLocation | null;
    readonly blurDirection: WebGLUniformLocation | null;
    readonly blurSpread: WebGLUniformLocation | null;
    readonly compositePosition: number;
    readonly compositeScene: WebGLUniformLocation | null;
    readonly compositeBlur: WebGLUniformLocation | null;
    readonly compositeGlow: WebGLUniformLocation | null;
    readonly compositeDark: WebGLUniformLocation | null;
}

export const createPrograms = (gl: WebGLRenderingContext): Programs | null => {
    const line = createProgram(gl, LINE_VERTEX, LINE_FRAGMENT);
    const copy = createProgram(gl, FULLSCREEN_VERTEX_SHADER, COPY_FRAGMENT);
    const blur = createProgram(gl, FULLSCREEN_VERTEX_SHADER, BLUR_FRAGMENT);
    const composite = createProgram(gl, FULLSCREEN_VERTEX_SHADER, COMPOSITE_FRAGMENT);
    if (!line || !copy || !blur || !composite) return null;
    return {
        line,
        copy,
        blur,
        composite,
        linePosEdge: gl.getAttribLocation(line, 'a_posEdge'),
        lineColor: gl.getUniformLocation(line, 'u_color'),
        copyPosition: gl.getAttribLocation(copy, 'a_position'),
        copyTexture: gl.getUniformLocation(copy, 'u_texture'),
        blurPosition: gl.getAttribLocation(blur, 'a_position'),
        blurTexture: gl.getUniformLocation(blur, 'u_texture'),
        blurResolution: gl.getUniformLocation(blur, 'u_resolution'),
        blurDirection: gl.getUniformLocation(blur, 'u_direction'),
        blurSpread: gl.getUniformLocation(blur, 'u_spread'),
        compositePosition: gl.getAttribLocation(composite, 'a_position'),
        compositeScene: gl.getUniformLocation(composite, 'u_scene'),
        compositeBlur: gl.getUniformLocation(composite, 'u_blur'),
        compositeGlow: gl.getUniformLocation(composite, 'u_glowStrength'),
        compositeDark: gl.getUniformLocation(composite, 'u_isDarkTheme'),
    };
};

export const deletePrograms = (gl: WebGLRenderingContext, programs: Programs): void => {
    gl.deleteProgram(programs.line);
    gl.deleteProgram(programs.copy);
    gl.deleteProgram(programs.blur);
    gl.deleteProgram(programs.composite);
};
