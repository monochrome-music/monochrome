import { fetchHeadphoneData, fetchAutoEqIndex, searchHeadphones } from '../../autoeq-importer.js';
import { equalizerSettings } from '../../storage.js';
import { escapeHtml, formatCount } from '../../utils.js';

let _autoeqIndex = [];

/** Search and browse headphone measurements. */
export function setupHeadphoneDatabase(eq) {
    /**
     * Load a headphone measurement entry
     */
    eq.loadHeadphoneEntry = async (entry) => {
        eq.setAutoEQStatus('Loading Measurement…', '');
        try {
            const data = await fetchHeadphoneData(entry);
            eq.autoeqSelectedMeasurement = data;
            eq.autoeqSelectedEntry = entry;

            if (eq.autoeqHeadphoneSelect) {
                let opt = eq.autoeqHeadphoneSelect.querySelector(`option[value="${entry.name}"]`);
                if (!opt) {
                    opt = document.createElement('option');
                    opt.value = entry.name;
                    opt.textContent = entry.name;
                    eq.autoeqHeadphoneSelect.appendChild(opt);
                }
                eq.autoeqHeadphoneSelect.value = entry.name;
            }

            if (eq.autoeqTargetSelect && entry.type === 'in-ear') {
                eq.autoeqTargetSelect.value = 'harman_ie_2019';
            }

            if (eq.autoeqRunBtn) eq.autoeqRunBtn.disabled = false;
            eq.drawAutoEQGraph();
            eq.setAutoEQStatus(`Loaded ${data.length} Points for ${entry.name}`, 'success');

            // Persist for reload
            equalizerSettings.setLastHeadphone(entry, data);
        } catch (err) {
            eq.setAutoEQStatus(`Could Not Load This Measurement: ${err.message}`, 'error');
        }
    };

    /**
     * Render database list with expandable headphone groups
     */
    const renderDatabaseResults = (entries, append = false) => {
        if (!eq.autoeqDatabaseList) return;
        if (!append) eq.autoeqDatabaseList.innerHTML = '';

        if (entries.length === 0 && !append) {
            eq.autoeqDatabaseList.innerHTML = '<p class="empty-state-text">No Results Found</p>';
            return;
        }

        // Group by base model name (strip source suffix like "(crinacle)")
        const modelMap = new Map();
        entries.forEach((entry) => {
            const baseName = entry.name.replace(/\s*\([^)]*\)\s*$/, '').trim() || entry.name;
            if (!modelMap.has(baseName)) {
                modelMap.set(baseName, []);
            }
            modelMap.get(baseName).push(entry);
        });

        modelMap.forEach(async (variants, name) => {
            const wrapper = document.createElement('div');
            const rawFirstChar = name[0]?.toUpperCase() || '#';
            const firstLetter = /^[A-Z]$/.test(rawFirstChar) ? rawFirstChar : '#';
            wrapper.dataset.letter = firstLetter;

            const item = document.createElement('div');
            item.className = 'autoeq-db-item';
            item.dataset.name = name;

            item.innerHTML = `
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
                <div class="autoeq-db-item-info">
                    <span class="autoeq-db-item-name">${escapeHtml(String(name))}</span>
                    <span class="autoeq-db-item-meta">${formatCount(variants.length, 'Profile')}</span>
                </div>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="autoeq-db-item-chevron"><path d="m9 18 6-6-6-6"/></svg>
            `;

            wrapper.appendChild(item);

            // Sub-list for multiple profiles
            if (variants.length > 1) {
                const subList = document.createElement('div');
                subList.className = 'autoeq-db-sub-list';

                for (const entry of variants) {
                    const subItem = document.createElement('div');
                    subItem.className = 'autoeq-db-sub-item';
                    // Extract source from parentheses
                    const sourceMatch = await entry.name.match(/\(([^)]+)\)\s*$/);
                    const source = sourceMatch ? sourceMatch[1] : entry.type;
                    subItem.innerHTML = `<span>${escapeHtml(String(entry.name || ''))}</span><span class="sub-source">${escapeHtml(String(source || ''))}</span>`;
                    subItem.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        await eq.loadHeadphoneEntry(entry);
                    });
                    subList.appendChild(subItem);
                }

                wrapper.appendChild(subList);

                item.addEventListener('click', () => {
                    item.classList.toggle('expanded');
                    subList.classList.toggle('visible');
                });
            } else {
                // Single profile - load directly
                item.addEventListener('click', () => eq.loadHeadphoneEntry(variants[0]));
            }

            eq.autoeqDatabaseList.appendChild(wrapper);
        });
    };

    /**
     * Render the A-Z alphabet index
     */
    const renderAlphaIndex = () => {
        const alphaContainer = document.getElementById('autoeq-alpha-index');
        if (!alphaContainer) return;
        alphaContainer.innerHTML = '';

        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
        letters.forEach((letter) => {
            const btn = document.createElement('button');
            btn.textContent = letter;
            btn.addEventListener('click', () => {
                // Find the index of the first entry starting with this letter
                const targetIdx = _dbFilteredEntries.findIndex((e) => {
                    const first = e.name[0].toUpperCase();
                    return letter === '#' ? !/[A-Z]/.test(first) : first === letter;
                });

                if (targetIdx < 0) return; // No entries for this letter

                // Render all entries up to and past the target so the DOM element exists
                while (_dbRenderedCount <= targetIdx + DB_BATCH_SIZE && _dbRenderedCount < _dbFilteredEntries.length) {
                    renderNextDatabaseBatch();
                }

                // Now find and scroll to the element
                requestAnimationFrame(() => {
                    const target = eq.autoeqDatabaseList?.querySelector(`[data-letter="${letter}"]`);
                    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
            });
            alphaContainer.appendChild(btn);
        });
    };

    /**
     * Load and display the full headphone database
     */
    // Lazy-loading state for database list
    let _dbFilteredEntries = [];
    let _dbRenderedCount = 0;
    const DB_BATCH_SIZE = 80;

    const renderNextDatabaseBatch = () => {
        if (_dbRenderedCount >= _dbFilteredEntries.length) return;
        const end = Math.min(_dbRenderedCount + DB_BATCH_SIZE, _dbFilteredEntries.length);
        const batch = _dbFilteredEntries.slice(_dbRenderedCount, end);
        renderDatabaseResults(batch, true); // append mode
        _dbRenderedCount = end;
    };

    const resetDatabaseList = (entries) => {
        _dbFilteredEntries = entries;
        _dbRenderedCount = 0;
        if (eq.autoeqDatabaseList) eq.autoeqDatabaseList.innerHTML = '';
        renderNextDatabaseBatch();
    };

    // Infinite scroll on database list
    if (eq.autoeqDatabaseList) {
        eq.autoeqDatabaseList.addEventListener('scroll', () => {
            const el = eq.autoeqDatabaseList;
            if (el.scrollTop + el.clientHeight >= el.scrollHeight - 60) {
                renderNextDatabaseBatch();
            }
        });
    }

    eq.loadFullDatabase = async () => {
        if (_autoeqIndex.length === 0) {
            eq.setAutoEQStatus('Loading Headphone Database…', '');
            try {
                _autoeqIndex = await fetchAutoEqIndex();
                eq.setAutoEQStatus(`Loaded ${_autoeqIndex.length} Headphones`, 'success');
            } catch {
                eq.setAutoEQStatus(
                    'Could Not Load the Headphone Database. Check Your Connection and Try Again.',
                    'error'
                );
                return;
            }
        }
        if (eq.autoeqDatabaseCount) eq.autoeqDatabaseCount.textContent = `${_autoeqIndex.length} Models`;
        resetDatabaseList(_autoeqIndex);
        renderAlphaIndex();
    };

    // Search input with debounce
    {
        const searchEl = document.getElementById('autoeq-headphone-search');

        if (searchEl && !searchEl._autoeqBound) {
            searchEl._autoeqBound = true;
            let timer = null;

            const doSearch = async () => {
                const query = searchEl.value.trim();
                if (!query) {
                    resetDatabaseList(_autoeqIndex);
                    return;
                }

                if (_autoeqIndex.length === 0) await eq.loadFullDatabase();

                const results = searchHeadphones(query, _autoeqIndex, 'all', 500);
                resetDatabaseList(results);
            };

            searchEl.addEventListener('input', () => {
                clearTimeout(timer);
                timer = setTimeout(doSearch, 300);
            });
        }
    }
}
