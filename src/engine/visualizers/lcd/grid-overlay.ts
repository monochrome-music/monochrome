import { createProgram, FULLSCREEN_VERTEX_SHADER, loseContext } from '../webgl';

const FRAGMENT_SHADER = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_resolution;
    uniform float u_time;

    float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
        vec2 uv = v_uv;
        float aspect = u_resolution.x / u_resolution.y;
        vec2 centered = uv - 0.5;
        mat2 skewMatrix = mat2(1.0, 0.0, 0.20, 1.0);
        vec2 skewed = skewMatrix * centered + 0.5;
        float perspT = skewed.x;
        float perspScale = mix(1.0, 0.5, perspT);
        float blurAmount = smoothstep(0.0, 0.6, abs(perspT - 0.25));
        vec2 pUV = skewed;
        pUV.y = (pUV.y - 0.5) * perspScale + 0.5;
        pUV.x *= aspect;
        float cellSize = 0.0078 * perspScale;
        vec2 gridUV = pUV / cellSize;
        vec2 gv = fract(gridUV) - 0.5;
        vec2 id = floor(gridUV);
        float d = length(gv);
        float dotRadius = 0.35;
        float sharpness = mix(0.08, 0.25, blurAmount);
        float dotEdge = smoothstep(dotRadius - sharpness, dotRadius + sharpness * 0.3, d);
        dotEdge *= 0.75 + hash(id) * 0.25;
        float grain = hash(uv * u_resolution + u_time) * 0.015;
        float alpha = clamp(dotEdge * 0.5 + grain, 0.0, 0.5);
        gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
    }
`;

export interface GridOverlay {
    render(width: number, height: number): void;
    destroy(): void;
}

const createOverlayCanvas = (): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas.style, {
        position: 'absolute',
        top: '0',
        left: '0',
        pointerEvents: 'none',
        mixBlendMode: 'multiply',
    });
    return canvas;
};

export const createGridOverlay = (host: HTMLElement): GridOverlay | null => {
    const canvas = createOverlayCanvas();
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
    const program = gl ? createProgram(gl, FULLSCREEN_VERTEX_SHADER, FRAGMENT_SHADER) : null;
    if (!gl || !program) return null;

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const resolution = gl.getUniformLocation(program, 'u_resolution');
    const time = gl.getUniformLocation(program, 'u_time');
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const startTime = performance.now();
    host.appendChild(canvas);

    return {
        render(width, height) {
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
                gl.viewport(0, 0, width, height);
            }
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform2f(resolution, width, height);
            gl.uniform1f(time, (performance.now() - startTime) / 1000);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
        destroy() {
            canvas.remove();
            loseContext(gl);
        },
    };
};
