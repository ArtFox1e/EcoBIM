/**
 * EcoPlume Designer — Визуализация плюма (ИСПРАВЛЕНА ДИСТАНЦИЯ)
 * Теперь дистанция распространения корректно меняется при изменении параметров
 */

let plumeBillboards = [];

function initVisualization() {
    console.log('[Visualization] Инициализирован (обновлённая версия)');
    EventBus.on('renderPlumeOnMap', renderPlumeVisualization);
    EventBus.on('clearPlume', clearPlumeVisualization);
}

function renderPlumeVisualization(data) {
    const { viewer, results } = data;
    if (!viewer || !results || !results.sources) {
        console.warn('[Visualization] Нет данных для рендера');
        return;
    }
    
    clearPlumeVisualization();
    
    console.log(`[Visualization] Рендер ${results.sources.length} источников`);

    const sprite = createPlumeSprite();

    results.sources.forEach(src => {
        const source = AppState.sources.find(s => s.id === src.sourceId);
        if (!source) return;

        const factory = AppState.factories.find(f => f.id === source.factoryId);
        if (!factory) return;

        const sLat = factory.stackPosition ? factory.stackPosition.lat : factory.position.lat;
        const sLon = factory.stackPosition ? factory.stackPosition.lon : factory.position.lon;
        const sAlt = factory.stackPosition ? factory.stackPosition.alt : (factory.position.altitude || 0) + 65;

        const { grid, maxValues, parameters } = src.plumeData;
        const maxC = maxValues.concentration;

        if (!grid || grid.length === 0) {
            console.warn(`[Visualization] Пустая сетка для ${src.sourceName}`);
            return;
        }

        // Фильтруем значимые точки (увеличен порог видимости)
        const threshold = maxC * 0.008; // было 0.01 — теперь чуть больше точек на большом расстоянии
        const significant = grid.filter(p => p.concentration >= threshold);

        console.log(`[Visualization] ${src.sourceName}: ${significant.length} точек, maxC = ${maxC.toFixed(3)} мг/м³, maxX = ${maxValues.x.toFixed(0)} м`);

        if (significant.length === 0) return;

        const billboards = new Cesium.BillboardCollection({ scene: viewer.scene });

        significant.forEach(p => {
            const color = getConcentrationColor(p.concentration, maxC, source.filterEfficiency || 0);
            // Масштаб сильнее зависит от расстояния и концентрации
            const scale = 6 + (p.concentration / maxC) * 32;

            const worldPos = calculateWorldPosition(
                sLon, sLat, sAlt,
                p.x, p.y, p.z,
                parameters.windDir
            );

            billboards.add({
                position: worldPos,
                image: sprite,
                scale: scale,
                color: color,
                translucencyByDistance: new Cesium.NearFarScalar(100, 1.0, 12000, 0.05)
            });
        });

        viewer.scene.primitives.add(billboards);
        plumeBillboards.push(billboards);

        // Зона превышения ПДК — теперь точнее отражает реальную дистанцию
        if (src.dangerZone && src.dangerZone.exists) {
            const windRad = Cesium.Math.toRadians(parameters.windDir);
            const dangerDist = src.dangerZone.maxDistance || parameters.xMax || 1000;

            viewer.entities.add({
                name: 'Зона ПДК: ' + src.sourceName,
                position: Cesium.Cartesian3.fromDegrees(sLon, sLat),
                ellipse: {
                    semiMajorAxis: dangerDist,
                    semiMinorAxis: dangerDist * 0.25,
                    rotation: windRad,
                    material: Cesium.Color.RED.withAlpha(0.13),
                    outline: true,
                    outlineColor: Cesium.Color.RED.withAlpha(0.45),
                    outlineWidth: 2.5,
                    height: 8
                },
                isPlume: true
            });
        }
    });

    // Принудительное обновление сцены
    if (viewer.scene) {
        viewer.scene.requestRender();
    }

    console.log('[Visualization] Рендеринг завершён — дистанция должна обновиться');
}

function createPlumeSprite() {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
}

function getConcentrationColor(C, maxC, filterEfficiency = 0) {
    const ratio = maxC > 0 ? Math.min(C / maxC, 1) : 0;

    const colors = [
        { r: 0.2,  g: 0.8,  b: 0.2,  baseAlpha: 0.48 },
        { r: 0.95, g: 0.9,  b: 0.15, baseAlpha: 0.68 },
        { r: 0.98, g: 0.6,  b: 0.12, baseAlpha: 0.80 },
        { r: 0.96, g: 0.35, b: 0.25, baseAlpha: 0.88 },
        { r: 0.75, g: 0.2,  b: 0.95, baseAlpha: 0.93 }
    ];

    let idx = Math.floor(ratio * (colors.length - 1));
    idx = Math.min(Math.max(0, idx), colors.length - 1);

    const c = colors[idx];
    let alpha = c.baseAlpha + ratio * 0.38;

    const filterFactor = (100 - filterEfficiency) / 100;
    alpha *= (0.58 + filterFactor * 0.42);

    alpha = Math.max(0.42, Math.min(0.96, alpha));

    return new Cesium.Color(c.r, c.g, c.b, alpha);
}

function calculateWorldPosition(sLon, sLat, sAlt, x, y, z, windDir) {
    const windRad = Cesium.Math.toRadians(windDir + 180);

    const xRot = x * Math.cos(windRad) - y * Math.sin(windRad);
    const yRot = x * Math.sin(windRad) + y * Math.cos(windRad);

    const latScale = 111120;
    const lonScale = 111120 * Math.cos(Cesium.Math.toRadians(sLat));

    return Cesium.Cartesian3.fromDegrees(
        sLon + xRot / lonScale,
        sLat + yRot / latScale,
        sAlt + Math.max(z, 5)
    );
}

function clearPlumeVisualization() {
    plumeBillboards.forEach(b => {
        try { if (b && b.destroy) b.destroy(); } catch(e) {}
    });
    plumeBillboards = [];

    const viewer = typeof getViewer === 'function' ? getViewer() : null;
    if (viewer && viewer.entities) {
        const toRemove = viewer.entities.values.filter(e => e.isPlume === true);
        toRemove.forEach(e => { try { viewer.entities.remove(e); } catch(e) {} });
    }

    console.log('[Visualization] Старый плюм полностью очищен');
}

async function captureScreenshot() {
    const viewer = typeof getViewer === 'function' ? getViewer() : null;
    if (!viewer) return null;
    try {
        return viewer.scene.canvas.toDataURL('image/png');
    } catch(e) {
        return null;
    }
}