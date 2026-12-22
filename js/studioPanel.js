import { SVG_CLOSE, SVG_SKIP_BACK_TIME, SVG_SKIP_FORWARD_TIME } from './icons.js';
import { showNotification } from './notifications.js';
import { sidePanelManager } from './side-panel.js';
import { SKIP_SECONDS_OPTIONS, STUDIO_DEFAULTS, STUDIO_LIMITS, studioSettings } from './storage.js';
import { formatTime } from './duration.js';

// Playing a 440 Hz recording at 432 Hz lowers it by 1200 * log2(440 / 432) cents
const CENTS_TO_432_HZ = -32;

/** Each preset lists what differs from the defaults. */
export const STUDIO_PRESETS = [
    { id: 'original', label: 'Original', values: {} },
    { id: 'lower-voice', label: 'Lower Voice', values: { pitch: -4, naturalVoice: false } },
    { id: 'higher-voice', label: 'Higher Voice', values: { pitch: 4, naturalVoice: false } },
    { id: 'lower-key', label: 'Lower Key', values: { pitch: -3 } },
    { id: 'higher-key', label: 'Higher Key', values: { pitch: 3 } },
    { id: 'slowed', label: 'Slowed and Reverb', values: { speed: 0.85, keepPitch: false, reverb: 35 } },
    { id: 'nightcore', label: 'Nightcore', values: { speed: 1.25, keepPitch: false } },
    { id: 'karaoke', label: 'Karaoke', values: { vocalReduction: 100 } },
    { id: 'practice', label: 'Practice', values: { speed: 0.75 } },
    { id: 'tuning-432', label: '432 Hz Tuning', values: { cents: CENTS_TO_432_HZ } },
];

const signed = (value) => (value > 0 ? `+${value}` : String(value).replace('-', '−'));
const plural = (value, unit) => `${signed(value)} ${unit}${Math.abs(value) === 1 ? '' : 's'}`;
const percent = (value) => (value ? `${value}%` : 'Off');

export const formatStudioValue = {
    speed: (value) => `${Number(value.toFixed(2))}×`,
    pitch: (value) => plural(value, 'Semitone'),
    cents: (value) => plural(value, 'Cent'),
    vocalReduction: percent,
    reverb: percent,
    balance: (value) => (value ? `${Math.abs(value)}% ${value < 0 ? 'Left' : 'Right'}` : 'Center'),
};

const GROUPS = [
    {
        title: 'Speed and Pitch',
        sliders: [
            { key: 'speed', label: 'Speed', step: 0.05 },
            { key: 'pitch', label: 'Pitch', step: 1 },
            { key: 'cents', label: 'Fine Tune', step: 1 },
        ],
        toggles: [
            {
                key: 'naturalVoice',
                label: 'Natural Voice',
                description: 'Change the Key but Keep the Singer’s Tone. Turn It Off for a Deeper or Lighter Voice.',
            },
            {
                key: 'keepPitch',
                label: 'Keep Pitch at Any Speed',
                description: 'Turn It Off to Let Speed Bend the Pitch, as on a Record.',
            },
        ],
    },
    {
        title: 'Mix',
        sliders: [
            { key: 'vocalReduction', label: 'Vocal Reduction', step: 5 },
            { key: 'reverb', label: 'Reverb', step: 5 },
            { key: 'balance', label: 'Balance', step: 5 },
        ],
        toggles: [],
    },
];

const isPresetActive = (preset, values) =>
    Object.entries({ ...STUDIO_DEFAULTS, ...preset.values }).every(([key, value]) => values[key] === value);

const sliderHTML = ({ key, label, step }) => `
    <div class="studio-row">
        <label class="studio-label" for="studio-${key}">${label}</label>
        <output class="studio-value" id="studio-${key}-value" for="studio-${key}"></output>
        <input type="range" id="studio-${key}" data-studio-slider="${key}" min="${STUDIO_LIMITS[key][0]}" max="${STUDIO_LIMITS[key][1]}" step="${step}">
    </div>`;

const toggleHTML = (id, label, description) => `
    <div class="setting-item">
        <div class="info">
            <span class="label">${label}</span>
            <span class="description">${description}</span>
        </div>
        <label class="toggle-switch">
            <input type="checkbox" id="${id}" aria-label="${label}">
            <span class="slider"></span>
        </label>
    </div>`;

const panelHTML = () => `
    <div class="studio">
        <section class="studio-group">
            <h3 class="studio-title">Presets</h3>
            <div class="chip-row">
                ${STUDIO_PRESETS.map(({ id, label }) => `<button type="button" class="filter-chip" data-studio-preset="${id}" aria-pressed="false">${label}</button>`).join('')}
            </div>
        </section>
        ${GROUPS.map(
            ({ title, sliders, toggles }) => `
            <section class="studio-group">
                <h3 class="studio-title">${title}</h3>
                ${sliders.map(sliderHTML).join('')}
                ${toggles.map(({ key, label, description }) => toggleHTML(`studio-${key}`, label, description)).join('')}
            </section>`
        ).join('')}
        <section class="studio-group">
            <h3 class="studio-title">Loop Section</h3>
            <div class="studio-loop">
                <button type="button" class="btn-secondary" id="studio-loop-start"></button>
                <button type="button" class="btn-secondary" id="studio-loop-end"></button>
                <button type="button" class="btn-secondary" id="studio-loop-clear">Clear</button>
            </div>
            <p class="studio-hint" id="studio-loop-hint" role="status"></p>
        </section>
        <section class="studio-group">
            <h3 class="studio-title">Skip</h3>
            <div class="studio-skip">
                <button type="button" class="btn-icon" id="studio-skip-back" aria-label="Skip Back" data-tooltip="Skip Back">${SVG_SKIP_BACK_TIME(20)}</button>
                <div class="chip-row" role="group" aria-label="Skip Length">
                    ${SKIP_SECONDS_OPTIONS.map((seconds) => `<button type="button" class="filter-chip" data-studio-skip="${seconds}">${seconds} s</button>`).join('')}
                </div>
                <button type="button" class="btn-icon" id="studio-skip-forward" aria-label="Skip Forward" data-tooltip="Skip Forward">${SVG_SKIP_FORWARD_TIME(20)}</button>
            </div>
        </section>
        <section class="studio-group">
            ${toggleHTML('studio-remember', 'Remember for This Track', 'Bring These Settings Back Whenever This Track Plays.')}
        </section>
    </div>`;

function updatePanel(root, player) {
    const values = player.getStudioValues();
    const hasTrack = Boolean(player.currentTrack);
    const byId = (id) => root.querySelector(`#studio-${id}`);

    root.querySelectorAll('[data-studio-slider]').forEach((slider) => {
        const key = slider.dataset.studioSlider;
        const text = formatStudioValue[key](values[key]);
        slider.value = values[key];
        slider.setAttribute('aria-valuetext', text);
        byId(`${key}-value`).textContent = text;
    });
    byId('naturalVoice').checked = values.naturalVoice;
    byId('keepPitch').checked = values.keepPitch;
    root.querySelectorAll('[data-studio-preset]').forEach((button) => {
        const preset = STUDIO_PRESETS.find(({ id }) => id === button.dataset.studioPreset);
        const isActive = isPresetActive(preset, values);
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
    });

    const { start = null, end = null } = player.getSectionLoop() ?? {};
    byId('loop-start').textContent = start === null ? 'Set Start' : `Start ${formatTime(start)}`;
    byId('loop-end').textContent = end === null ? 'Set End' : `End ${formatTime(end)}`;
    byId('loop-start').disabled = !hasTrack;
    byId('loop-end').disabled = !hasTrack;
    byId('loop-clear').disabled = start === null && end === null;
    byId('loop-hint').textContent = player.isLoopingSection()
        ? `Looping ${formatTime(start)} to ${formatTime(end)}.`
        : 'Mark a Start and an End While the Track Plays to Repeat That Part.';

    const skipSeconds = studioSettings.getSkipSeconds();
    root.querySelectorAll('[data-studio-skip]').forEach((button) => {
        const isActive = Number(button.dataset.studioSkip) === skipSeconds;
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
    });
    byId('skip-back').disabled = !hasTrack;
    byId('skip-forward').disabled = !hasTrack;
    byId('remember').checked = player.isStudioRemembered();
    byId('remember').disabled = !hasTrack;
}

function bindPanel(root, player) {
    root.addEventListener('input', ({ target }) => {
        const key = target.dataset.studioSlider;
        if (key) player.setStudioValues({ [key]: Number(target.value) });
    });
    root.addEventListener('change', ({ target }) => {
        if (target.id === 'studio-remember') player.setStudioRemembered(target.checked);
        else if (target.type === 'checkbox')
            player.setStudioValues({ [target.id.replace('studio-', '')]: target.checked });
    });
    const actions = {
        'studio-loop-start': () => player.markSectionLoop('start'),
        'studio-loop-end': () => player.markSectionLoop('end'),
        'studio-loop-clear': () => player.clearSectionLoop(),
        'studio-skip-back': () => player.seekBackward(),
        'studio-skip-forward': () => player.seekForward(),
    };
    root.addEventListener('click', ({ target }) => {
        const button = target.closest('button');
        if (!button) return;
        const { studioPreset, studioSkip } = button.dataset;
        if (studioPreset) {
            const { values } = STUDIO_PRESETS.find(({ id }) => id === studioPreset);
            player.setStudioValues({ ...STUDIO_DEFAULTS, ...values });
        } else if (studioSkip) {
            studioSettings.setSkipSeconds(Number(studioSkip));
            updatePanel(root, player);
        } else {
            actions[button.id]?.();
        }
    });
}

export function openStudioPanel(player, { isForced = false } = {}) {
    sidePanelManager.open(
        'studio',
        'Studio',
        (controls) => {
            controls.innerHTML = `<button type="button" class="btn-icon" aria-label="Close Studio" data-tooltip="Close Studio">${SVG_CLOSE(20)}</button>`;
            controls.firstElementChild.addEventListener('click', () => sidePanelManager.close());
        },
        (content) => {
            content.innerHTML = panelHTML();
            bindPanel(content.firstElementChild, player);
            updatePanel(content.firstElementChild, player);
        },
        isForced
    );
}

/** Moves one value by a step from a shortcut and says where it landed. */
export function nudgeStudioValue(player, key, step) {
    const [min, max] = STUDIO_LIMITS[key];
    const next = Number(Math.min(max, Math.max(min, player.getStudioValues()[key] + step)).toFixed(2));
    player.setStudioValues({ [key]: next });
    showNotification(`${key === 'speed' ? 'Speed' : 'Pitch'}: ${formatStudioValue[key](next)}`);
}

export function cycleLoopWithNotice(player) {
    if (!player.currentTrack) return;
    const loop = player.cycleSectionLoop();
    if (!loop) showNotification('Loop Cleared');
    else if (loop.end === null) showNotification(`Loop Start: ${formatTime(loop.start)}`);
    else showNotification(`Looping ${formatTime(loop.start)} to ${formatTime(loop.end)}`);
}

export function initializeStudio(player) {
    const buttons = ['studio-btn', 'fs-studio-btn'].map((id) => document.getElementById(id));
    const updateButtons = () => {
        const isActive = player.hasStudioEffects() || player.isLoopingSection();
        const label = isActive ? 'Studio: On' : 'Studio';
        for (const button of buttons) {
            button.classList.toggle('active', isActive);
            button.setAttribute('aria-label', label);
        }
    };
    buttons.forEach((button) => button.addEventListener('click', () => openStudioPanel(player)));

    window.addEventListener('studio-changed', () => {
        updateButtons();
        const root = sidePanelManager.isActive('studio') && sidePanelManager.contentElement.querySelector('.studio');
        if (root) updatePanel(root, player);
    });
    window.addEventListener('studio-pitch-failed', () => {
        showNotification('Pitch Is Not Available in This Browser. The Other Studio Controls Still Work.');
    });
    updateButtons();
}
