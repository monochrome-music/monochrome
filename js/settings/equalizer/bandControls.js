/** The editable list of bands under the graph. */
export function setupBandControls(eq) {
    eq.renderBandControls = (bands) => {
        if (!eq.autoeqBandsList) return;
        eq.autoeqBandsList.innerHTML = '';
        if (!bands || bands.length === 0) return;

        bands.forEach((band, i) => {
            const control = document.createElement('div');
            control.className = 'autoeq-band-control';
            control.dataset.band = i;
            const currentType = band.type || 'peaking';
            const currentChannel = band.channel || 'stereo';
            control.innerHTML = `
                <div class="autoeq-band-header">
                    <span class="autoeq-band-number">${i + 1}</span>
                    <select class="autoeq-type-select" aria-label="Band ${i + 1} Filter Type">
                        <option value="peaking"${currentType === 'peaking' ? ' selected' : ''}>PK</option>
                        <option value="lowshelf"${currentType === 'lowshelf' ? ' selected' : ''}>LSF</option>
                        <option value="highshelf"${currentType === 'highshelf' ? ' selected' : ''}>HSF</option>
                    </select>
                    <select class="autoeq-channel-select" aria-label="Band ${i + 1} Channel">
                        <option value="stereo"${currentChannel === 'stereo' ? ' selected' : ''}>ST</option>
                        <option value="mid"${currentChannel === 'mid' ? ' selected' : ''}>M</option>
                        <option value="side"${currentChannel === 'side' ? ' selected' : ''}>S</option>
                    </select>
                    <div class="autoeq-band-param">
                        <span class="autoeq-band-param-label">Freq</span>
                        <span class="autoeq-band-value autoeq-freq-val">${eq.formatFreq(band.freq)} Hz</span>
                    </div>
                    <div class="autoeq-band-param">
                        <span class="autoeq-band-param-label">Gain</span>
                        <span class="autoeq-band-value autoeq-gain-val">${band.gain > 0 ? '+' : ''}${band.gain.toFixed(1)} dB</span>
                    </div>
                    <div class="autoeq-band-param">
                        <span class="autoeq-band-param-label">Q</span>
                        <span class="autoeq-band-value autoeq-q-val">${band.q.toFixed(2)}</span>
                    </div>
                </div>
                <div class="autoeq-band-sliders">
                    <input type="range" class="autoeq-band-slider autoeq-freq-slider" aria-label="Band ${i + 1} Frequency" min="20" max="20000" step="1" value="${Math.round(band.freq)}" />
                    <input type="range" class="autoeq-band-slider autoeq-gain-slider" aria-label="Band ${i + 1} Gain" min="-30" max="30" step="0.1" value="${band.gain.toFixed(1)}" />
                    <input type="range" class="autoeq-band-slider autoeq-q-slider" aria-label="Band ${i + 1} Q" min="0.1" max="10" step="0.01" value="${band.q.toFixed(2)}" />
                </div>
            `;
            eq.autoeqBandsList.appendChild(control);

            // Attach slider event listeners
            const freqSlider = control.querySelector('.autoeq-freq-slider');
            const gainSlider = control.querySelector('.autoeq-gain-slider');
            const qSlider = control.querySelector('.autoeq-q-slider');
            const freqVal = control.querySelector('.autoeq-freq-val');
            const gainVal = control.querySelector('.autoeq-gain-val');
            const qVal = control.querySelector('.autoeq-q-val');

            freqSlider.addEventListener('input', () => {
                const bands = eq.getActiveBands();
                if (!bands || !bands[i]) return;
                bands[i].freq = parseFloat(freqSlider.value);
                freqVal.textContent = `${eq.formatFreq(bands[i].freq)} Hz`;
                eq.computeCorrectedCurve();
                eq.applyBandsToAudio(bands);
                eq.scheduleDrawAutoEQGraph();
            });

            gainSlider.addEventListener('input', () => {
                const bands = eq.getActiveBands();
                if (!bands || !bands[i]) return;
                bands[i].gain = parseFloat(gainSlider.value);
                gainVal.textContent = `${bands[i].gain > 0 ? '+' : ''}${bands[i].gain.toFixed(1)} dB`;
                eq.computeCorrectedCurve();
                eq.applyBandsToAudio(bands);
                eq.scheduleDrawAutoEQGraph();
            });

            qSlider.addEventListener('input', () => {
                const bands = eq.getActiveBands();
                if (!bands || !bands[i]) return;
                bands[i].q = parseFloat(qSlider.value);
                qVal.textContent = bands[i].q.toFixed(2);
                eq.computeCorrectedCurve();
                eq.applyBandsToAudio(bands);
                eq.scheduleDrawAutoEQGraph();
            });

            const typeSelect = control.querySelector('.autoeq-type-select');
            typeSelect.addEventListener('change', () => {
                const bands = eq.getActiveBands();
                if (!bands || !bands[i]) return;
                bands[i].type = typeSelect.value;
                eq.computeCorrectedCurve();
                eq.applyBandsToAudio(bands);
                eq.scheduleDrawAutoEQGraph();
            });

            const channelSelect = control.querySelector('.autoeq-channel-select');
            channelSelect.addEventListener('change', () => {
                const bands = eq.getActiveBands();
                if (!bands || !bands[i]) return;
                bands[i].channel = channelSelect.value;
                eq.computeCorrectedCurve();
                eq.applyBandsToAudio(bands);
                eq.scheduleDrawAutoEQGraph();
            });
        });
    };
}
