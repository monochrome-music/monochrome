interface RenderTarget {
    readonly framebuffer: WebGLFramebuffer | null;
    readonly texture: WebGLTexture | null;
}

export interface RenderTargets {
    readonly scene: RenderTarget;
    readonly blurA: RenderTarget;
    readonly blurB: RenderTarget;
}

export const halfSize = (value: number): number => Math.max(1, value >> 1);

const allocate = (gl: WebGLRenderingContext, texture: WebGLTexture | null, width: number, height: number): void => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
};

const createTarget = (gl: WebGLRenderingContext, width: number, height: number): RenderTarget => {
    const framebuffer = gl.createFramebuffer();
    const texture = gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    allocate(gl, texture, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { framebuffer, texture };
};

export const createTargets = (gl: WebGLRenderingContext, width: number, height: number): RenderTargets => {
    const targets = {
        scene: createTarget(gl, width, height),
        blurA: createTarget(gl, halfSize(width), halfSize(height)),
        blurB: createTarget(gl, halfSize(width), halfSize(height)),
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return targets;
};

export const resizeTargets = (gl: WebGLRenderingContext, targets: RenderTargets, width: number, height: number) => {
    allocate(gl, targets.scene.texture, width, height);
    allocate(gl, targets.blurA.texture, halfSize(width), halfSize(height));
    allocate(gl, targets.blurB.texture, halfSize(width), halfSize(height));
};

export const deleteTargets = (gl: WebGLRenderingContext, targets: RenderTargets): void => {
    for (const target of [targets.scene, targets.blurA, targets.blurB]) {
        gl.deleteFramebuffer(target.framebuffer);
        gl.deleteTexture(target.texture);
    }
};
