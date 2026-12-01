(() => {
    const root = document.getElementById('bandwidth-calc');
    if (!root) return;

    const presets = {
        fullhd60: [1920, 1080],
        qhd60: [2560, 1440],
        uwqhd60: [3440, 1440],
        '4k60': [3840, 2160],
        uw4k60: [5120, 2160],
        '5k60': [5120, 2880],
        '8k60': [7680, 4320]
    };
    const mpoLimits = [
        { name: 'GTX 16 / RTX 20', limit: 1330 },
        { name: 'RTX 30', limit: 1335 },
        { name: 'RTX 40', limit: 1350 },
        { name: 'RTX 50', limit: 1620 }
    ];
    const connections = {
        hdmi: [
            { name: 'HDMI® 1.4', real: 8.16, dsc: false },
            { name: 'HDMI® 2.0', real: 14.4, dsc: false },
            { name: 'HDMI® 2.1', real: 42.67, dsc: true },
            { name: 'HDMI® 2.2', real: 85.33, dsc: true }
        ],
        dp: [
            { name: 'DP 1.2', real: 17.28, dsc: false },
            { name: 'DP 1.4', real: 25.92, dsc: true },
            { name: 'DP40', real: 38.79, dsc: true },
            { name: 'DP54', real: 52.36, dsc: true },
            { name: 'DP80', real: 77.58, dsc: true }
        ],
        usbc: [
            { name: 'DP 1.4 Alt Mode Hub<sup class="ref-mark">3</sup>', real: 12.96, dsc: true },
            { name: 'DP54 Alt Mode Hub<sup class="ref-mark">3</sup>', real: 26.18, dsc: true },
            { name: 'DP80 Alt Mode Hub<sup class="ref-mark">3</sup>', real: 38.79, dsc: true }
        ]
    };
    const channels = { 444: 3, 422: 2, 420: 1.5 };

    const form = root.querySelector('#calcForm');
    const { hactive, vactive, refresh, bits, timings, chroma, hblank, vblank } = form.elements;
    const customInputs = root.querySelector('#customInputs');
    const presetGrid = root.querySelector('#presets');
    const tiles = presetGrid.querySelectorAll('.preset-tile');
    const output = root.querySelector('#output');
    const pixelClockValue = root.querySelector('#pixelclock');
    const bandwidthValue = root.querySelector('#bandwidth');
    const compressedValue = root.querySelector('#compbandwidth');
    const mpoIndicator = root.querySelector('#mpo-indicator');

    function calculateBlanking(standard, width, height, rate) {
        if (standard === 'old') {
            const minVsyncBackPorch = 550;
            const linePeriod = (1 / rate - minVsyncBackPorch / 1e6) / (height + 3) * 1e6;
            const duty = Math.max(30 - 300 * linePeriod / 1000, 20);
            return {
                horizontal: Math.floor(width * (duty / (100 - duty)) / 16) * 16,
                vertical: Math.floor(minVsyncBackPorch / linePeriod) + 4
            };
        }

        const minVerticalBlanking = 460;
        const linePeriod = (1e6 / rate - minVerticalBlanking) / height;
        return {
            horizontal: 80,
            vertical: Math.max(Math.floor(minVerticalBlanking / linePeriod) + 1, 15)
        };
    }

    function renderMpo(pixelClock) {
        mpoIndicator.innerHTML = mpoLimits.map(({ name, limit }) => {
            const supported = pixelClock <= limit;
            const status = supported ? 'status-green' : 'status-red';
            const icon = supported ? '✓' : '❌';
            return `<div class="mpo-item${supported ? ' active' : ''}"><span class="${status}">${icon}</span><span>${name}</span></div>`;
        }).join('');
    }

    function renderConnections(bandwidth, compressedBandwidth) {
        for (const [type, ports] of Object.entries(connections)) {
            root.querySelector(`#${type}-list`).innerHTML = ports.map(({ name, real, dsc }) => {
                let status = 'status-red';
                const english = document.documentElement.lang === 'en';
                let label = english ? '✗ No' : '✗ Нет';
                if (bandwidth <= real) {
                    status = 'status-green';
                    label = english ? '✓ Yes' : '✓ Ок';
                } else if (dsc && compressedBandwidth <= real) {
                    status = 'status-yellow';
                    label = english ? '⚠ With DSC' : '⚠ С DSC';
                }
                return `<div class="connection">
                    <strong>${name}</strong>:<br>
                    <span class="${status}">${label}</span> (~${real.toFixed(2)}Gbps)<sup class="ref-mark">2</sup>
                </div>`;
            }).join('');
        }
    }

    function updateCalculator(event) {
        const width = Number.parseInt(hactive.value, 10);
        const standard = timings.value;
        const custom = standard === 'custom';
        customInputs.classList.toggle('show', custom);

        if (!custom && width > 0 && event?.target === hactive) {
            vactive.value = width === 3440 ? 1440 : Math.round(width * 9 / 16);
        }
        const height = Number.parseInt(vactive.value, 10);
        const rate = refresh.valueAsNumber;

        for (const tile of tiles) {
            const [presetWidth, presetHeight] = presets[tile.dataset.preset];
            tile.classList.toggle('active', width === presetWidth && height === presetHeight && rate === 60 && standard === 'rb2');
        }

        output.hidden = !(width > 0 && height > 0 && rate > 0);
        if (output.hidden) return;

        if (!custom) {
            const { horizontal, vertical } = calculateBlanking(standard, width, height, rate);
            hblank.value = horizontal;
            vblank.value = vertical;
        }
        const horizontalBlanking = Number.parseInt(hblank.value, 10) || 0;
        const verticalBlanking = Number.parseInt(vblank.value, 10) || 0;
        const pixelClock = (width + horizontalBlanking) * (height + verticalBlanking) * rate / 1e6;
        const channelCount = channels[chroma.value];
        const bandwidth = pixelClock * 1e6 * (Number(bits.value) * channelCount) / 1e9;
        const compressedBandwidth = pixelClock * 1e6 * (8 * channelCount) / 1e9 / 3;

        pixelClockValue.textContent = pixelClock.toFixed(2);
        bandwidthValue.textContent = bandwidth.toFixed(2);
        compressedValue.textContent = compressedBandwidth.toFixed(2);
        const highlightDsc = bandwidth > 25.92;
        bandwidthValue.classList.toggle('bandwidth-muted', highlightDsc);
        compressedValue.classList.toggle('bandwidth-muted', !highlightDsc);
        compressedValue.classList.toggle('bandwidth-accent', highlightDsc);

        renderMpo(pixelClock);
        renderConnections(bandwidth, compressedBandwidth);
    }

    presetGrid.addEventListener('click', event => {
        const tile = event.target.closest('.preset-tile');
        const preset = presets[tile?.dataset.preset];
        if (!preset) return;

        const [width, height] = preset;
        hactive.value = width;
        vactive.value = height;
        refresh.value = 60;
        timings.value = 'rb2';
        updateCalculator();
    });
    form.addEventListener('input', updateCalculator);
    updateCalculator();
})();
