// The lens of the Liquid Glass look. Each floating bar gets an SVG filter that bends the page along its edge.
// Only Chromium applies SVG filters to what is behind an element. Other browsers keep the blur from looks.css.
import { isChrome, isIos } from './platform-detection.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LENS_SELECTOR = '.app-topbar, .now-playing-bar, .mobile-bottom-nav, .side-panel';
const BEZEL = 22;
const STRENGTH = 44;

/**
 * Draws a displacement map: grey in the middle, and pushing towards the centre near the edge.
 * Red moves pixels sideways and green moves them up or down, with 128 as no movement.
 *
 * @returns {ImageData}
 */
export function createLensMap(width, height, radius, bezel = BEZEL) {
    const map = new ImageData(width, height);
    const corner = Math.min(Math.max(radius, 1), width / 2, height / 2);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            // Vector from the nearest point of the inner rectangle whose outline is the rounded edge
            const px = x + 0.5 - width / 2;
            const py = y + 0.5 - height / 2;
            const qx = Math.abs(px) - (width / 2 - corner);
            const qy = Math.abs(py) - (height / 2 - corner);
            const isCorner = qx > 0 && qy > 0;
            const length = isCorner ? Math.hypot(qx, qy) : Math.max(qx, qy);
            const depth = corner - length;
            const pull = depth < 0 || depth > bezel ? 0 : (1 - depth / bezel) ** 2;
            const nx = isCorner ? qx / length : qx > qy ? 1 : 0;
            const ny = isCorner ? qy / length : qx > qy ? 0 : 1;
            const at = (y * width + x) * 4;
            map.data[at] = 128 - Math.sign(px) * nx * pull * 127;
            map.data[at + 1] = 128 - Math.sign(py) * ny * pull * 127;
            map.data[at + 2] = 128;
            map.data[at + 3] = 255;
        }
    }
    return map;
}

const createSvgNode = (name, attributes, children = []) => {
    const node = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    node.append(...children);
    return node;
};

let observer = null;
let definitions = null;

function updateLens(element, index) {
    const width = Math.round(element.offsetWidth);
    const height = Math.round(element.offsetHeight);
    if (width < 2 || height < 2) return;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
    canvas.getContext('2d').putImageData(createLensMap(width, height, radius), 0, 0);

    const id = `liquid-glass-lens-${index}`;
    const size = { x: 0, y: 0, width, height };
    document.getElementById(id)?.remove();
    definitions.append(
        createSvgNode('filter', { id, ...size, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, [
            createSvgNode('feImage', { href: canvas.toDataURL(), ...size, result: 'map' }),
            createSvgNode('feDisplacementMap', {
                in: 'SourceGraphic',
                in2: 'map',
                scale: STRENGTH,
                xChannelSelector: 'R',
                yChannelSelector: 'G',
            }),
        ])
    );
    element.style.setProperty('--glass-refraction', `url(#${id})`);
}

/** Turns the lenses on or off. Safe to call again when the shape of the bars changes. */
export function setLiquidGlassLenses(isEnabled) {
    observer?.disconnect();
    observer = null;
    definitions?.remove();
    definitions = null;
    const elements = [...document.querySelectorAll(LENS_SELECTOR)];
    elements.forEach((element) => element.style.removeProperty('--glass-refraction'));
    if (!isEnabled || !isChrome || isIos) return;

    definitions = createSvgNode('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' });
    document.body.append(definitions);
    let timer;
    const pending = new Set();
    observer = new ResizeObserver((entries) => {
        entries.forEach(({ target }) => pending.add(target));
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (definitions) pending.forEach((element) => updateLens(element, elements.indexOf(element)));
            pending.clear();
        }, 120);
    });
    elements.forEach((element) => observer.observe(element));
}
