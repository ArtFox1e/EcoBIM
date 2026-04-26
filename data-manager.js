/**
 * ============================================
 * EcoPlume Designer — Data Manager
 * ============================================
 */

function initDataManager() {
    console.log('[DataManager] Инициализирован');
}

function createProjectSnapshot() {
    return {
        version: '1.0',
        exportDate: new Date().toISOString(),
        application: 'EcoPlume Designer',
        project: { ...AppState.project, modifiedAt: new Date().toISOString() },
        location: { ...AppState.location },
        weather: { ...AppState.weather },
        factories: AppState.factories.map(f => ({...f, modelUrl: f.isProcedural ? null : null})),
        sources: AppState.sources.map(s => ({...s})),
        simulation: AppState.simulation.plumeData ? {
            timestamp: AppState.simulation.plumeData.timestamp,
            totalMaxConcentration: AppState.simulation.plumeData.totalMaxConcentration,
            sources: AppState.simulation.plumeData.sources.map(s => ({
                sourceId: s.sourceId, sourceName: s.sourceName,
                maxConcentration: s.plumeData.maxValues.concentration,
                maxDistance: s.plumeData.maxValues.x,
                pdkExceeded: s.plumeData.maxValues.concentration > s.pdk
            }))
        } : null
    };
}

function loadProjectFromJson(data) {
    try {
        AppState.project = {name: data.project?.name || 'Загруженный', createdAt: data.project?.createdAt || new Date().toISOString(), modifiedAt: new Date().toISOString()};
        if (data.location) AppState.location = data.location;
        if (data.weather) AppState.weather = data.weather;
        AppState.factories = (data.factories || []).map(f => ({...f, isProcedural: f.isProcedural !== false, modelUrl: null}));
        AppState.sources = (data.sources || []).map(s => ({...s}));
        AppState.selectedFactory = null;
        AppState.selectedSource = null;
        AppState.simulation.plumeData = null;
        EventBus.emit('projectLoaded', data);
        return true;
    } catch(e) {
        console.error(e);
        return false;
    }
}

function generateReport() {
    if (!AppState.simulation.plumeData) { alert('Сначала запустите симуляцию'); return; }
    
    const d = AppState.simulation.plumeData;
    const date = new Date().toLocaleString('ru-RU');
    
    const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="UTF-8"><title>Отчёт</title>
<style>
body{font-family:Arial,sans-serif;padding:40px;color:#1e293b;line-height:1.6}
.header{text-align:center;border-bottom:3px solid #3b82f6;padding-bottom:20px;margin-bottom:30px}
h1{color:#1e40af;font-size:24px} .subtitle{color:#64748b;font-size:14px}
.section{margin-bottom:24px} .section h2{color:#1e40af;font-size:16px;border-left:4px solid #3b82f6;padding-left:12px;margin-bottom:12px}
table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}
th{background:#3b82f6;color:white;padding:10px;text-align:left}
td{padding:8px 10px;border-bottom:1px solid #e2e8f0}
tr:nth-child(even){background:#f8fafc}
.danger{color:#dc2626;font-weight:600} .safe{color:#16a34a;font-weight:600}
.conclusion{background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:16px;margin-top:24px}
.footer{margin-top:40px;text-align:center;color:#94a3b8;font-size:11px;border-top:1px solid #e2e8f0;padding-top:16px}
@media print{body{padding:0}}
</style></head>
<body>
<div class="header"><h1>🌫️ EcoPlume Designer — Экологический отчёт</h1>
<div class="subtitle">Симуляция распространения загрязняющих веществ методом Gaussian Plume</div>
<p style="margin-top:12px;color:#94a3b8;font-size:12px">Проект: <strong>${AppState.project.name}</strong> | Дата: ${date}</p></div>

<div class="section"><h2>📍 Параметры локации</h2>
<p>Широта: <strong>${AppState.location.latitude.toFixed(6)}°</strong> | Долгота: <strong>${AppState.location.longitude.toFixed(6)}°</strong></p></div>

<div class="section"><h2>🌪️ Метеоусловия</h2>
<p>Ветер: <strong>${AppState.weather.windSpeed} м/с</strong>, направление <strong>${AppState.weather.windDirection}°</strong> | 
Устойчивость: <strong>${AppState.weather.stabilityClass}</strong> | 
Температура: <strong>${AppState.weather.temperature}°C</strong></p></div>

<div class="section"><h2>☢️ Результаты симуляции</h2>
${d.sources.map((s,i) => `
<h3 style="font-size:14px;margin:16px 0 8px;color:#475569">Источник ${i+1}: ${s.sourceName} (${s.substance.toUpperCase()})</h3>
<p>Эффективная высота: <strong>${s.effectiveHeight.toFixed(1)} м</strong> | 
Макс. концентрация: <strong class="${s.plumeData.maxValues.concentration > s.pdk ? 'danger' : 'safe'}">${s.plumeData.maxValues.concentration.toFixed(4)} мг/м³</strong> |
ПДК: <strong>${s.pdk} мг/м³</strong></p>
<table><thead><tr><th>Расстояние, м</th><th>Ось плюма</th><th>Поверхность</th><th>Статус</th></tr></thead>
<tbody>${s.plumeData.keyPoints.map(kp => {
const danger = kp.ground > s.pdk;
return `<tr><td>${kp.distance}</td><td>${kp.centerline.toFixed(4)}</td><td class="${danger ? 'danger' : ''}">${kp.ground.toFixed(4)}</td><td class="${danger ? 'danger' : 'safe'}">${danger ? '⚠️ Превышение' : '✓ Норма'}</td></tr>`;
}).join('')}</tbody></table>
`).join('')}</div>

<div class="conclusion"><h3>📝 Заключение</h3>
<p>${d.dangerZones.length > 0 ? `⚠️ <strong>Выявлены зоны превышения ПДК</strong> у ${d.dangerZones.length} источников. Рекомендуется установка фильтров.` : '✓ <strong>Превышений ПДК не выявлено.</strong> Параметры соответствуют нормативам.'}</p>
<p style="margin-top:8px;font-size:12px;color:#64748b">Отчёт сгенерирован автоматически программой EcoPlume Designer.<br>Методика: Gaussian Plume Model (Pasquill-Gifford).</p></div>

<div class="footer"><p>EcoPlume Designer v1.0 | Дипломная работа</p>
<button onclick="window.print()" style="margin-top:12px;padding:8px 24px;background:#3b82f6;color:white;border:none;border-radius:6px;cursor:pointer">🖨️ Печать / PDF</button></div>
</body></html>`;

    const w = window.open('', '_blank');
    w.document.write(html);
    w.document.close();
}

function exportConcentrationCSV() {
    if (!AppState.simulation.plumeData) { alert('Сначала запустите симуляцию'); return; }
    let csv = 'Источник,Вещество,Расстояние_м,Ось_мг_м3,Поверхность_мг_м3,ПДК,Превышение\n';
    AppState.simulation.plumeData.sources.forEach(s => {
        s.plumeData.keyPoints.forEach(kp => {
            const ex = kp.ground > s.pdk ? 'ДА' : 'Нет';
            csv += `${s.sourceName},${s.substance},${kp.distance},${kp.centerline.toFixed(6)},${kp.ground.toFixed(6)},${s.pdk},${ex}\n`;
        });
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `EcoPlume_концентрации_${Date.now()}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

async function exportScreenshot() {
    const dataUrl = await captureScreenshot();
    if (!dataUrl) { alert('Не удалось создать скриншот'); return; }
    const a = document.createElement('a');
    a.download = `EcoPlume_${Date.now()}.png`;
    a.href = dataUrl;
    a.click();
}