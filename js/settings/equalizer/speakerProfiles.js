import { db } from '../../db.js';
import { SPEAKER_TARGETS } from '../../autoeq-data.js';

/** Saved speaker profiles. */
export async function setupSpeakerProfiles(eq) {
    const SPEAKER_PROFILES_IDB_KEY = 'speaker-eq-profiles';
    eq.SPEAKER_ACTIVE_PROFILE_KEY = 'speaker-eq-active-profile';
    let _speakerProfilesCache = null; // in-memory cache backed by IndexedDB

    eq.getSpeakerProfiles = () => _speakerProfilesCache || {};

    const loadSpeakerProfilesFromDB = async () => {
        try {
            // Migrate from localStorage if present
            const lsData = localStorage.getItem('speaker-eq-profiles');
            if (lsData) {
                const parsed = JSON.parse(lsData);
                if (parsed && Object.keys(parsed).length > 0) {
                    await db.saveSetting(SPEAKER_PROFILES_IDB_KEY, parsed);
                }
                localStorage.removeItem('speaker-eq-profiles');
            }
        } catch {
            /* ignore migration errors */
        }
        try {
            _speakerProfilesCache = (await db.getSetting(SPEAKER_PROFILES_IDB_KEY)) || {};
        } catch {
            _speakerProfilesCache = {};
        }
    };

    const saveSpeakerProfiles = async (profiles) => {
        _speakerProfilesCache = profiles;
        await db.saveSetting(SPEAKER_PROFILES_IDB_KEY, profiles);
    };

    await loadSpeakerProfilesFromDB();

    eq.renderSpeakerProfiles = () => {
        const grid = document.getElementById('speaker-saved-grid');
        const countEl = document.getElementById('speaker-saved-count');
        if (!grid) return;

        const profiles = eq.getSpeakerProfiles();
        const activeId = localStorage.getItem(eq.SPEAKER_ACTIVE_PROFILE_KEY);
        const keys = Object.keys(profiles);
        if (countEl) countEl.textContent = keys.length;
        grid.innerHTML = '';

        if (keys.length === 0) return;

        keys.forEach((id) => {
            const profile = profiles[id];
            const { card, preview } = eq.createProfileCard({
                name: profile.name,
                details: `${profile.config || ''} · ${profile.channels?.length || 0} Ch`,
                isActive: id === activeId,
                onLoad: () => loadSpeakerProfile(id),
                onDelete: async () => {
                    const all = eq.getSpeakerProfiles();
                    delete all[id];
                    await saveSpeakerProfiles(all);
                    if (localStorage.getItem(eq.SPEAKER_ACTIVE_PROFILE_KEY) === id)
                        localStorage.removeItem(eq.SPEAKER_ACTIVE_PROFILE_KEY);
                    eq.renderSpeakerProfiles();
                },
            });
            grid.appendChild(card);

            // Draw mini preview from first channel's measurement
            requestAnimationFrame(() => {
                const firstCh = profile.channels?.[0];
                if (firstCh && firstCh.measurementPreview) {
                    const targetEntry = SPEAKER_TARGETS.find((t) => t.id === (firstCh.targetId || 'harman_room'));
                    eq.drawMiniGraph(
                        preview,
                        firstCh.measurementPreview,
                        targetEntry?.data ? eq.downsampleCurve(targetEntry.data) : null,
                        firstCh.correctedPreview || null
                    );
                }
            });
        });
    };

    /** Copies a saved profile into the speaker set-up and selects its first channel. */
    eq.restoreSpeakerProfile = (profile) => {
        if (profile.config) {
            eq.speakerConfig = profile.config;
            if (eq.speakerConfigSelect) eq.speakerConfigSelect.value = profile.config;
        }
        profile.channels?.forEach((saved) => {
            const channel = eq.speakerChannels[saved.id];
            if (!channel) return;
            channel.measurement = saved.measurement || null;
            channel.targetId = saved.targetId || 'harman_room';
            channel.preamp = saved.preamp || 0;
            if (saved.bands) channel.bands = saved.bands.map((b) => ({ ...b }));
        });
        eq.speakerActiveChannel = eq.SPEAKER_CONFIGS[eq.speakerConfig][0];
    };

    const loadSpeakerProfile = (profileId) => {
        const profiles = eq.getSpeakerProfiles();
        const profile = profiles[profileId];
        if (!profile) return;

        eq.restoreSpeakerProfile(profile);
        const ch = eq.getSpeakerChannel();
        eq.applyBandsToAudio(ch.bands);
        eq.renderBandControls(ch.bands);
        eq.updateSpeakerUI();
        eq.renderSpeakerChannelTabs();
        eq.computeCorrectedCurve();
        eq.drawAutoEQGraph();

        localStorage.setItem(eq.SPEAKER_ACTIVE_PROFILE_KEY, profileId);
        eq.renderSpeakerProfiles();
        if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `Loaded “${profile.name}”`;
        setTimeout(() => {
            if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = '';
        }, 2000);
    };

    // Save button
    const speakerSaveBtn = document.getElementById('speaker-save-btn');
    const speakerProfileNameInput = document.getElementById('speaker-profile-name');
    if (speakerSaveBtn) {
        speakerSaveBtn.addEventListener('click', async () => {
            try {
                const name = speakerProfileNameInput?.value.trim() || `Speaker ${eq.speakerConfig}`;
                const activeIds = eq.SPEAKER_CONFIGS[eq.speakerConfig];
                const profiles = eq.getSpeakerProfiles();
                const id = 'spk_' + Date.now();

                profiles[id] = {
                    name,
                    config: eq.speakerConfig,
                    channels: activeIds.map((chId) => {
                        const ch = eq.speakerChannels[chId];
                        return {
                            id: chId,
                            targetId: ch.targetId,
                            preamp: ch.preamp,
                            bands: ch.bands.map((b) => ({ ...b })),
                            measurement: ch.measurement
                                ? ch.measurement.map((p) => ({ freq: p.freq, gain: parseFloat(p.gain.toFixed(1)) }))
                                : null,
                            measurementPreview: ch.measurement ? eq.downsampleCurve(ch.measurement) : null,
                            correctedPreview:
                                eq.autoeqCorrectedCurve && chId === eq.speakerActiveChannel
                                    ? eq.downsampleCurve(eq.autoeqCorrectedCurve)
                                    : null,
                        };
                    }),
                    createdAt: Date.now(),
                };

                await saveSpeakerProfiles(profiles);
                localStorage.setItem(eq.SPEAKER_ACTIVE_PROFILE_KEY, id);
                if (speakerProfileNameInput) speakerProfileNameInput.value = '';
                eq.renderSpeakerProfiles();
                if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `Saved “${name}”`;
                setTimeout(() => {
                    if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = '';
                }, 2000);
            } catch (err) {
                console.error('[Speaker Save]', err);
                if (eq.speakerEqStatus) eq.speakerEqStatus.textContent = `Save Failed: ${err.message}`;
            }
        });
    }

    // Collapse toggle for speaker saved section
    const speakerSavedCollapse = document.getElementById('speaker-saved-collapse');
    const speakerSavedGrid = document.getElementById('speaker-saved-grid');
    if (speakerSavedCollapse && speakerSavedGrid) {
        speakerSavedCollapse.addEventListener('click', () => {
            speakerSavedCollapse.classList.toggle('collapsed');
            speakerSavedGrid.style.display = speakerSavedCollapse.classList.contains('collapsed') ? 'none' : '';
        });
    }
}
