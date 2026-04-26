/**
 * ============================================
 * EcoPlume Designer — UI Controller (ФИНАЛЬНАЯ ВЕРСИЯ)
 * ============================================
 * Все шаги 1-7 объединены, конфликты устранены
 */

// ============================================
// КЭШ DOM
// ============================================
const UI = {};

function cacheElements() {
    UI.btnNewProject = document.getElementById('btnNewProject');
    UI.btnLoadProject = document.getElementById('btnLoadProject');
    UI.btnSaveProject = document.getElementById('btnSaveProject');
    UI.btnExportReport = document.getElementById('btnExportReport');
    UI.fileInput = document.getElementById('fileInput');
    
    UI.inputLat = document.getElementById('inputLat');
    UI.inputLon = document.getElementById('inputLon');
    UI.btnFlyTo = document.getElementById('btnFlyTo');
    UI.btnPickLocation = document.getElementById('btnPickLocation');
    
    UI.factoriesList = document.getElementById('factoriesList');
    UI.btnAddFactory = document.getElementById('btnAddFactory');
    
    UI.sourcesList = document.getElementById('sourcesList');
    UI.btnAddSource = document.getElementById('btnAddSource');
    
    UI.inputWindSpeed = document.getElementById('inputWindSpeed');
    UI.inputWindDir = document.getElementById('inputWindDir');
    UI.selectStability = document.getElementById('selectStability');
    UI.inputTemp = document.getElementById('inputTemp');
    UI.inputPressure = document.getElementById('inputPressure');
    
    UI.sourceParamsSection = document.getElementById('sourceParamsSection');
    UI.inputSourceName = document.getElementById('inputSourceName');
    UI.selectSubstance = document.getElementById('selectSubstance');
    UI.inputQ = document.getElementById('inputQ');
    UI.inputStackHeight = document.getElementById('inputStackHeight');
    UI.inputGasVelocity = document.getElementById('inputGasVelocity');
    UI.inputStackDiameter = document.getElementById('inputStackDiameter');
    UI.inputGasTemp = document.getElementById('inputGasTemp');
    UI.inputFilterEfficiency = document.getElementById('inputFilterEfficiency');
    UI.filterValueLabel = document.getElementById('filterValueLabel');
    UI.effectiveQ = document.getElementById('effectiveQ');
    
    UI.btnRunSimulation = document.getElementById('btnRunSimulation');
    UI.btnClearPlume = document.getElementById('btnClearPlume');
    UI.chkRealtime = document.getElementById('chkRealtime');
    
    UI.modalAddFactory = document.getElementById('modalAddFactory');
    UI.btnConfirmAddFactory = document.getElementById('btnConfirmAddFactory');
    UI.btnCancelAddFactory = document.getElementById('btnCancelAddFactory');
    UI.inputFactoryName = document.getElementById('inputFactoryName');
    UI.inputGlbFile = document.getElementById('inputGlbFile');
    UI.glbInputGroup = document.getElementById('glbInputGroup');
    
    UI.modalTutorial = document.getElementById('modalTutorial');
    UI.btnCloseTutorial = document.getElementById('btnCloseTutorial');
    UI.chkSkipTutorial = document.getElementById('chkSkipTutorial');
    
    UI.miniLegend = document.getElementById('concentrationMiniLegend');
    UI.statMaxConcentration = document.getElementById('statMaxConcentration');
    UI.statMaxDistance = document.getElementById('statMaxDistance');
    UI.statDangerZone = document.getElementById('statDangerZone');
}

// ============================================
// ИНИЦИАЛИЗАЦИЯ
// ============================================
function initUI() {
    console.log('[UI] Инициализация...');
    cacheElements();
    bindEvents();
    loadSubstances();
    setupEventListeners();
    console.log('[UI] Готово');
}

// ============================================
// СОБЫТИЯ
// ============================================
function bindEvents() {
    // Верхняя панель
    UI.btnNewProject?.addEventListener('click', onNewProject);
    UI.btnLoadProject?.addEventListener('click', () => UI.fileInput?.click());
    UI.fileInput?.addEventListener('change', onLoadProject);
    UI.btnSaveProject?.addEventListener('click', onSaveProject);
    UI.btnExportReport?.addEventListener('click', onExportReport);
    
    // Локация
    UI.btnFlyTo?.addEventListener('click', onFlyTo);
    UI.btnPickLocation?.addEventListener('click', onPickLocation);
    
    // Заводы
    UI.btnAddFactory?.addEventListener('click', () => showModal(UI.modalAddFactory));
    
    // Модал добавления завода
    UI.btnConfirmAddFactory?.addEventListener('click', onConfirmAddFactory);
    UI.btnCancelAddFactory?.addEventListener('click', () => hideModal(UI.modalAddFactory));
    
    document.querySelectorAll('input[name="factoryType"]').forEach(r => {
        r.addEventListener('change', (e) => {
            UI.glbInputGroup?.classList.toggle('hidden', e.target.value !== 'glb');
        });
    });
    
    // Туториал
    UI.btnCloseTutorial?.addEventListener('click', onCloseTutorial);
    
    // Источники
    UI.btnAddSource?.addEventListener('click', onAddSource);
    
    // Метео
    UI.inputWindSpeed?.addEventListener('change', onWeatherChanged);
    UI.inputWindDir?.addEventListener('change', onWeatherChanged);
    UI.selectStability?.addEventListener('change', onWeatherChanged);
    UI.inputTemp?.addEventListener('change', onWeatherChanged);
    UI.inputPressure?.addEventListener('change', onWeatherChanged);
    
    // Параметры источника
    UI.inputSourceName?.addEventListener('change', onSourceParamsChanged);
    UI.selectSubstance?.addEventListener('change', onSubstanceChanged);
    UI.inputQ?.addEventListener('input', updateEffectiveQ);
    UI.inputStackHeight?.addEventListener('change', onSourceParamsChanged);
    UI.inputGasVelocity?.addEventListener('change', onSourceParamsChanged);
    UI.inputStackDiameter?.addEventListener('change', onSourceParamsChanged);
    UI.inputGasTemp?.addEventListener('change', onSourceParamsChanged);
    
    // Фильтр
    UI.inputFilterEfficiency?.addEventListener('input', onFilterChanged);
    
    // Симуляция
    UI.btnRunSimulation?.addEventListener('click', onRunSimulation);
    UI.btnClearPlume?.addEventListener('click', onClearPlume);
    UI.chkRealtime?.addEventListener('change', (e) => {
        AppState.simulation.isRealtime = e.target.checked;
    });
}

function setupEventListeners() {
    EventBus.on('factoriesUpdated', renderFactoriesList);
    EventBus.on('sourcesUpdated', renderSourcesList);
    EventBus.on('showTutorial', () => showModal(UI.modalTutorial));
    EventBus.on('simulationCompleted', onSimulationCompleted);
    EventBus.on('projectLoaded', onProjectLoaded);
}

// ============================================
// ОБРАБОТЧИКИ
// ============================================
function onNewProject() {
    if (!confirm('Создать новый проект? Несохранённые данные будут потеряны.')) return;
    
    AppState.factories = [];
    AppState.sources = [];
    AppState.selectedFactory = null;
    AppState.selectedSource = null;
    AppState.simulation.plumeData = null;
    
    EventBus.emit('factoriesUpdated', []);
    EventBus.emit('sourcesUpdated', []);
    EventBus.emit('clearPlume', null);
    updateStatus('Новый проект создан', 'info');
}

function onFlyTo() {
    const lat = parseFloat(UI.inputLat?.value);
    const lon = parseFloat(UI.inputLon?.value);
    if (isNaN(lat) || isNaN(lon)) {
        updateStatus('Некорректные координаты', 'error');
        return;
    }
    flyToLocation(lat, lon);
    EventBus.emit('locationChanged', { latitude: lat, longitude: lon });
}

function onPickLocation() {
    enableLocationPicking();
}

function onConfirmAddFactory() {
    const name = UI.inputFactoryName?.value.trim() || 'Завод';
    const isProcedural = document.querySelector('input[name="factoryType"]:checked')?.value === 'procedural';
    
    const lat = parseFloat(UI.inputLat?.value) || AppState.location.latitude;
    const lon = parseFloat(UI.inputLon?.value) || AppState.location.longitude;
    
    let modelUrl = null;
    if (!isProcedural && UI.inputGlbFile?.files.length > 0) {
        modelUrl = URL.createObjectURL(UI.inputGlbFile.files[0]);
    }
    
    const factory = {
        id: generateId('factory'),
        name: name,
        type: isProcedural ? 'procedural' : 'glb',
        position: { lat, lon, altitude: 0 },
        modelUrl: modelUrl,
        isProcedural: isProcedural,
        createdAt: new Date().toISOString(),
    };
    
    EventBus.emit('factoryAdded', factory);
    hideModal(UI.modalAddFactory);
    
    UI.inputFactoryName && (UI.inputFactoryName.value = '');
    UI.inputGlbFile && (UI.inputGlbFile.value = '');
    const radio = document.querySelector('input[name="factoryType"][value="procedural"]');
    if (radio) radio.checked = true;
    UI.glbInputGroup?.classList.add('hidden');
}

function onAddSource() {
    if (!AppState.selectedFactory) {
        updateStatus('Сначала выберите завод', 'warning');
        return;
    }
    
    const factory = AppState.factories.find(f => f.id === AppState.selectedFactory);
    if (!factory) return;
    
    const substanceId = UI.selectSubstance?.value || 'so2';
    const substance = getSubstanceById(substanceId);
    
    const source = {
        id: generateId('source'),
        name: `Труба ${AppState.sources.length + 1}`,
        factoryId: factory.id,
        position: { ...factory.position },
        substance: substanceId,
        q: substance?.defaultQ || 10.0,
        effectiveQ: substance?.defaultQ || 10.0,
        stackHeight: 50,
        gasVelocity: 15,
        stackDiameter: 2.0,
        gasTemp: 120,
        filterEfficiency: 0,
        createdAt: new Date().toISOString(),
    };
    
    EventBus.emit('sourceAdded', source);
}

function onWeatherChanged() {
    const weather = {
        windSpeed: parseFloat(UI.inputWindSpeed?.value) || 5.0,
        windDirection: parseFloat(UI.inputWindDir?.value) || 270,
        stabilityClass: UI.selectStability?.value || 'D',
        temperature: parseFloat(UI.inputTemp?.value) || 15,
        pressure: parseFloat(UI.inputPressure?.value) || 101.3,
    };
    EventBus.emit('weatherChanged', weather);
}

function onSourceParamsChanged() {
    if (!AppState.selectedSource) return;
    
    const source = AppState.sources.find(s => s.id === AppState.selectedSource);
    if (!source) return;
    
    source.name = UI.inputSourceName?.value || source.name;
    source.stackHeight = parseFloat(UI.inputStackHeight?.value) || 50;
    source.gasVelocity = parseFloat(UI.inputGasVelocity?.value) || 15;
    source.stackDiameter = parseFloat(UI.inputStackDiameter?.value) || 2.0;
    source.gasTemp = parseFloat(UI.inputGasTemp?.value) || 120;
    
    updateEffectiveQ();
    EventBus.emit('sourcesUpdated', AppState.sources);
    
    if (AppState.simulation.isRealtime && AppState.simulation.plumeData) {
        EventBus.emit('requestSimulation', null);
    }
}

function onSubstanceChanged() {
    const substance = getSubstanceById(UI.selectSubstance?.value);
    if (substance && UI.inputQ) {
        UI.inputQ.value = substance.defaultQ;
        updateEffectiveQ();
    }
    onSourceParamsChanged();
}

function onFilterChanged() {
    const efficiency = parseInt(UI.inputFilterEfficiency?.value) || 0;
    if (UI.filterValueLabel) UI.filterValueLabel.textContent = efficiency + '%';
    
    if (AppState.selectedSource) {
        const source = AppState.sources.find(s => s.id === AppState.selectedSource);
        if (source) {
            source.filterEfficiency = efficiency;
            updateEffectiveQ();
            EventBus.emit('sourcesUpdated', AppState.sources);
        }
    }
}

function updateEffectiveQ() {
    const q = parseFloat(UI.inputQ?.value) || 0;
    const efficiency = parseInt(UI.inputFilterEfficiency?.value) || 0;
    const effective = q * (1 - efficiency / 100);
    
    if (UI.effectiveQ) UI.effectiveQ.textContent = effective.toFixed(2);
    
    if (AppState.selectedSource) {
        const source = AppState.sources.find(s => s.id === AppState.selectedSource);
        if (source) {
            source.q = q;
            source.effectiveQ = effective;
        }
    }
}

function onRunSimulation() {
    if (AppState.sources.length === 0) {
        updateStatus('Добавьте источник загрязнения', 'warning');
        return;
    }
    
    EventBus.emit('simulationStarted', null);
    
    try {
        const results = calculateGaussianPlume();
        if (results) {
            EventBus.emit('simulationCompleted', results);
        }
    } catch (error) {
        EventBus.emit('simulationError', { message: error.message });
    }
}

function onClearPlume() {
    EventBus.emit('clearPlume', null);
    AppState.simulation.plumeData = null;
    AppState.simulation.isRunning = false;
    updateStatus('Визуализация очищена', 'info');
}

function onCloseTutorial() {
    hideModal(UI.modalTutorial);
    if (UI.chkSkipTutorial?.checked) {
        AppState.settings.showTutorial = false;
    }
}

function onSimulationCompleted(results) {
    // Мини-легенда
    if (UI.miniLegend && results.sources.length > 0) {
        UI.miniLegend.classList.remove('hidden');
        const main = results.sources[0];
        
        if (UI.statMaxConcentration) {
            UI.statMaxConcentration.textContent = main.plumeData.maxValues.concentration.toFixed(3) + ' мг/м³';
        }
        if (UI.statMaxDistance) {
            UI.statMaxDistance.textContent = main.plumeData.maxValues.x.toFixed(0) + ' м';
        }
        if (UI.statDangerZone) {
            if (main.dangerZone.exists) {
                UI.statDangerZone.textContent = main.dangerZone.maxDistance.toFixed(0) + ' м';
                UI.statDangerZone.className = 'stat-value danger';
            } else {
                UI.statDangerZone.textContent = 'Нет';
                UI.statDangerZone.className = 'stat-value safe';
            }
        }
    }
    
    // Анимация
    document.body.classList.add('simulation-active');
    setTimeout(() => document.body.classList.remove('simulation-active'), 3000);
}

function onProjectLoaded(data) {
    // Восстановление UI
    if (UI.inputLat) UI.inputLat.value = AppState.location.latitude.toFixed(4);
    if (UI.inputLon) UI.inputLon.value = AppState.location.longitude.toFixed(4);
    if (UI.inputWindSpeed) UI.inputWindSpeed.value = AppState.weather.windSpeed;
    if (UI.inputWindDir) UI.inputWindDir.value = AppState.weather.windDirection;
    if (UI.selectStability) UI.selectStability.value = AppState.weather.stabilityClass;
    if (UI.inputTemp) UI.inputTemp.value = AppState.weather.temperature;
    if (UI.inputPressure) UI.inputPressure.value = AppState.weather.pressure;
    
    flyToLocation(AppState.location.latitude, AppState.location.longitude);
}

function onLoadProject(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            loadProjectFromJson(data);
        } catch (err) {
            updateStatus('Ошибка загрузки файла', 'error');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

function onSaveProject() {
    const snapshot = createProjectSnapshot();
    const json = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadBlob(blob, `EcoPlume_${AppState.project.name.replace(/\s+/g, '_')}_${timestamp}.json`);
    EventBus.emit('projectSaved', snapshot);
}

function onExportReport() {
    const menu = document.createElement('div');
    menu.className = 'modal';
    menu.innerHTML = `
        <div class="modal-content glass" style="max-width: 400px;">
            <h3>📊 Экспорт отчёта</h3>
            <div style="display: flex; flex-direction: column; gap: 12px; margin: 20px 0;">
                <button class="btn btn-primary full-width large" id="btnReportHTML">📄 HTML-отчёт</button>
                <button class="btn btn-secondary full-width" id="btnReportCSV">📋 Таблица (CSV)</button>
                <button class="btn btn-secondary full-width" id="btnReportScreenshot">🖼️ Скриншот</button>
            </div>
            <button class="btn btn-secondary full-width" id="btnReportCancel">Отмена</button>
        </div>
    `;
    document.body.appendChild(menu);
    
    menu.querySelector('#btnReportHTML')?.addEventListener('click', () => {
        generateReport();
        menu.remove();
    });
    menu.querySelector('#btnReportCSV')?.addEventListener('click', () => {
        exportConcentrationCSV();
        menu.remove();
    });
    menu.querySelector('#btnReportScreenshot')?.addEventListener('click', async () => {
        await exportScreenshot();
        menu.remove();
    });
    menu.querySelector('#btnReportCancel')?.addEventListener('click', () => menu.remove());
}

// ============================================
// РЕНДЕРИНГ СПИСКОВ
// ============================================
function renderFactoriesList(factories) {
    if (!UI.factoriesList) return;
    
    if (factories.length === 0) {
        UI.factoriesList.innerHTML = '<p class="hint">Нет добавленных объектов</p>';
        if (UI.btnAddSource) UI.btnAddSource.disabled = true;
        return;
    }
    
    UI.factoriesList.innerHTML = '';
    factories.forEach(factory => {
        const item = document.createElement('div');
        item.className = `list-item ${factory.id === AppState.selectedFactory ? 'active' : ''}`;
        item.innerHTML = `
            <span class="item-name">${factory.name}</span>
            <div class="item-actions">
                <button class="item-btn" title="Выбрать">✓</button>
                <button class="item-btn" title="Удалить">🗑</button>
            </div>
        `;
        
        item.querySelector('.item-btn[title="Выбрать"]').addEventListener('click', (e) => {
            e.stopPropagation();
            EventBus.emit('factorySelected', factory.id);
        });
        
        item.querySelector('.item-btn[title="Удалить"]').addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm(`Удалить "${factory.name}"?`)) {
                EventBus.emit('factoryRemoved', factory.id);
            }
        });
        
        UI.factoriesList.appendChild(item);
    });
    
    UI.btnAddSource && (UI.btnAddSource.disabled = false);
}

function renderSourcesList(sources) {
    if (!UI.sourcesList) return;
    
    if (sources.length === 0) {
        UI.sourcesList.innerHTML = '<p class="hint">Нет источников</p>';
        if (UI.sourceParamsSection) UI.sourceParamsSection.classList.add('hidden');
        if (UI.btnAddSource) UI.btnAddSource.disabled = AppState.factories.length === 0;
        return;
    }
    
    UI.sourcesList.innerHTML = '';
    sources.forEach(source => {
        const substance = getSubstanceById(source.substance);
        const item = document.createElement('div');
        item.className = `list-item ${source.id === AppState.selectedSource ? 'active' : ''}`;
        item.innerHTML = `
            <span class="item-name">${source.name} (${substance?.name || source.substance})</span>
            <div class="item-actions">
                <button class="item-btn" title="Выбрать">✓</button>
                <button class="item-btn" title="Удалить">🗑</button>
            </div>
        `;
        
        item.querySelector('.item-btn[title="Выбрать"]').addEventListener('click', (e) => {
            e.stopPropagation();
            EventBus.emit('sourceSelected', source.id);
        });
        
        item.querySelector('.item-btn[title="Удалить"]').addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm(`Удалить "${source.name}"?`)) {
                EventBus.emit('sourceRemoved', source.id);
            }
        });
        
        UI.sourcesList.appendChild(item);
    });
    
    // Показываем/скрываем параметры
    if (AppState.selectedSource) {
        UI.sourceParamsSection?.classList.remove('hidden');
        populateSourceParams(AppState.selectedSource);
    } else {
        UI.sourceParamsSection?.classList.add('hidden');
    }
}

function populateSourceParams(sourceId) {
    const source = AppState.sources.find(s => s.id === sourceId);
    if (!source) return;
    
    if (UI.inputSourceName) UI.inputSourceName.value = source.name || '';
    
    // ВАЖНО: установить значение select ДО остальных операций
    if (UI.selectSubstance) {
        // Проверяем, есть ли такой option
        let found = false;
        for (let i = 0; i < UI.selectSubstance.options.length; i++) {
            if (UI.selectSubstance.options[i].value === source.substance) {
                found = true;
                break;
            }
        }
        // Если нет — выбираем первый
        UI.selectSubstance.value = found ? source.substance : UI.selectSubstance.options[0]?.value;
    }
    
    if (UI.inputQ) UI.inputQ.value = source.q || 10;
    if (UI.inputStackHeight) UI.inputStackHeight.value = source.stackHeight || 50;
    if (UI.inputGasVelocity) UI.inputGasVelocity.value = source.gasVelocity || 15;
    if (UI.inputStackDiameter) UI.inputStackDiameter.value = source.stackDiameter || 2;
    if (UI.inputGasTemp) UI.inputGasTemp.value = source.gasTemp || 120;
    if (UI.inputFilterEfficiency) UI.inputFilterEfficiency.value = source.filterEfficiency || 0;
    if (UI.filterValueLabel) UI.filterValueLabel.textContent = (source.filterEfficiency || 0) + '%';
    if (UI.effectiveQ) UI.effectiveQ.textContent = (source.effectiveQ || source.q || 10).toFixed(2);
}
// ============================================
// ВСПОМОГАТЕЛЬНЫЕ
// ============================================
function showModal(modal) {
    modal?.classList.remove('hidden');
}

function hideModal(modal) {
    modal?.classList.add('hidden');
}

async function loadSubstances() {
    const fallback = [
        { id: 'pm25', name: 'PM2.5', fullName: 'Твёрдые частицы ≤ 2.5 мкм', defaultQ: 5.0, dangerLevel: 0.035, color: '#a855f7' },
        { id: 'pm10', name: 'PM10', fullName: 'Твёрдые частицы ≤ 10 мкм', defaultQ: 10.0, dangerLevel: 0.05, color: '#7c3aed' },
        { id: 'so2', name: 'SO₂', fullName: 'Диоксид серы', defaultQ: 15.0, dangerLevel: 0.5, color: '#f97316' },
        { id: 'nox', name: 'NOₓ', fullName: 'Оксиды азота', defaultQ: 12.0, dangerLevel: 0.2, color: '#ef4444' },
        { id: 'co', name: 'CO', fullName: 'Угарный газ', defaultQ: 20.0, dangerLevel: 5.0, color: '#eab308' },
        { id: 'co2', name: 'CO₂', fullName: 'Диоксид углерода', defaultQ: 100.0, dangerLevel: 9000.0, color: '#22c55e' },
        { id: 'h2s', name: 'H₂S', fullName: 'Сероводород', defaultQ: 2.0, dangerLevel: 0.008, color: '#dc2626' },
        { id: 'nh3', name: 'NH₃', fullName: 'Аммиак', defaultQ: 3.0, dangerLevel: 0.2, color: '#3b82f6' },
    ];
    
    try {
        const response = await fetch('data/substances.json');
        const data = await response.json();
        AppState.substances = data.substances;
    } catch (err) {
        console.warn('[UI] Fallback substances');
        AppState.substances = fallback;
    }
    
    if (UI.selectSubstance) {
        UI.selectSubstance.innerHTML = '';
        AppState.substances.forEach(sub => {
            const option = document.createElement('option');
            option.value = sub.id;
            option.textContent = `${sub.name} — ${sub.fullName}`;
            UI.selectSubstance.appendChild(option);
        });
    }
}

function getSubstanceById(id) {
    return AppState.substances?.find(s => s.id === id);
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}