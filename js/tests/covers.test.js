import { describe, it, expect, beforeAll } from 'vitest';
import { installCoverRecovery, COVER_PLACEHOLDER } from '../covers.js';

const PIXEL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const until = async (fn, ms = 8000) => {
    const end = Date.now() + ms;
    while (!fn()) {
        if (Date.now() > end) throw new Error('timed out');
        await new Promise((r) => setTimeout(r, 50));
    }
};

describe('cover recovery', () => {
    beforeAll(() => installCoverRecovery());

    it('retries a failed cover before falling back, then recovers on wake', async () => {
        const bad = 'http://127.0.0.1:9/cover.jpg';
        let errors = 0;
        const img = document.createElement('img');
        img.className = 'cover';
        img.addEventListener('error', () => errors++);
        img.src = bad;
        document.body.appendChild(img);

        await until(() => img.getAttribute('src') === COVER_PLACEHOLDER);
        expect(errors).toBe(3);
        expect(img.dataset.coverSrc).toBe(bad);
        expect(img.classList.contains('cover-missing')).toBe(true);

        img.dataset.coverSrc = PIXEL;
        window.dispatchEvent(new Event('online'));
        await until(() => !img.classList.contains('cover-missing'));
        expect(img.getAttribute('src')).toBe(PIXEL);
        expect(img.dataset.coverSrc).toBeUndefined();
        img.remove();
    }, 15000);
});
