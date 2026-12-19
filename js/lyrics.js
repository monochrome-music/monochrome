//js/lyrics.js
import { getTrackTitle, getTrackArtists, buildTrackFilename, escapeHtml } from './utils.js';
import { SVG_CLOSE, SVG_MINUS, SVG_PLUS, SVG_RESET, SVG_LANGUAGES, SVG_ELLIPSIS, SVG_SPEECH } from './icons.js';
import { sidePanelManager } from './side-panel.js';
import { disableBlurEffectsSettings, lyricsSettings } from './storage.js';

function applyBlurEffectsPreferenceToLyrics() {
    // am-lyrics renders its blur styles inside a shadow root.
    const disabled = disableBlurEffectsSettings.isEnabled();
    document.querySelectorAll('am-lyrics').forEach((element) => {
        element.toggleAttribute('no-blur', disabled);
    });
}

window.addEventListener('disable-blur-effects-changed', applyBlurEffectsPreferenceToLyrics);

let amLyricsRequested = false;
const loadAmLyrics = () => {
    if (amLyricsRequested) return;
    amLyricsRequested = true;
    const pending = Array.from(document.images).filter((img) => !img.complete && img.loading !== 'lazy');
    const settled = pending.map(
        (img) =>
            new Promise((res) => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
            })
    );
    void Promise.race([Promise.all(settled), new Promise((res) => setTimeout(res, 2500))]).then(() =>
        import('@uimaxbai/am-lyrics/am-lyrics.js').catch(console.error)
    );
};

if (document.readyState === 'complete') {
    loadAmLyrics();
} else {
    window.addEventListener('load', loadAmLyrics);
}

// Check if text contains Japanese, Chinese, or Korean characters
function containsAsianText(text) {
    if (!text) return false;
    // Japanese: Hiragana (3040-309F), Katakana (30A0-30FF), Kanji (4E00-9FFF, 3400-4DBF)
    // Chinese: CJK Unified Ideographs (4E00-9FFF, 3400-4DBF)
    // Korean: Hangul (AC00-D7AF, 1100-11FF, 3130-318F)
    const asianRegex = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;
    return asianRegex.test(text);
}

// Check if track has Asian text in title or artist names
function trackHasAsianText(track) {
    if (!track) return false;
    const title = track.title || '';
    const artist = getTrackArtists(track) || '';
    return containsAsianText(title) || containsAsianText(artist);
}

// Hiragana (3040-309F) or Katakana (30A0-30FF) = unambiguously Japanese
function containsJapaneseKana(text) {
    if (!text) return false;
    return /[\u3040-\u309F\u30A0-\u30FF]/.test(text);
}

function trackIsJapanese(track) {
    if (!track) return false;
    const title = track.title || '';
    const artist = getTrackArtists(track) || '';
    return containsJapaneseKana(title) || containsJapaneseKana(artist);
}

function cleanTrackerSearch(text) {
    if (!text) return '';
    let cleaned = text.replace(
        /[\p{Extended_Pictographic}\p{Emoji_Component}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Emoji_Modifier_Base}\p{Symbol}]/gu,
        ''
    );

    cleaned = cleaned.replace(/[\u2600-\u27BF\u2B50\u2B06\u2194\u21AA\u2934\u203C\u2049\u3030\u303D\u3297\u3299]/g, '');

    cleaned = cleaned.replace(/\[v\s*\d+\s*\]/gi, '');

    cleaned = cleaned.replace(/\s+/g, ' ');

    return cleaned.trim();
}

export class LyricsManager {
    static #instance = null;

    static get instance() {
        if (!LyricsManager.#instance) {
            throw new Error('LyricsManager is not initialized. Call LyricsManager.initialize() first.');
        }
        return LyricsManager.#instance;
    }

    /** @private */
    constructor(api) {
        this.api = api;
        this.currentLyrics = null;
        this.syncedLyrics = [];
        this.lyricsCache = new Map();
        this.componentLoaded = false;
        this.amLyricsElement = null;
        this.animationFrameId = null;
        this.currentTrackId = null;
        this.mutationObserver = null;
        this.romajiObserver = null;
        this.isRomajiMode = false;
        this.originalLyricsData = null;
        this.kuroshiroLoaded = false;
        this.kuroshiroLoading = false;
        this.romajiTextCache = new Map(); // Cache: originalText -> convertedRomaji
        this.convertedTracksCache = new Set(); // Track IDs that have been fully converted
        this.timingOffset = 0; // Offset in milliseconds (positive = delay lyrics, negative = advance lyrics)
    }

    static async initialize(api) {
        if (LyricsManager.#instance) {
            throw new Error('LyricsManager is already initialized');
        }
        return (LyricsManager.#instance = new LyricsManager(api));
    }

    // Get timing offset for current track
    getTimingOffset(trackId) {
        try {
            const key = `lyrics-offset-${trackId}`;
            const stored = localStorage.getItem(key);
            return stored ? parseInt(stored, 10) : 0;
        } catch {
            return 0;
        }
    }

    // Set timing offset for current track
    setTimingOffset(trackId, offsetMs) {
        try {
            const key = `lyrics-offset-${trackId}`;
            localStorage.setItem(key, offsetMs.toString());
        } catch (e) {
            console.warn('Failed to save lyrics timing offset:', e);
        }
    }

    // Reset timing offset for current track
    resetTimingOffset(trackId) {
        this.setTimingOffset(trackId, 0);
    }

    // Get formatted offset display string
    getOffsetDisplayString(offsetMs) {
        const sign = offsetMs >= 0 ? '+' : '';
        const seconds = Math.abs(offsetMs) / 1000;
        return `${sign}${seconds.toFixed(1)}s`;
    }

    // Load Kuroshiro from CDN (npm package uses Node.js path which doesn't work in browser)
    async loadKuroshiro() {
        if (this.kuroshiroLoaded) return true;
        if (this.kuroshiroLoading) {
            // Wait for existing load to complete
            return new Promise((resolve) => {
                const checkLoad = setInterval(() => {
                    if (!this.kuroshiroLoading) {
                        clearInterval(checkLoad);
                        resolve(this.kuroshiroLoaded);
                    }
                }, 100);
            });
        }

        this.kuroshiroLoading = true;
        try {
            // Bug on kuromoji@0.1.2 where it mangles absolute URLs
            // Using self-hosted dict files is failed, so we use CDN with monkey-patch
            // Monkey-patch XMLHttpRequest to redirect dictionary requests to CDN
            // Kuromoji uses XHR, not fetch, for loading dictionary files
            if (!window._originalXHROpen) {
                // eslint-disable-next-line @typescript-eslint/unbound-method
                window._originalXHROpen = XMLHttpRequest.prototype.open;
                XMLHttpRequest.prototype.open = function (method, url, ...rest) {
                    const urlStr = url.toString();
                    if (urlStr.includes('/dict/') && urlStr.includes('.dat.gz')) {
                        // Extract just the filename
                        const filename = urlStr.split('/').pop();
                        // Redirect to CDN
                        const cdnUrl = `https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/${filename}`;
                        return window._originalXHROpen.call(this, method, cdnUrl, ...rest);
                    }
                    return window._originalXHROpen.call(this, method, url, ...rest);
                };
            }

            // Also patch fetch just in case
            if (!window._originalFetch) {
                window._originalFetch = window.fetch;
                window.fetch = async (url, options) => {
                    const urlStr = url instanceof URL ? url.toString() : url.url;
                    if (urlStr.includes('/dict/') && urlStr.includes('.dat.gz')) {
                        const filename = urlStr.split('/').pop();
                        const cdnUrl = `https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/${filename}`;
                        console.log(`Redirecting dict fetch: ${filename} -> CDN`);
                        return window._originalFetch(cdnUrl, options);
                    }
                    return window._originalFetch(url, options);
                };
            }

            // Load Kuroshiro from CDN
            if (!window.Kuroshiro) {
                await this.loadScript('https://cdn.jsdelivr.net/npm/kuroshiro@1.2.0/dist/kuroshiro.min.js');
            }

            // Load Kuromoji analyzer from CDN
            if (!window.KuromojiAnalyzer) {
                await this.loadScript(
                    'https://cdn.jsdelivr.net/npm/kuroshiro-analyzer-kuromoji@1.1.0/dist/kuroshiro-analyzer-kuromoji.min.js'
                );
            }

            // Initialize Kuroshiro (CDN version exports as .default)
            const Kuroshiro = window.Kuroshiro.default || window.Kuroshiro;
            const KuromojiAnalyzer = window.KuromojiAnalyzer.default || window.KuromojiAnalyzer;

            this.kuroshiro = new Kuroshiro();

            // Initialize with a dummy path - our fetch interceptor will redirect to CDN
            await this.kuroshiro.init(
                new KuromojiAnalyzer({
                    dictPath: '/dict/', // This gets mangled but our interceptor fixes it
                })
            );

            this.kuroshiroLoaded = true;
            this.kuroshiroLoading = false;
            console.log('✓ Kuroshiro loaded and initialized successfully');
            return true;
        } catch (error) {
            console.error('✗ Failed to load Kuroshiro:', error);
            this.kuroshiroLoaded = false;
            this.kuroshiroLoading = false;
            return false;
        }
    }

    // Helper to load external scripts
    loadScript(src) {
        return new Promise((resolve, reject) => {
            // Check if script already exists
            if (document.querySelector(`script[src="${src}"]`)) {
                resolve();
                return;
            }
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
            document.head.appendChild(script);
        });
    }

    // Check if text contains Japanese characters
    containsJapanese(text) {
        if (!text) return false;
        // Match any Japanese character (Hiragana, Katakana, Kanji)
        return /[\u3040-\u30FF\u31F0-\u9FFF]/.test(text);
    }

    // Convert Japanese text to Romaji (including Kanji) with caching
    async convertToRomaji(text) {
        if (!text) return text;

        // Check cache first
        if (this.romajiTextCache.has(text)) {
            return this.romajiTextCache.get(text);
        }

        // Only process if text contains Asian characters
        if (!containsAsianText(text)) {
            return text;
        }

        // Make sure Kuroshiro is loaded
        if (!this.kuroshiroLoaded) {
            const success = await this.loadKuroshiro();
            if (!success) {
                console.warn('Kuroshiro not available, skipping conversion');
                return text;
            }
        }

        if (!this.kuroshiro) {
            console.warn('Kuroshiro not available, skipping conversion');
            return text;
        }

        try {
            // Convert to Romaji using Kuroshiro (handles Kanji, Hiragana, Katakana)
            const result = await this.kuroshiro.convert(text, {
                to: 'romaji',
                mode: 'spaced',
                romajiSystem: 'hepburn',
            });
            // Cache the result
            this.romajiTextCache.set(text, result);
            return result;
        } catch (error) {
            console.warn('Romaji conversion failed for text:', text.substring(0, 30), error);
            return text;
        }
    }

    // Set Romaji mode and save preference
    setRomajiMode(enabled) {
        this.isRomajiMode = enabled;
        try {
            localStorage.setItem('lyricsRomajiMode', enabled ? 'true' : 'false');
        } catch (e) {
            console.warn('Failed to save Romaji mode preference:', e);
        }
    }

    // Get saved Romaji mode preference
    getRomajiMode() {
        try {
            return localStorage.getItem('lyricsRomajiMode') === 'true';
        } catch {
            return false;
        }
    }

    async ensureComponentLoaded() {
        if (this.componentLoaded) return;
        import('@uimaxbai/am-lyrics/am-lyrics.js').catch(console.error);

        if (typeof customElements !== 'undefined') {
            await customElements.whenDefined('am-lyrics');
            this.componentLoaded = true;
        }
    }

    harvest(el) {
        const lines = el?.lyrics;
        if (!lines?.length) return null;
        const word = lines.some((l) => l.isWordSynced !== false);
        if (!word && lines.every((l) => !l.timestamp)) return null;
        const src = el.availableSources?.[el.currentSourceIndex];
        const ttml = word ? (src?.source === el.lyricsSource && src.originalTTML) || el.generateTTML?.() || null : null;
        const subtitles = (el.generateLRC?.() || '')
            .split('\n')
            .filter((l) => /^\[\d+:\d+\.\d+\]/.test(l))
            .join('\n');
        if (!ttml && !subtitles) return null;
        return { subtitles, ttml, lyricsProvider: el.lyricsSource || 'Unknown' };
    }

    async fetchWordSynced(track) {
        await this.ensureComponentLoaded();
        const run = async () => {
            const el = document.createElement('am-lyrics');
            applyLyricsQuery(el, track);
            el.setAttribute('no-auto-alternates', '');
            el.setAttribute('aria-hidden', 'true');
            el.style.cssText =
                'position:fixed;left:-10000px;top:0;width:480px;height:320px;visibility:hidden;pointer-events:none';
            document.body.appendChild(el);
            try {
                const until = Date.now() + 20000;
                await new Promise((res) => setTimeout(res, 50));
                while (
                    Date.now() < until &&
                    (el.isLoading || el.isFetchingAlternatives || (!el.lyrics && !el.hasFetchedAllProviders))
                ) {
                    await new Promise((res) => setTimeout(res, 150));
                }
                await applyProviderPriority(el);
                return this.harvest(el);
            } finally {
                el.remove();
            }
        };
        const next = (this.headless || Promise.resolve()).then(run, run);
        this.headless = next.catch(() => null);
        return next;
    }

    async fetchLyrics(trackId, track = null) {
        if (track) {
            if (this.lyricsCache.has(trackId)) {
                return this.lyricsCache.get(trackId);
            }

            const rich = await this.fetchWordSynced(track).catch((e) => {
                console.warn('Lyrics component fetch failed:', e);
                return null;
            });
            if (rich) {
                this.lyricsCache.set(trackId, rich);
                return rich;
            }

            try {
                const artist = Array.isArray(track.artists)
                    ? track.artists.map((a) => a.name || a).join(', ')
                    : track.artist?.name || '';
                const title = track.title || '';
                const album = track.album?.title || '';
                const duration = track.duration ? Math.round(track.duration) : null;

                if (!title || !artist) {
                    console.warn('Missing required fields for LRCLIB');
                    return null;
                }

                const params = new URLSearchParams({
                    track_name: title,
                    artist_name: artist,
                });

                if (album) params.append('album_name', album);
                if (duration) params.append('duration', duration.toString());

                const response = await fetch(`https://lrclib.net/api/get?${params.toString()}`);

                if (response.ok) {
                    const data = await response.json();

                    if (data.syncedLyrics) {
                        const lyricsData = {
                            subtitles: data.syncedLyrics,
                            lyricsProvider: 'LRCLIB',
                        };

                        this.lyricsCache.set(trackId, lyricsData);
                        return lyricsData;
                    }
                }
            } catch (error) {
                console.warn('LRCLIB fetch failed:', error);
            }
        }

        return null;
    }

    parseSyncedLyrics(subtitles) {
        if (!subtitles) return [];
        const lines = subtitles.split('\n').filter((line) => line.trim());
        return lines
            .map((line) => {
                const match = line.match(/\[(\d+):(\d+)\.(\d+)\]\s*(.+)/);
                if (match) {
                    const [, minutes, seconds, centiseconds, text] = match;
                    const timeInSeconds = parseInt(minutes) * 60 + parseInt(seconds) + parseInt(centiseconds) / 100;
                    return { time: timeInSeconds, text: text.trim() };
                }
                return null;
            })
            .filter(Boolean);
    }

    generateLRCContent(lyricsData, track) {
        if (!lyricsData || !lyricsData.subtitles) return null;

        const trackTitle = getTrackTitle(track);
        const trackArtist = getTrackArtists(track);

        let lrc = `[ti:${trackTitle}]\n`;
        lrc += `[ar:${trackArtist}]\n`;
        lrc += `[al:${track.album?.title || 'Unknown Album'}]\n`;
        lrc += `[by:${lyricsData.lyricsProvider || 'Unknown'}]\n`;
        lrc += '\n';
        lrc += lyricsData.subtitles;

        return lrc;
    }

    getLRC(lyricsData, track) {
        if (!lyricsData?.subtitles) return undefined;
        const lrcContent = this.generateLRCContent(lyricsData, track);
        if (!lrcContent) {
            alert('No synced lyrics available for this track');
            return;
        }

        return new File([lrcContent], buildTrackFilename(track, 'LOSSLESS').replace(/\.flac$/, '.lrc'), {
            type: 'application/octet-stream',
        });
    }

    downloadLRC(lyricsData, track) {
        const blob = this.getLRC(lyricsData, track);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = blob.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    formatTTMLTime(seconds) {
        const totalMs = Math.max(0, Math.round(seconds * 1000));
        const ms = totalMs % 1000;
        const totalSeconds = Math.floor(totalMs / 1000);
        const s = totalSeconds % 60;
        const totalMinutes = Math.floor(totalSeconds / 60);
        const m = totalMinutes % 60;
        const h = Math.floor(totalMinutes / 60);
        const pad = (n, len = 2) => String(n).padStart(len, '0');
        return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
    }

    generateTTMLContent(lyricsData, track) {
        if (lyricsData?.ttml) return lyricsData.ttml;
        if (!lyricsData || !lyricsData.subtitles) return null;
        const lines = this.parseSyncedLyrics(lyricsData.subtitles);
        if (!lines.length) return null;

        const trackTitle = getTrackTitle(track);
        const trackArtist = getTrackArtists(track);

        // Detect per-line singer prefixes ("V1:", "V2:", ...) for ttm:agent.
        const agents = new Set();
        const paras = lines.map((line, i) => {
            let text = line.text;
            let agent = '';
            const match = text.match(/^\s*V\s?(\d+)\s*[:\-–—]\s*/i);
            if (match) {
                agent = `v${parseInt(match[1], 10)}`;
                agents.add(agent);
                text = text.slice(match[0].length);
            }
            const nextBegin = i + 1 < lines.length ? lines[i + 1].time : null;
            let end = nextBegin ?? line.time + 4;
            if (Number.isFinite(track?.duration) && track.duration > line.time) {
                end = Math.min(end, track.duration);
            }
            if (!(end > line.time)) end = line.time + 1;
            return { begin: line.time, end, agent, text };
        });

        let ttml = '<?xml version="1.0" encoding="UTF-8"?>\n';
        ttml += '<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xml:lang="">\n';
        ttml += '<head>\n<metadata>\n';
        ttml += `<ttm:title>${escapeHtml(trackTitle)}</ttm:title>\n`;
        if (trackArtist) ttml += `<ttm:copyright>${escapeHtml(trackArtist)}</ttm:copyright>\n`;
        for (const agent of agents) {
            ttml += `<ttm:agent type="person" xml:id="${agent}"/>\n`;
        }
        ttml += '</metadata>\n</head>\n<body>\n<div>\n';
        for (const para of paras) {
            const agentAttr = para.agent ? ` ttm:agent="${para.agent}"` : '';
            ttml += `<p begin="${this.formatTTMLTime(para.begin)}" end="${this.formatTTMLTime(para.end)}"${agentAttr}>${escapeHtml(para.text)}</p>\n`;
        }
        ttml += '</div>\n</body>\n</tt>';
        return ttml;
    }

    getTTML(lyricsData, track) {
        const ttmlContent = this.generateTTMLContent(lyricsData, track);
        if (!ttmlContent) return undefined;

        return new File([ttmlContent], buildTrackFilename(track, 'LOSSLESS').replace(/\.flac$/, '.ttml'), {
            type: 'application/xml',
        });
    }

    downloadTTML(lyricsData, track) {
        const blob = this.getTTML(lyricsData, track);
        if (!blob) {
            alert('No synced lyrics available for this track');
            return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = blob.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    getCurrentLine(currentTime) {
        if (!this.syncedLyrics || this.syncedLyrics.length === 0) return -1;
        let currentIndex = -1;
        for (let i = 0; i < this.syncedLyrics.length; i++) {
            if (currentTime >= this.syncedLyrics[i].time) {
                currentIndex = i;
            } else {
                break;
            }
        }
        return currentIndex;
    }

    // Setup MutationObserver to convert lyrics in am-lyrics component
    async setupLyricsObserver(amLyricsElement) {
        this.stopLyricsObserver();

        if (!amLyricsElement) return;

        // Check for shadow DOM
        const observeRoot = amLyricsElement.shadowRoot || amLyricsElement;

        this.romajiObserver = new MutationObserver((mutations) => {
            // Check if any relevant mutation occurred
            const hasRelevantChange = mutations.some((mutation) => {
                if (mutation.type === 'childList') {
                    return mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0;
                }
                if (mutation.type === 'characterData') return true;
                return false;
            });

            if (!hasRelevantChange) {
                return;
            }

            // Debounce mutations
            if (this.observerTimeout) {
                clearTimeout(this.observerTimeout);
            }
            this.observerTimeout = setTimeout(async () => {
                if (amLyricsElement.getAttribute('lang') !== 'ja') {
                    const text = (amLyricsElement.shadowRoot || amLyricsElement).textContent || '';
                    if (containsJapaneseKana(text)) amLyricsElement.setAttribute('lang', 'ja');
                }
                if (this.isRomajiMode) {
                    await this.convertLyricsContent(amLyricsElement);
                }
            }, 100);
        });

        // Observe all child nodes for changes (in shadow DOM if it exists)
        // Watch for new nodes AND text content changes to catch when lyrics refresh
        this.romajiObserver.observe(observeRoot, {
            childList: true,
            subtree: true,
            characterData: true, // Watch text changes to catch lyric refreshes
            attributes: false, // Don't watch attribute changes (highlight, etc)
        });

        // Detect kana in pre-conversion text so Romaji mode doesn't strip the signal
        if (amLyricsElement.getAttribute('lang') !== 'ja') {
            const text = (amLyricsElement.shadowRoot || amLyricsElement).textContent || '';
            if (containsJapaneseKana(text)) amLyricsElement.setAttribute('lang', 'ja');
        }

        // Initial conversion if Romaji mode is enabled - single attempt, no periodic polling
        if (this.isRomajiMode) {
            await this.convertLyricsContent(amLyricsElement);
        }
    }

    // Convert lyrics content to Romaji
    async convertLyricsContent(amLyricsElement) {
        if (!amLyricsElement || !this.isRomajiMode) {
            return;
        }

        // Find the root to traverse - check for shadow DOM first
        const rootToTraverse = amLyricsElement.shadowRoot || amLyricsElement;

        // Make sure Kuroshiro is ready
        if (!this.kuroshiroLoaded) {
            const success = await this.loadKuroshiro();
            if (!success) {
                console.warn('Cannot convert lyrics - Kuroshiro load failed');
                return;
            }
        }

        // Find all text nodes in the component
        const textNodes = [];
        const walker = document.createTreeWalker(rootToTraverse, NodeFilter.SHOW_TEXT, null, false);

        let node;
        while ((node = walker.nextNode())) {
            textNodes.push(node);
        }

        // Convert Japanese text to Romaji (using async/await for Kuroshiro)
        for (const textNode of textNodes) {
            if (!textNode.parentElement) {
                continue;
            }

            const parentTag = textNode.parentElement.tagName?.toLowerCase();
            const parentClass = String(textNode.parentElement.className || '');

            // Skip elements that shouldn't be converted
            const skipTags = ['script', 'style', 'code', 'input', 'textarea', 'time'];
            if (skipTags.includes(parentTag)) {
                continue;
            }

            const originalText = textNode.textContent;

            // Skip progress indicators and timestamps (but NOT progress-text which is the actual lyrics!)
            if (
                (parentClass.includes('progress') && !parentClass.includes('progress-text')) ||
                (parentClass.includes('time') && !parentClass.includes('progress-text')) ||
                parentClass.includes('timestamp')
            ) {
                continue;
            }

            if (!originalText || originalText.trim().length === 0) {
                continue;
            }

            // Check if contains Japanese - convert if we find Japanese
            if (this.containsJapanese(originalText)) {
                const romajiText = await this.convertToRomaji(originalText);

                // Only update if conversion produced different text
                if (romajiText && romajiText !== originalText) {
                    textNode.textContent = romajiText;
                }
            }
        }

        // Mark this track as converted
        if (this.currentTrackId) {
            this.convertedTracksCache.add(this.currentTrackId);
        }
    }

    // Stop the observer
    stopLyricsObserver() {
        if (this.romajiObserver) {
            this.romajiObserver.disconnect();
            this.romajiObserver = null;
        }
        if (this.observerTimeout) {
            clearTimeout(this.observerTimeout);
            this.observerTimeout = null;
        }
    }

    // Toggle Romaji mode
    async toggleRomajiMode(amLyricsElement) {
        this.isRomajiMode = !this.isRomajiMode;
        this.setRomajiMode(this.isRomajiMode);

        if (amLyricsElement) {
            if (this.isRomajiMode) {
                // Turning ON: Setup observer and convert immediately
                await this.setupLyricsObserver(amLyricsElement);
                await this.convertLyricsContent(amLyricsElement);
            } else {
                // Turning OFF: Stop observer
                // Note: To restore original Japanese, we'd need to reload the component
                this.stopLyricsObserver();
            }
        }

        return this.isRomajiMode;
    }
}

export function openLyricsPanel(track, audioPlayer, lyricsManager, forceOpen = false) {
    const manager = lyricsManager || new LyricsManager();

    // Load Kuroshiro in background only if track has Asian text and Romaji mode is enabled
    const isRomajiMode = manager.getRomajiMode();
    if (isRomajiMode && trackHasAsianText(track) && !manager.kuroshiroLoaded && !manager.kuroshiroLoading) {
        manager.loadKuroshiro().catch((err) => {
            console.warn('Failed to load Kuroshiro for Romaji conversion:', err);
        });
    }

    // Load saved timing offset for this track
    manager.timingOffset = manager.getTimingOffset(track.id);

    const renderControls = (container) => {
        manager.isRomajiMode = manager.getRomajiMode();
        const getEl = () => sidePanelManager.panel.querySelector('am-lyrics');
        const asian = trackHasAsianText(track);

        container.innerHTML = `
            <button type="button" class="btn-icon lyrics-ctl" data-ctl="romanize" title="Romanization" aria-pressed="false">
                ${SVG_SPEECH(18)}
            </button>
            <button type="button" class="btn-icon lyrics-ctl" data-ctl="translate" title="Translate to English" aria-pressed="false">
                ${SVG_LANGUAGES(18)}
            </button>
            <div class="lyrics-more">
                <button type="button" class="btn-icon lyrics-ctl" data-ctl="more" title="More" aria-haspopup="menu" aria-expanded="false">
                    ${SVG_ELLIPSIS(18)}
                </button>
                <div class="lyrics-menu" role="menu" hidden>
                    <div class="lyrics-menu-label">Sync offset</div>
                    <div class="lyrics-menu-offset">
                        <button type="button" class="btn-icon" data-ctl="offset-minus" title="Lyrics earlier (−0.5s)">${SVG_MINUS(16)}</button>
                        <span class="lyrics-timing-display" id="lyrics-timing-display"></span>
                        <button type="button" class="btn-icon" data-ctl="offset-plus" title="Lyrics later (+0.5s)">${SVG_PLUS(16)}</button>
                        <button type="button" class="btn-icon" data-ctl="offset-reset" title="Reset offset">${SVG_RESET(14)}</button>
                    </div>
                    ${
                        asian
                            ? `<div class="lyrics-menu-sep"></div>
                    <button type="button" class="lyrics-menu-item" role="menuitemcheckbox" data-ctl="romaji">Replace Japanese with romaji<span class="lyrics-menu-check"></span></button>`
                            : ''
                    }
                    <div class="lyrics-menu-sep"></div>
                    <div class="lyrics-menu-label">Download</div>
                    <div class="lyrics-menu-row">
                        <button type="button" class="lyrics-menu-chip" data-dl="lrc">LRC</button>
                        <button type="button" class="lyrics-menu-chip" data-dl="ttml">TTML</button>
                        <button type="button" class="lyrics-menu-chip" data-dl="plain">Text</button>
                    </div>
                </div>
            </div>
            <button id="close-side-panel-btn" class="btn-icon" title="Close">
                ${SVG_CLOSE(20)}
            </button>
        `;

        const q = (sel) => container.querySelector(sel);
        const menu = q('.lyrics-menu');
        const moreBtn = q('[data-ctl="more"]');

        const sync = () => {
            const el = getEl();
            q('[data-ctl="romanize"]').setAttribute('aria-pressed', String(!!el?.showRomanization));
            q('[data-ctl="translate"]').setAttribute('aria-pressed', String(!!el?.showTranslation));
            q('#lyrics-timing-display').textContent = manager.getOffsetDisplayString(manager.timingOffset);
            q('[data-ctl="romaji"]')?.setAttribute('aria-checked', String(!!manager.isRomajiMode));
        };
        sync();
        container._lyricsSync = sync;

        const setMenu = (open) => {
            menu.hidden = !open;
            moreBtn.setAttribute('aria-expanded', String(open));
        };
        const onDocClick = (e) => {
            if (!container.isConnected) return document.removeEventListener('pointerdown', onDocClick, true);
            if (!e.target.closest('.lyrics-more')) setMenu(false);
        };
        document.addEventListener('pointerdown', onDocClick, true);
        menu.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                setMenu(false);
                moreBtn.focus();
            }
        });

        const setOffset = (ms) => {
            manager.timingOffset = ms;
            if (ms === 0) manager.resetTimingOffset(track.id);
            else manager.setTimingOffset(track.id, ms);
            sync();
        };

        container.addEventListener('click', async (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;
            const el = getEl();
            if (btn.dataset.dl) {
                if (!el?.lyrics?.length) return;
                el.downloadFormat = btn.dataset.dl;
                el.downloadLyrics();
                setMenu(false);
                return;
            }
            switch (btn.dataset.ctl) {
                case 'more':
                    setMenu(menu.hidden);
                    break;
                case 'romanize':
                case 'translate': {
                    if (!el) return;
                    const key = btn.dataset.ctl === 'romanize' ? 'Romanization' : 'Translation';
                    const p = el[`toggle${key}`]?.();
                    localStorage.setItem(`lyrics-${btn.dataset.ctl}`, el[`show${key}`] ? '1' : '0');
                    sync();
                    await p;
                    break;
                }
                case 'offset-minus':
                    setOffset(manager.timingOffset - 500);
                    break;
                case 'offset-plus':
                    setOffset(manager.timingOffset + 500);
                    break;
                case 'offset-reset':
                    setOffset(0);
                    break;
                case 'romaji':
                    if (el) await manager.toggleRomajiMode(el);
                    sync();
                    break;
            }
        });

        q('#close-side-panel-btn').addEventListener('click', () => {
            sidePanelManager.close();
            clearLyricsPanelSync(audioPlayer, sidePanelManager.panel);
        });
    };

    const renderContent = async (container) => {
        clearLyricsPanelSync(audioPlayer, sidePanelManager.panel);
        await renderLyricsComponent(container, track, audioPlayer, manager);
        if (container.lyricsCleanup) {
            sidePanelManager.panel.lyricsCleanup = container.lyricsCleanup;
            sidePanelManager.panel.lyricsManager = container.lyricsManager;
        }
    };

    sidePanelManager.open('lyrics', 'Lyrics', renderControls, renderContent, forceOpen);
}

function getLyricsHighlightColor(target) {
    if (target?.closest?.('#fullscreen-cover-overlay')) {
        return '#fff';
    }
    const isLight = getComputedStyle(document.documentElement).colorScheme === 'light';
    return isLight ? '#000' : '#fff';
}

function updateLyricsTheme() {
    document.querySelectorAll('am-lyrics').forEach((el) => {
        el.setAttribute('highlight-color', getLyricsHighlightColor(el));
    });
}

// watch for theme changes
const themeObserver = new MutationObserver(() => {
    updateLyricsTheme();
});

themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'style'],
});

function applyFullscreenLyricsShadowTweaks(amLyrics, container) {
    if (!amLyrics || container?.id !== 'fullscreen-lyrics-content') return;

    const injectStyle = () => {
        const root = amLyrics.shadowRoot;
        if (!root) return false;

        let styleEl = root.getElementById('monochrome-fullscreen-lyrics-tweaks');
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'monochrome-fullscreen-lyrics-tweaks';
            root.appendChild(styleEl);
        }

        styleEl.textContent = `
            .lyrics-container {
                scrollbar-width: none !important;
                -ms-overflow-style: none !important;
            }

            .lyrics-container::-webkit-scrollbar {
                width: 0 !important;
                height: 0 !important;
                display: none !important;
                background: transparent !important;
            }

            .lyrics-line {
                transform-origin: left center;
                transition:
                    opacity 0.42s ease,
                    transform 0.55s cubic-bezier(0.22, 1, 0.36, 1) var(--lyrics-line-delay, 0ms),
                    filter 0.48s cubic-bezier(0.22, 1, 0.36, 1) !important;
            }

            .lyrics-line:not(.active):not(.pre-active) {
                opacity: 0.44;
            }
            .lyrics-line-container {
                transition:
                    transform 0.72s cubic-bezier(0.22, 1, 0.36, 1),
                    background-color 0.3s ease,
                    color 0.3s ease !important;
            }

            .lyrics-line.active .lyrics-line-container,
            .lyrics-line.pre-active .lyrics-line-container {
                transition:
                    transform 0.56s cubic-bezier(0.22, 1, 0.36, 1),
                    background-color 0.22s ease,
                    color 0.22s ease !important;
            }

            .lyrics-line.active .lyrics-line-container {
                transform: scale(1.015);
            }
        `;

        return true;
    };

    if (injectStyle()) return;

    let attempts = 0;
    const maxAttempts = 24;
    const tryInject = () => {
        if (injectStyle()) return;
        attempts += 1;
        if (attempts < maxAttempts) {
            requestAnimationFrame(tryInject);
        }
    };

    requestAnimationFrame(tryInject);
}

function hideBuiltInLyricsToolbar(amLyrics) {
    const inject = () => {
        const root = amLyrics.shadowRoot;
        if (!root) return false;
        if (!root.getElementById('monochrome-hide-lyrics-header')) {
            const style = document.createElement('style');
            style.id = 'monochrome-hide-lyrics-header';
            style.textContent = '.lyrics-header { display: none !important; }';
            root.appendChild(style);
        }
        return true;
    };
    let tries = 0;
    const tick = () => !inject() && ++tries < 60 && requestAnimationFrame(tick);
    tick();
}

function applySavedLyricsToggles(amLyrics) {
    const wants = {
        Romanization: localStorage.getItem('lyrics-romanize') === '1',
        Translation: localStorage.getItem('lyrics-translate') === '1',
    };
    if (!wants.Romanization && !wants.Translation) return;
    let tries = 0;
    const timer = setInterval(() => {
        if (!amLyrics.isConnected || ++tries > 60) return clearInterval(timer);
        if (!amLyrics.lyrics?.length || amLyrics.isLoading) return;
        clearInterval(timer);
        for (const key of ['Romanization', 'Translation']) {
            if (wants[key] && !amLyrics[`show${key}`]) void amLyrics[`toggle${key}`]?.();
        }
        sidePanelManager.controlsElement?._lyricsSync?.();
    }, 250);
}

export async function applyProviderPriority(el) {
    if (!lyricsSettings.isProviderOrderCustom() || !el?.lyrics?.length) return false;
    const run = el.fetchAbortController;
    if (!el.hasFetchedAllProviders) await el.discoverAlternativeSources?.().catch(() => {});
    if (!el.isConnected || el.fetchAbortController !== run) return false;
    const order = lyricsSettings.getProviderOrder();
    const sync = lyricsSettings.preferBestSync();
    const prio = (s) => {
        const i = order.indexOf(lyricsSettings.providerKey(s.source));
        return i < 0 ? order.length : i;
    };
    const timing = (s) => el.constructor.getTimingRank?.(s.lines) ?? 1;
    const score = (s) => (sync ? [timing(s), s.byModel ? 1 : 0, prio(s)] : [prio(s), timing(s), s.byModel ? 1 : 0]);
    const less = (a, b) => {
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
        return false;
    };
    let best = -1;
    let bestScore = null;
    (el.availableSources || []).forEach((s, i) => {
        if (!s?.lines?.length) return;
        const sc = score(s);
        if (best < 0 || less(sc, bestScore)) {
            best = i;
            bestScore = sc;
        }
    });
    if (best < 0 || best === el.currentSourceIndex) return false;
    await el.applySourceAtIndex(best);
    return true;
}

function applyLyricsQuery(el, track) {
    const title = getTrackTitle(track);
    const artist = getTrackArtists(track);
    const album = track.album?.title;
    const durationMs = track.duration ? Math.round(track.duration * 1000) : undefined;
    const isrc = (track.isrc || track.mediaMetadata?.isrc || track.audioQuality?.isrc || '').trim();
    const isTracker = track.isTracker || (track.id && String(track.id).startsWith('tracker-'));
    const queryTitle = isTracker ? cleanTrackerSearch(title) : title;
    const queryArtist = isTracker ? cleanTrackerSearch(artist) : artist;
    el.setAttribute('song-title', queryTitle);
    el.setAttribute('song-artist', queryArtist);
    if (album) el.setAttribute('song-album', album);
    if (durationMs) el.setAttribute('song-duration', durationMs);
    el.setAttribute('query', `${queryTitle} ${queryArtist}`.trim());
    if (isrc) el.setAttribute('isrc', isrc);
}

async function renderLyricsComponent(container, track, audioPlayer, lyricsManager) {
    container.innerHTML = '<div class="lyrics-loading">Loading lyrics...</div>';

    try {
        await lyricsManager.ensureComponentLoaded();

        // Set initial Romaji mode
        lyricsManager.isRomajiMode = lyricsManager.getRomajiMode();
        lyricsManager.currentTrackId = track.id;

        container.innerHTML = '';
        const amLyrics = document.createElement('am-lyrics');
        applyLyricsQuery(amLyrics, track);

        amLyrics.setAttribute('highlight-color', getLyricsHighlightColor(container));
        amLyrics.setAttribute('hover-background-color', 'color-mix(in srgb, var(--primary) 16%, transparent)');
        amLyrics.setAttribute('autoscroll', '');
        amLyrics.setAttribute('interpolate', '');
        amLyrics.toggleAttribute('no-blur', disableBlurEffectsSettings.isEnabled());
        if (trackIsJapanese(track)) amLyrics.setAttribute('lang', 'ja');
        amLyrics.style.height = '100%';
        amLyrics.style.width = '100%';

        container.appendChild(amLyrics);
        applyFullscreenLyricsShadowTweaks(amLyrics, container);
        hideBuiltInLyricsToolbar(amLyrics);
        applySavedLyricsToggles(amLyrics);

        lyricsManager.setupLyricsObserver(amLyrics);

        // If Romaji mode is enabled and track has Asian text, ensure Kuroshiro is ready
        if (lyricsManager.isRomajiMode && trackHasAsianText(track) && !lyricsManager.kuroshiroLoaded) {
            await lyricsManager.loadKuroshiro();
        }


        // Wait for lyrics to appear, then do an immediate conversion
        const waitForLyrics = () => {
            return new Promise((resolve) => {
                // Check if lyrics are already loaded
                const checkForLyrics = () => {
                    const hasLyrics =
                        amLyrics.querySelector(".lyric-line, [class*='lyric']") ||
                        (amLyrics.shadowRoot && amLyrics.shadowRoot.querySelector("[class*='lyric']")) ||
                        (amLyrics.textContent && amLyrics.textContent.length > 50);
                    return hasLyrics;
                };

                if (checkForLyrics()) {
                    resolve();
                    return;
                }

                // Check more frequently (200ms) for faster response
                let attempts = 0;
                const maxAttempts = 25; // 5 seconds max
                const interval = setInterval(() => {
                    attempts++;
                    if (checkForLyrics() || attempts >= maxAttempts) {
                        clearInterval(interval);
                        resolve();
                    }
                }, 200);
            });
        };

        await waitForLyrics();
        const harvested = lyricsManager.harvest(amLyrics);
        if (harvested) lyricsManager.lyricsCache.set(track.id, harvested);
        applyProviderPriority(amLyrics)
            .then((changed) => {
                if (!changed) return;
                const h = lyricsManager.harvest(amLyrics);
                if (h) lyricsManager.lyricsCache.set(track.id, h);
                if (lyricsManager.isRomajiMode) lyricsManager.convertLyricsContent(amLyrics);
            })
            .catch(() => {});

        // Convert immediately after lyrics detected
        if (lyricsManager.isRomajiMode) {
            await lyricsManager.convertLyricsContent(amLyrics);
            // One retry after 500ms in case more lyrics load
            setTimeout(() => lyricsManager.convertLyricsContent(amLyrics), 500);
        }

        const cleanup = setupSync(audioPlayer, amLyrics, lyricsManager);

        // Attach cleanup to container for easy access
        container.lyricsCleanup = cleanup;
        container.lyricsManager = lyricsManager;

        return amLyrics;
    } catch (error) {
        console.error('Failed to load lyrics:', error);
        container.innerHTML = '<div class="lyrics-error">Failed to load lyrics</div>';
        return null;
    }
}

function setupSync(audioPlayer, amLyrics, lyricsManager) {
    let baseTimeMs = 0;
    let lastTimestamp = performance.now();
    let animationFrameId = null;

    // Get timing offset from lyrics manager (in milliseconds)
    const getTimingOffset = () => {
        return lyricsManager?.timingOffset || 0;
    };

    const updateTime = () => {
        const currentMs = audioPlayer.currentTime * 1000;
        baseTimeMs = currentMs;
        lastTimestamp = performance.now();
        // Apply timing offset: positive offset delays lyrics, negative advances them
        amLyrics.currentTime = currentMs - getTimingOffset();
    };

    const tick = () => {
        if (!audioPlayer.paused) {
            const now = performance.now();
            const elapsed = now - lastTimestamp;
            const nextMs = baseTimeMs + elapsed;
            // Apply timing offset: positive offset delays lyrics, negative advances them
            amLyrics.currentTime = nextMs - getTimingOffset();
            animationFrameId = requestAnimationFrame(tick);
        }
    };

    const onPlay = () => {
        baseTimeMs = audioPlayer.currentTime * 1000;
        lastTimestamp = performance.now();
        tick();
    };

    const onPause = () => {
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
    };

    const onLineClick = (e) => {
        if (e.detail && e.detail.timestamp !== undefined) {
            const seekRequest = new CustomEvent('exact-seek-request', {
                cancelable: true,
                detail: { time: e.detail.timestamp / 1000, resume: true },
            });
            if (audioPlayer.dispatchEvent(seekRequest)) {
                audioPlayer.currentTime = e.detail.timestamp / 1000;
                audioPlayer.play();
            }
        }
    };

    audioPlayer.addEventListener('timeupdate', updateTime);
    audioPlayer.addEventListener('play', onPlay);
    audioPlayer.addEventListener('pause', onPause);
    audioPlayer.addEventListener('seeked', updateTime);
    amLyrics.addEventListener('line-click', onLineClick);

    if (!audioPlayer.paused) {
        tick();
    }

    return () => {
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
        }
        audioPlayer.removeEventListener('timeupdate', updateTime);
        audioPlayer.removeEventListener('play', onPlay);
        audioPlayer.removeEventListener('pause', onPause);
        audioPlayer.removeEventListener('seeked', updateTime);
        amLyrics.removeEventListener('line-click', onLineClick);
    };
}

export async function renderLyricsInFullscreen(track, audioPlayer, lyricsManager, container) {
    return renderLyricsComponent(container, track, audioPlayer, lyricsManager);
}

export function clearFullscreenLyricsSync(container) {
    if (container && container.lyricsCleanup) {
        container.lyricsCleanup();
        container.lyricsCleanup = null;
    }
    if (container && container.lyricsManager) {
        container.lyricsManager.stopLyricsObserver();
    }
}

export function clearLyricsPanelSync(_audioPlayer, panel) {
    if (panel && panel.lyricsCleanup) {
        panel.lyricsCleanup();
        panel.lyricsCleanup = null;
    }
    if (panel && panel.lyricsManager) {
        panel.lyricsManager.stopLyricsObserver();
    }
}
