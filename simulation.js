/**
 * ============================================
 * EcoPlume Designer — Симуляция Gaussian Plume
 * ============================================
 */

const PASQUILL_GIFFORD = {
    'A': { sigmaY: { a: 0.22, b: 0.894 }, sigmaZ: { c: 0.20, d: 0.90, f: 0 } },
    'B': { sigmaY: { a: 0.16, b: 0.894 }, sigmaZ: { c: 0.12, d: 0.91, f: 0 } },
    'C': { sigmaY: { a: 0.11, b: 0.894 }, sigmaZ: { c: 0.08, d: 0.91, f: 0 } },
    'D': { sigmaY: { a: 0.08, b: 0.894 }, sigmaZ: { c: 0.06, d: 0.90, f: 0 } },
    'E': { sigmaY: { a: 0.06, b: 0.894 }, sigmaZ: { c: 0.04, d: 0.88, f: 0 } },
    'F': { sigmaY: { a: 0.04, b: 0.894 }, sigmaZ: { c: 0.016, d: 0.87, f: 0 } },
};

const PDK_LIMITS = {
    'pm25': 0.035, 'pm10': 0.05, 'so2': 0.5, 'nox': 0.2,
    'co': 5.0, 'co2': 9000.0, 'h2s': 0.008, 'nh3': 0.2,
};

function initSimulation() {
    console.log('[Simulation] Инициализирован');
    EventBus.on('requestSimulation', () => {
        const results = calculateGaussianPlume();
        if (results) EventBus.emit('simulationCompleted', results);
    });
}

function calculateSigmaY(x, stabilityClass) {
    const xKm = x / 1000;
    const coeffs = PASQUILL_GIFFORD[stabilityClass];
    if (!coeffs) return 1;
    return Math.max(0.1, coeffs.sigmaY.a * Math.pow(xKm, coeffs.sigmaY.b) * 1000);
}

function calculateSigmaZ(x, stabilityClass) {
    const xKm = x / 1000;
    const coeffs = PASQUILL_GIFFORD[stabilityClass];
    if (!coeffs) return 1;
    return Math.max(0.1, coeffs.sigmaZ.c * Math.pow(xKm, coeffs.sigmaZ.d) * 1000 + coeffs.sigmaZ.f);
}

function calculateConcentration(x, y, z, Q, U, H, stabilityClass) {
    if (x <= 0 || U <= 0) return 0;
    
    const sigmaY = calculateSigmaY(x, stabilityClass);
    const sigmaZ = calculateSigmaZ(x, stabilityClass);
    
    const norm = Q / (2 * Math.PI * sigmaY * sigmaZ * U);
    const lateral = Math.exp(-(y * y) / (2 * sigmaY * sigmaY));
    const vertical = Math.exp(-Math.pow(z - H, 2) / (2 * sigmaZ * sigmaZ)) 
                   + Math.exp(-Math.pow(z + H, 2) / (2 * sigmaZ * sigmaZ));
    
    return norm * lateral * vertical * 1000; // г/м³ → мг/м³
}

function calculateEffectiveStackHeight(source) {
    const v = source.gasVelocity;
    const d = source.stackDiameter;
    const U = Math.max(AppState.weather.windSpeed, 0.1);
    const P = AppState.weather.pressure;
    const Tg = source.gasTemp + 273.15;
    const Ta = AppState.weather.temperature + 273.15;
    
    const deltaH = (v * d / U) * (1.5 + 2.68e-3 * P * d * (Tg - Ta) / Tg);
    return source.stackHeight + Math.max(0, deltaH);
}

function calculatePlumeField(source, weather) {
    const Q = source.effectiveQ || source.q;
    const U = Math.max(weather.windSpeed, 0.1);
    const H = calculateEffectiveStackHeight(source);
    const stabilityClass = weather.stabilityClass;
    const windDir = weather.windDirection;
    
    const xMax = 3000;
    const yMax = 500;
    const zMax = Math.max(H * 2, 100);
    
    const nx = 60, ny = 30, nz = 15;
    const dx = xMax / nx, dy = (2 * yMax) / ny, dz = zMax / nz;
    
    const grid = [];
    let maxC = 0, maxX = 0, maxY = 0, maxZ = 0;
    
    const windRad = (windDir - 90) * Math.PI / 180;
    
    for (let i = 1; i <= nx; i++) {
        for (let j = 0; j < ny; j++) {
            for (let k = 0; k < nz; k++) {
                const x = i * dx;
                const y = -yMax + j * dy;
                const z = k * dz;
                
                const C = calculateConcentration(x, y, z, Q, U, H, stabilityClass);
                if (C <= 0) continue;
                
                const xG = x * Math.cos(windRad) - y * Math.sin(windRad);
                const yG = x * Math.sin(windRad) + y * Math.cos(windRad);
                
                grid.push({ x, y, z, xGlobal: xG, yGlobal: yG, concentration: C });
                
                if (C > maxC) {
                    maxC = C; maxX = x; maxY = y; maxZ = z;
                }
            }
        }
    }
    
    // Ключевые точки
    const keyPoints = [100, 250, 500, 1000, 2000, 3000].map(dist => ({
        distance: dist,
        centerline: calculateConcentration(dist, 0, 0, Q, U, H, stabilityClass),
        atSigmaY: calculateConcentration(dist, calculateSigmaY(dist, stabilityClass), 0, Q, U, H, stabilityClass),
        ground: calculateConcentration(dist, 0, 0, Q, U, H, stabilityClass),
    }));
    
    return {
        grid, maxValues: { concentration: maxC, x: maxX, y: maxY, z: maxZ },
        keyPoints, parameters: { Q, U, H, stabilityClass, windDir, xMax, yMax, zMax }
    };
}

function calculateGaussianPlume() {
    console.log('[Simulation] Расчёт...');
    
    try {
        if (AppState.sources.length === 0) throw new Error('Нет источников');
        if (AppState.weather.windSpeed <= 0) throw new Error('Ветер = 0');
        
        const results = {
            timestamp: new Date().toISOString(),
            weather: { ...AppState.weather },
            sources: [],
            totalMaxConcentration: 0,
            dangerZones: []
        };
        
        AppState.sources.forEach(source => {
            const H = calculateEffectiveStackHeight(source);
            const plumeData = calculatePlumeField(source, AppState.weather);
            const pdk = PDK_LIMITS[source.substance] || 1.0;
            
            const dangerPoints = plumeData.grid.filter(p => p.concentration > pdk);
            const dangerZone = dangerPoints.length > 0 ? {
                exists: true,
                maxDistance: Math.max(...dangerPoints.map(p => p.x)),
                maxConcentration: Math.max(...dangerPoints.map(p => p.concentration))
            } : { exists: false };
            
            results.sources.push({
                sourceId: source.id,
                sourceName: source.name,
                substance: source.substance,
                plumeData,
                effectiveHeight: H,
                pdk,
                dangerZone
            });
            
            if (plumeData.maxValues.concentration > results.totalMaxConcentration) {
                results.totalMaxConcentration = plumeData.maxValues.concentration;
            }
            
            if (dangerZone.exists) results.dangerZones.push({ sourceId: source.id, ...dangerZone });
        });
        
        AppState.simulation.plumeData = results;
        console.log('[Simulation] Готово, max:', results.totalMaxConcentration.toFixed(4));
        return results;
        
    } catch (error) {
        console.error('[Simulation]', error);
        EventBus.emit('simulationError', { message: error.message });
        return null;
    }
}