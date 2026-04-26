/**
 * ============================================
 * EcoPlume Designer — Геопространственный модуль
 * ============================================
 */

// ============================================
// ТОКЕН CESIUM ION — ВСТАВЬТЕ СВОЙ!
// ============================================
const CESIUM_ION_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJlNmM3YjBjNS1iYTM1LTQyNmQtYjliOS04YTIzNGIxNTg5YTIiLCJpZCI6NDIzNzY1LCJpYXQiOjE3NzcyMTIyMjJ9.OlATyScrNzO-V55GRiyzKbS2XuMwKS62ahyHdX_uJGA'; // <-- ЗАМЕНИТЕ!

let viewer = null;
let isPickingLocation = false;
let screenSpaceHandler = null;

// ============================================
// ИНИЦИАЛИЗАЦИЯ — ПРОСТОЙ ВАРИАНТ (ПЛОСКАЯ КАРТА)
// ============================================
async function initMap() {
    console.log('[Map] Инициализация Cesium (плоский режим без рельефа)...');
    
    Cesium.Ion.defaultAccessToken = CESIUM_ION_TOKEN;

    try {
        // Простой OSM провайдер
        const imageryProvider = new Cesium.OpenStreetMapImageryProvider({
            url: 'https://a.tile.openstreetmap.org/'
        });

        // === ПЛОСКАЯ КАРТА — БЕЗ РЕЛЬЕФА ===
        const terrainProvider = new Cesium.EllipsoidTerrainProvider();

        viewer = new Cesium.Viewer('cesiumContainer', {
            imageryProvider: imageryProvider,
            terrainProvider: terrainProvider,   // ← Плоский terrain

            baseLayerPicker: false,
            geocoder: false,
            homeButton: true,
            sceneModePicker: true,
            navigationHelpButton: false,
            animation: false,
            timeline: false,
            fullscreenButton: false,
            vrButton: false,
            infoBox: false,
            selectionIndicator: false,
        });

        // Дополнительные настройки для чистого вида
        const globe = viewer.scene.globe;
        globe.showGroundAtmosphere = false;
        globe.showWaterEffect = false;
        globe.enableLighting = false;
        globe.depthTestAgainstTerrain = false;   // важно для плоской карты

        viewer.scene.imageryLayers.removeAll();
        viewer.scene.imageryLayers.addImageryProvider(imageryProvider);

        globe.baseColor = Cesium.Color.fromCssColorString('#a0c0a0');

        viewer.scene.skyBox.show = false;
        viewer.scene.backgroundColor = new Cesium.Color(0.15, 0.22, 0.35, 1.0);

        setupMouseHandlers();

        // Подписки событий...
        EventBus.on('locationChanged', (loc) => flyToLocation(loc.latitude, loc.longitude));
        EventBus.on('factoryAdded', (factory) => addFactoryEntity(factory));
        EventBus.on('factorySelected', (factoryId) => highlightFactory(factoryId));
        EventBus.on('factoryRemoved', (factoryId) => removeFactoryEntity(factoryId));
        EventBus.on('sourcesUpdated', (sources) => updateSourceEntities(sources));
        
        EventBus.on('renderPlumeOnMap', (data) => {
            if (typeof renderPlumeVisualization === 'function') renderPlumeVisualization(data);
        });
        EventBus.on('clearPlume', () => {
            if (typeof clearPlumeVisualization === 'function') clearPlumeVisualization();
        });

        flyToLocation(AppState.location.latitude, AppState.location.longitude, 12000);

        console.log('[Map] Cesium загружен в ПЛОСКОМ режиме (без рельефа)');

    } catch (error) {
        console.error('[Map] Ошибка инициализации:', error);
        // fallback тоже плоский
        viewer = new Cesium.Viewer('cesiumContainer', {
            imageryProvider: false,
            terrainProvider: new Cesium.EllipsoidTerrainProvider(),
            // ... остальные настройки
        });
    }
}

// ============================================
// НАВИГАЦИЯ
// ============================================
function flyToLocation(lat, lon, height = 2000, duration = 2) {
    if (!viewer) return;
    
    viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
        orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-35),
            roll: 0
        },
        duration: duration
    });
    
    updateCoordsDisplay(lat, lon);
}

function enableLocationPicking() {
    isPickingLocation = true;
    document.body.style.cursor = 'crosshair';
    updateStatus('Кликните по карте', 'loading');
}

// ============================================
// ОБРАБОТЧИКИ МЫШИ
// ============================================
function setupMouseHandlers() {
    screenSpaceHandler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);
    
    // КЛИК — выбор точки или объекта
    screenSpaceHandler.setInputAction((click) => {
        const ray = viewer.camera.getPickRay(click.position);
        const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
        
        if (!cartesian) return;
        
        const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
        const lat = Cesium.Math.toDegrees(cartographic.latitude);
        const lon = Cesium.Math.toDegrees(cartographic.longitude);
        const height = cartographic.height;
        
        // Режим выбора локации
        if (isPickingLocation) {
            isPickingLocation = false;
            document.body.style.cursor = 'default';
            
            document.getElementById('inputLat').value = lat.toFixed(4);
            document.getElementById('inputLon').value = lon.toFixed(4);
            
            EventBus.emit('locationChanged', { latitude: lat, longitude: lon, altitude: height });
            updateStatus('Локация выбрана', 'info');
            return;
        }
        
        // Обычный клик — обновляем координаты в статусе
        updateCoordsDisplay(lat, lon);
        
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    
    // ДВИЖЕНИЕ МЫШИ — координаты
    screenSpaceHandler.setInputAction((movement) => {
        const ray = viewer.camera.getPickRay(movement.endPosition);
        const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
        if (cartesian) {
            const carto = Cesium.Cartographic.fromCartesian(cartesian);
            updateCoordsDisplay(
                Cesium.Math.toDegrees(carto.latitude),
                Cesium.Math.toDegrees(carto.longitude)
            );
        }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
}

// ============================================
// ЗАВОДЫ (3D-МОДЕЛИ)
// ============================================
const factoryEntities = new Map(); // Map<id, entity>

function addFactoryEntity(factory) {
    if (!viewer) return;
    
    const { id, name, position, isProcedural } = factory;
    const lat = position.lat;
    const lon = position.lon;
    const alt = position.altitude || 0;
    
    // Удаляем старый если есть
    removeFactoryEntity(id);
    
    if (isProcedural) {
        // ПРОЦЕДУРНЫЙ ЗАВОД: здание + труба + площадка
        const buildingH = 25;
        const buildingW = 30;
        const buildingL = 50;
        const stackH = 40;
        const stackR = 1.5;
        
        // Группа сущностей для этого завода
        const entities = [];
        
        // 1. Здание
        const building = viewer.entities.add({
            factoryId: id,
            name: name,
            position: Cesium.Cartesian3.fromDegrees(lon, lat, alt + buildingH),
            box: {
                dimensions: new Cesium.Cartesian3(buildingW, buildingL, buildingH),
                material: new Cesium.Color(0.4, 0.45, 0.5, 0.9),
                outline: true,
                outlineColor: Cesium.Color.DARKSLATEGRAY,
                outlineWidth: 2
            },
            label: {
                text: name,
                font: 'bold 14px sans-serif',
                fillColor: Cesium.Color.WHITE,
                outlineColor: Cesium.Color.BLACK,
                outlineWidth: 3,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                pixelOffset: new Cesium.Cartesian2(0, -buildingH/2 - 10),
                showBackground: true,
                backgroundColor: new Cesium.Color(0.1, 0.15, 0.25, 0.8),
                backgroundPadding: new Cesium.Cartesian2(8, 4)
            }
        });
        entities.push(building);
        
        // 2. Труба (СМЕЩЕНА от центра здания!)
        const stackLat = lat + 0.00015; // ~15м севернее
        const stackLon = lon + 0.0001;  // ~10м восточнее
        
        const stack = viewer.entities.add({
            factoryId: id,
            name: name + ' — труба',
            position: Cesium.Cartesian3.fromDegrees(stackLon, stackLat, alt + buildingH + stackH/2),
            cylinder: {
                length: stackH,
                topRadius: stackR,
                bottomRadius: stackR * 1.3,
                material: new Cesium.Color(0.6, 0.6, 0.65, 0.95),
                outline: true,
                outlineColor: Cesium.Color.GRAY
            }
        });
        entities.push(stack);
        
        // Сохраняем позицию трубы для источников!
        factory.stackPosition = { lat: stackLat, lon: stackLon, alt: alt + buildingH + stackH };
        
        // 3. Площадка под завод
        const pad = viewer.entities.add({
            factoryId: id,
            position: Cesium.Cartesian3.fromDegrees(lon, lat, alt + 0.2),
            ellipse: {
                semiMinorAxis: 40,
                semiMajorAxis: 40,
                material: new Cesium.Color(0.3, 0.35, 0.4, 0.3),
                outline: true,
                outlineColor: new Cesium.Color(0.3, 0.35, 0.4, 0.6),
                outlineWidth: 2,
                heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND
            }
        });
        entities.push(pad);
        
        factoryEntities.set(id, entities);
        
    } else {
        // GLB-МОДЕЛЬ
        const entity = viewer.entities.add({
            factoryId: id,
            name: name,
            position: Cesium.Cartesian3.fromDegrees(lon, lat, alt),
            model: {
                uri: factory.modelUrl,
                scale: 1.0,
                minimumPixelSize: 64,
                maximumScale: 100,
                shadows: Cesium.ShadowMode.ENABLED
            },
            label: {
                text: name,
                font: 'bold 14px sans-serif',
                fillColor: Cesium.Color.WHITE,
                outlineColor: Cesium.Color.BLACK,
                outlineWidth: 3,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                pixelOffset: new Cesium.Cartesian2(0, -30),
                showBackground: true,
                backgroundColor: new Cesium.Color(0.1, 0.15, 0.25, 0.8)
            }
        });
        
        factoryEntities.set(id, [entity]);
    }
    
    // Выделяем если выбран
    if (AppState.selectedFactory === id) {
        highlightFactory(id);
    }
}

function removeFactoryEntity(factoryId) {
    const entities = factoryEntities.get(factoryId);
    if (entities) {
        entities.forEach(e => viewer.entities.remove(e));
        factoryEntities.delete(factoryId);
    }
}

function highlightFactory(factoryId) {
    // Сбрасываем все подсветки
    factoryEntities.forEach((entities, id) => {
        entities.forEach(e => {
            if (e.box) {
                e.box.material = new Cesium.Color(0.4, 0.45, 0.5, 0.9);
            }
        });
    });
    
    // Подсвечиваем выбранный
    const selected = factoryEntities.get(factoryId);
    if (selected) {
        selected.forEach(e => {
            if (e.box) {
                e.box.material = new Cesium.Color(0.2, 0.6, 0.9, 0.95); // синий
            }
        });
    }
}

// ============================================
// ИСТОЧНИКИ ЗАГРЯЗНЕНИЯ
// ============================================
const sourceEntities = new Map();

function updateSourceEntities(sources) {
    // Удаляем все старые
    sourceEntities.forEach((entities, id) => {
        entities.forEach(e => viewer.entities.remove(e));
    });
    sourceEntities.clear();
    
    // Создаём новые
    sources.forEach(source => addSourceEntity(source));
}

function addSourceEntity(source) {
    if (!viewer) return;
    
    const factory = AppState.factories.find(f => f.id === source.factoryId);
    if (!factory) return;
    
    // ИСПРАВЛЕНО: используем позицию ТРУБЫ, а не центра завода!
    let pos;
    if (factory.stackPosition) {
        pos = factory.stackPosition;
    } else {
        // Fallback — центр завода + высота
        pos = {
            lat: factory.position.lat,
            lon: factory.position.lon,
            alt: (factory.position.altitude || 0) + 65 // 25 здание + 40 труба
        };
    }
    
    const entities = [];
    const color = getSubstanceColor(source.substance);
    
    // 1. Сфера на выходе трубы (эмиттер)
    const emitter = viewer.entities.add({
        sourceId: source.id,
        factoryId: source.factoryId,
        name: source.name,
        position: Cesium.Cartesian3.fromDegrees(pos.lon, pos.lat, pos.alt),
        ellipsoid: {
            radii: new Cesium.Cartesian3(2, 2, 2),
            material: new Cesium.Color(color.r, color.g, color.b, 0.9),
            outline: true,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 2
        }
    });
    entities.push(emitter);
    
    // 2. Линия трубы (от здания до эмиттера)
    const buildingTop = pos.alt - 40; // высота здания
    const pipe = viewer.entities.add({
        sourceId: source.id,
        polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                pos.lon, pos.lat, buildingTop,
                pos.lon, pos.lat, pos.alt
            ]),
            width: 4,
            material: new Cesium.PolylineGlowMaterialProperty({
                glowPower: 0.3,
                color: new Cesium.Color(color.r, color.g, color.b, 0.8)
            })
        }
    });
    entities.push(pipe);
    
    // 3. Метка с параметрами
    const label = viewer.entities.add({
        sourceId: source.id,
        position: Cesium.Cartesian3.fromDegrees(pos.lon, pos.lat, pos.alt + 8),
        label: {
            text: `${source.name}\nQ: ${(source.effectiveQ || source.q).toFixed(1)} г/с`,
            font: '12px sans-serif',
            fillColor: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -5),
            showBackground: true,
            backgroundColor: new Cesium.Color(0, 0, 0, 0.7),
            backgroundPadding: new Cesium.Cartesian2(6, 4)
        }
    });
    entities.push(label);
    
    sourceEntities.set(source.id, entities);
}

function getSubstanceColor(substanceId) {
    const colors = {
        'pm25': { r: 0.66, g: 0.33, b: 0.97 },  // фиолетовый
        'pm10': { r: 0.49, g: 0.23, b: 0.93 },  // тёмно-фиолетовый
        'so2':  { r: 0.98, g: 0.55, b: 0.10 },  // оранжевый
        'nox':  { r: 0.93, g: 0.27, b: 0.27 },  // красный
        'co':   { r: 0.92, g: 0.85, b: 0.20 },  // жёлтый
        'co2':  { r: 0.13, g: 0.55, b: 0.13 },  // зелёный
        'h2s':  { r: 0.86, g: 0.15, b: 0.15 },  // тёмно-красный
        'nh3':  { r: 0.23, g: 0.51, b: 0.96 },  // синий
    };
    return colors[substanceId] || { r: 1, g: 0, b: 0 };
}

// ============================================
// ВСПОМОГАТЕЛЬНЫЕ
// ============================================
function getViewer() {
    return viewer;
}