/**
 * ============================================
 * EcoPlume Designer — Ядро приложения (ФИНАЛЬНАЯ ВЕРСИЯ)
 * ============================================
 */

// ============================================
// ГЛОБАЛЬНОЕ СОСТОЯНИЕ
// ============================================
const AppState = {
    project: {
        name: 'Новый проект',
        createdAt: null,
        modifiedAt: null
    },
    location: {
        latitude: 55.7558,
        longitude: 37.6173,
        altitude: 0
    },
    factories: [],
    sources: [],
    selectedFactory: null,
    selectedSource: null,
    weather: {
        windSpeed: 5.0,
        windDirection: 270,
        stabilityClass: 'D',
        temperature: 15,
        pressure: 101.3
    },
    simulation: {
        isRunning: false,
        isRealtime: true,
        plumeData: null
    },
    settings: {
        showTutorial: true,
        maxFactories: 3
    },
    substances: null
};

const IDCounters = { factory: 0, source: 0 };

// ============================================
// EVENT BUS
// ============================================
const EventBus = {
    listeners: {},
    on(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    },
    off(event, callback) {
        if (!this.listeners[event]) return;
        this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    },
    emit(event, data) {
        if (!this.listeners[event]) return;
        this.listeners[event].forEach(cb => {
            try { cb(data); } catch (e) { console.error(`[EventBus] ${event}:`, e); }
        });
    }
};

// ============================================
// УТИЛИТЫ
// ============================================
function generateId(prefix) {
    IDCounters[prefix]++;
    return `${prefix}_${Date.now()}_${IDCounters[prefix]}`;
}

function formatCoords(lat, lon) {
    return `Lat: ${lat.toFixed(4)}, Lon: ${lon.toFixed(4)}`;
}

function updateStatus(text, type = 'info') {
    const el = document.getElementById('statusText');
    if (!el) return;
    el.textContent = text;
    const colors = {
        info: 'var(--accent-green)',
        warning: 'var(--accent-yellow)',
        error: 'var(--accent-red)',
        loading: 'var(--accent-blue)'
    };
    el.style.color = colors[type] || colors.info;
    if (type === 'loading') el.classList.add('loading');
    else el.classList.remove('loading');
}

function updateCoordsDisplay(lat, lon) {
    const el = document.getElementById('coordsDisplay');
    if (el) el.textContent = formatCoords(lat, lon);
}

// ============================================
// ИНИЦИАЛИЗАЦИЯ
// ============================================
function initApp() {
    console.log('[EcoPlume] Инициализация...');
    
    AppState.project.createdAt = new Date().toISOString();
    AppState.project.modifiedAt = AppState.project.createdAt;
    
    // Инициализация модулей (каждый определяет свои функции глобально)
if (typeof initMap === 'function') {
    initMap().catch(err => {
        console.error('[App] Ошибка при инициализации карты:', err);
    });
}
    if (typeof initUI === 'function') initUI();
    if (typeof initSimulation === 'function') initSimulation();
    if (typeof initVisualization === 'function') initVisualization();
    if (typeof initDataManager === 'function') initDataManager();
    
    // Глобальные подписки
    EventBus.on('locationChanged', (loc) => {
        AppState.location = { ...AppState.location, ...loc };
        updateCoordsDisplay(AppState.location.latitude, AppState.location.longitude);
    });
    
    EventBus.on('factoryAdded', (factory) => {
        if (AppState.factories.length >= AppState.settings.maxFactories) {
            updateStatus(`Максимум ${AppState.settings.maxFactories} объекта`, 'warning');
            return;
        }
        AppState.factories.push(factory);
        AppState.selectedFactory = factory.id;
        EventBus.emit('factoriesUpdated', AppState.factories);
        updateStatus(`Объект "${factory.name}" добавлен`, 'info');
    });
    
    EventBus.on('factorySelected', (id) => {
        AppState.selectedFactory = id;
        EventBus.emit('factoriesUpdated', AppState.factories);
    });
    
    EventBus.on('factoryRemoved', (id) => {
        AppState.factories = AppState.factories.filter(f => f.id !== id);
        if (AppState.selectedFactory === id) AppState.selectedFactory = null;
        AppState.sources = AppState.sources.filter(s => s.factoryId !== id);
        EventBus.emit('factoriesUpdated', AppState.factories);
        EventBus.emit('sourcesUpdated', AppState.sources);
        updateStatus('Объект удалён', 'info');
    });
    
    EventBus.on('sourceAdded', (source) => {
        AppState.sources.push(source);
        AppState.selectedSource = source.id;
        EventBus.emit('sourcesUpdated', AppState.sources);
        updateStatus(`Источник "${source.name}" добавлен`, 'info');
    });
    
    EventBus.on('sourceSelected', (id) => {
        AppState.selectedSource = id;
        EventBus.emit('sourcesUpdated', AppState.sources);
    });
    
    EventBus.on('sourceRemoved', (id) => {
        AppState.sources = AppState.sources.filter(s => s.id !== id);
        if (AppState.selectedSource === id) AppState.selectedSource = null;
        EventBus.emit('sourcesUpdated', AppState.sources);
        updateStatus('Источник удалён', 'info');
    });
    
    EventBus.on('weatherChanged', (weather) => {
        AppState.weather = { ...AppState.weather, ...weather };
        if (AppState.simulation.isRealtime && AppState.simulation.plumeData) {
            EventBus.emit('requestSimulation', null);
        }
    });
    
    EventBus.on('simulationStarted', () => {
        AppState.simulation.isRunning = true;
        updateStatus('Симуляция запущена...', 'loading');
    });
    
    EventBus.on('simulationCompleted', (data) => {
    AppState.simulation.plumeData = data;
    AppState.simulation.isRunning = false;
    updateStatus('Симуляция завершена', 'info');
    
    // ← Добавь это:
    const viewer = getViewer();
    if (viewer && data) {
        EventBus.emit('renderPlumeOnMap', { viewer, results: data });
    }
});
    
    EventBus.on('simulationError', (error) => {
        AppState.simulation.isRunning = false;
        updateStatus(`Ошибка: ${error.message}`, 'error');
    });
    
    EventBus.on('projectSaved', () => {
        AppState.project.modifiedAt = new Date().toISOString();
        updateStatus('Проект сохранён', 'info');
    });
    
    EventBus.on('projectLoaded', (data) => {
        if (data.location) AppState.location = data.location;
        if (data.weather) AppState.weather = data.weather;
        AppState.factories = data.factories || [];
        AppState.sources = data.sources || [];
        AppState.selectedFactory = null;
        AppState.selectedSource = null;
        AppState.simulation.plumeData = null;
        EventBus.emit('factoriesUpdated', AppState.factories);
        EventBus.emit('sourcesUpdated', AppState.sources);
        updateStatus('Проект загружен', 'info');
    });
    
    // Туториал
    if (AppState.settings.showTutorial) {
        setTimeout(() => EventBus.emit('showTutorial', null), 500);
    }
    
    updateStatus('Готов к работе', 'info');
    console.log('[EcoPlume] Готово');
}

// Запуск при загрузке
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(initApp, 100);
});