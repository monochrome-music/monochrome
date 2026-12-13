(() => {
    const READ_AHEAD = 16 * 1024 * 1024;
    const MAX_SEGMENTS = 4;
    const MAX_TOTAL_BYTES = 384 * 1024 * 1024;
    const MAX_FILE_BYTES = 300 * 1024 * 1024;
    const SEEK_REUSE_WINDOW = 2 * 1024 * 1024;
    const SERVE_CHUNK = 256 * 1024;
    const RESUME_DELAYS = [300, 700, 1500, 3000, 5000, 8000];

    const ua = self.navigator?.userAgent || '';
    const isSafari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(ua);
    if (isSafari) return;

    const segments = new Set();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    const parseRange = (header) => {
        const m = /^bytes=(\d+)-(\d*)$/.exec(header || '');
        if (!m) return null;
        return { start: Number(m[1]), end: m[2] ? Number(m[2]) : null };
    };

    const parseContentRange = (header) => {
        const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(header || '');
        if (!m) return null;
        return { start: Number(m[1]), total: m[3] === '*' ? null : Number(m[3]) };
    };

    const wake = (list) => list.splice(0).forEach((r) => r());

    const segEnd = (seg) => seg.start + seg.size;

    function evict(except) {
        const byAge = [...segments].sort((a, b) => a.lastUse - b.lastUse);
        let bytes = byAge.reduce((n, s) => n + s.size, 0);
        for (const seg of byAge) {
            if (segments.size <= MAX_SEGMENTS && bytes <= MAX_TOTAL_BYTES) break;
            if (seg === except || seg.consumers > 0) continue;
            drop(seg);
            bytes -= seg.size;
        }
    }

    function drop(seg) {
        seg.aborted = true;
        seg.ctrl.abort();
        segments.delete(seg);
        seg.chunks = [];
        wake(seg.dataWaiters);
        wake(seg.needWaiters);
    }

    function read(seg, pos, max) {
        const { chunks } = seg;
        let lo = 0;
        let hi = chunks.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (chunks[mid].off <= pos) lo = mid;
            else hi = mid - 1;
        }
        const c = chunks[lo];
        const from = pos - c.off;
        return c.data.subarray(from, Math.min(c.data.length, from + max));
    }

    async function pump(seg, reader) {
        let failures = 0;
        while (!seg.aborted) {
            if (!reader) {
                try {
                    const res = await fetch(seg.url, {
                        headers: { Range: `bytes=${segEnd(seg)}-` },
                        signal: seg.ctrl.signal,
                        mode: seg.mode,
                        credentials: seg.credentials,
                    });
                    const cr = parseContentRange(res.headers.get('Content-Range'));
                    if (res.status !== 206 || !cr || cr.start !== segEnd(seg)) {
                        res.body?.cancel().catch(() => {});
                        throw Object.assign(new Error(`resume failed: HTTP ${res.status}`), { fatal: true });
                    }
                    reader = res.body.getReader();
                } catch (e) {
                    if (seg.aborted) return;
                    if (e.fatal || failures >= RESUME_DELAYS.length) return fail(seg, e);
                    await sleep(RESUME_DELAYS[failures++]);
                    continue;
                }
            }

            while (!seg.aborted && segEnd(seg) - seg.served > READ_AHEAD) {
                await new Promise((r) => seg.needWaiters.push(r));
            }
            if (seg.aborted) return reader.cancel().catch(() => {});

            try {
                const { done, value } = await reader.read();
                if (done) {
                    if (seg.total != null && segEnd(seg) < seg.total) {
                        reader = null;
                        continue;
                    }
                    seg.done = true;
                    wake(seg.dataWaiters);
                    return;
                }
                seg.chunks.push({ off: segEnd(seg), data: value });
                seg.size += value.length;
                failures = 0;
                wake(seg.dataWaiters);
            } catch (e) {
                if (seg.aborted) return;
                reader = null;
                if (failures >= RESUME_DELAYS.length) return fail(seg, e);
                await sleep(RESUME_DELAYS[failures++]);
            }
        }
    }

    function fail(seg, err) {
        seg.error = err || new Error('stream failed');
        wake(seg.dataWaiters);
        segments.delete(seg);
    }

    function respondFrom(seg, start, end, contentType) {
        const last = seg.total != null ? Math.min(end ?? seg.total - 1, seg.total - 1) : end;
        let pos = start;
        seg.consumers++;
        let released = false;
        const release = () => {
            if (released) return;
            released = true;
            seg.consumers--;
        };
        const body = new ReadableStream(
            {
                async pull(controller) {
                    for (;;) {
                        if (last != null && pos > last) {
                            release();
                            return controller.close();
                        }
                        if (pos < segEnd(seg) && pos >= seg.start && seg.chunks.length) {
                            const max = Math.min(SERVE_CHUNK, last != null ? last - pos + 1 : SERVE_CHUNK);
                            const bytes = read(seg, pos, max);
                            pos += bytes.length;
                            seg.lastUse = Date.now();
                            if (pos > seg.served) {
                                seg.served = pos;
                                wake(seg.needWaiters);
                            }
                            return controller.enqueue(bytes.slice());
                        }
                        if (seg.error || seg.aborted) {
                            release();
                            return controller.error(seg.error || new Error('aborted'));
                        }
                        if (seg.done) {
                            release();
                            return controller.close();
                        }
                        if (pos > seg.served) {
                            seg.served = pos;
                            wake(seg.needWaiters);
                        }
                        await new Promise((r) => seg.dataWaiters.push(r));
                    }
                },
                cancel: release,
            },
            { highWaterMark: 0 }
        );

        const headers = new Headers({ 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
        if (contentType) headers.set('Content-Type', contentType);
        if (seg.total != null) {
            headers.set('Content-Range', `bytes ${start}-${last}/${seg.total}`);
            headers.set('Content-Length', String(last - start + 1));
        }
        return new Response(body, { status: 206, statusText: 'Partial Content', headers });
    }

    async function handle(request) {
        const range = parseRange(request.headers.get('Range'));
        const url = request.url;
        const now = Date.now();

        for (const seg of segments) {
            if (seg.url !== url || seg.error || seg.aborted) continue;
            if (range.start >= seg.start && range.start <= segEnd(seg) + SEEK_REUSE_WINDOW) {
                if (seg.total != null && range.start >= seg.total) break;
                seg.lastUse = now;
                return respondFrom(seg, range.start, range.end, seg.contentType);
            }
        }

        const ctrl = new AbortController();
        const res = await fetch(url, {
            headers: { Range: `bytes=${range.start}-` },
            signal: ctrl.signal,
            mode: request.mode === 'no-cors' ? 'same-origin' : 'cors',
            credentials: request.credentials,
        });
        const cr = parseContentRange(res.headers.get('Content-Range'));
        const okRange = res.status === 206 && cr && cr.start === range.start;
        const tooBig = cr?.total != null && cr.total > MAX_FILE_BYTES;
        if (!okRange || tooBig || !res.body) {
            if (!okRange || range.end == null) return res;
            res.body?.cancel().catch(() => {});
            return fetch(request);
        }

        const seg = {
            url,
            mode: request.mode === 'no-cors' ? 'same-origin' : 'cors',
            credentials: request.credentials,
            ctrl,
            start: range.start,
            size: 0,
            served: range.start,
            total: cr.total,
            contentType: res.headers.get('Content-Type'),
            chunks: [],
            done: false,
            error: null,
            aborted: false,
            consumers: 0,
            lastUse: now,
            dataWaiters: [],
            needWaiters: [],
        };
        segments.add(seg);
        evict(seg);
        void pump(seg, res.body.getReader());
        return respondFrom(seg, range.start, range.end, seg.contentType);
    }

    self.addEventListener('fetch', (event) => {
        const { request } = event;
        if (request.method !== 'GET' || request.destination !== 'audio') return;
        if (!/^https?:/.test(request.url)) return;
        if (!parseRange(request.headers.get('Range'))) return;
        const sameOrigin = new URL(request.url).origin === self.location.origin;
        if (request.mode === 'no-cors' && !sameOrigin) return;
        event.respondWith(handle(request).catch(() => fetch(request)));
    });
})();
