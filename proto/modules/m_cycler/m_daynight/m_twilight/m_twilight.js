import * as THREE from 'three';

let eventUnsubscribers = [];
let worldStateRef = null;
let settingsRef = null;

export function init(worldState, eventBus, settings) {
    console.log('Twilight module initialized');
    worldStateRef = worldState;
    settingsRef = settings;

    if (!settings.enabled) {
        console.log('Twilight module disabled');
        return;
    }

    // Подписка на тики времени
    const unsubscribeTimeTick = eventBus.subscribe('TIME_TICK', updateTwilight);
    eventUnsubscribers.push(unsubscribeTimeTick);

    // Первоначальная синхронизация
    updateTwilight();
    
    console.log('Twilight module active, subscribed to TIME_TICK');
}

function updateTwilight() {
    if (!worldStateRef || !settingsRef || !settingsRef.enabled) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined) return;

    const sunMesh = worldStateRef.get('daynight.sunMesh');
    const dirLight = worldStateRef.get('daynight.dirLight');
    const ambientLight = worldStateRef.get('daynight.ambientLight');

    if (!sunMesh || !dirLight || !ambientLight) return;

    const seasonIndex = time.season_index;
    const seasonConfig = settingsRef.seasons[String(seasonIndex)];
    if (!seasonConfig) return;

    const daylightHours = time.daylight_hours;
    const twilightDuration = (daylightHours / 24) * seasonConfig.twilight_duration_factor;
    
    const dayFraction = daylightHours / 24;
    const dawnStart = 0.5 - dayFraction / 2 - twilightDuration;
    const dawnEnd = 0.5 - dayFraction / 2;
    const dayEnd = 0.5 + dayFraction / 2;
    const duskEnd = dayEnd + twilightDuration;

    let phase, progress;
    const dayProgress = time.day_progress;

    if (dayProgress < dawnStart) {
        phase = 'night';
        progress = 0;
    } else if (dayProgress < dawnEnd) {
        phase = 'dawn';
        progress = (dayProgress - dawnStart) / twilightDuration;
    } else if (dayProgress < dayEnd) {
        phase = 'day';
        progress = 0;
    } else if (dayProgress < duskEnd) {
        phase = 'dusk';
        progress = (dayProgress - dayEnd) / twilightDuration;
    } else {
        phase = 'night';
        progress = 0;
    }

    let color;
    if (phase === 'dawn') {
        color = interpolateColors(seasonConfig.dawn_colors, progress);
    } else if (phase === 'dusk') {
        color = interpolateColors(seasonConfig.dusk_colors, progress);
    } else if (phase === 'day') {
        color = new THREE.Color('#ffffff');
    } else {
        color = new THREE.Color('#1a1a3e');
    }

    // Применяем цвет к объектам
    sunMesh.material.color.copy(color);
    dirLight.color.copy(color);
    
    // Ambient чуть темнее и сдвинут к синему ночью
    const ambientColor = color.clone();
    if (phase === 'night') {
        ambientColor.multiplyScalar(0.3);
    } else {
        ambientColor.multiplyScalar(0.7);
    }
    ambientLight.color.copy(ambientColor);
}

function interpolateColors(colorStops, progress) {
    if (!colorStops || colorStops.length === 0) return new THREE.Color('#ffffff');
    
    // Находим два ближайших стопа
    let lower = colorStops[0];
    let upper = colorStops[colorStops.length - 1];

    for (let i = 0; i < colorStops.length - 1; i++) {
        if (progress >= colorStops[i].position && progress <= colorStops[i + 1].position) {
            lower = colorStops[i];
            upper = colorStops[i + 1];
            break;
        }
    }

    // Интерполяция между ними
    const range = upper.position - lower.position;
    const t = range === 0 ? 0 : (progress - lower.position) / range;

    const color1 = new THREE.Color(lower.color);
    const color2 = new THREE.Color(upper.color);

    return color1.lerp(color2, t);
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    updateTwilight();
}

export function update(deltaTime) {
    // Логика в обработчике события TIME_TICK
}

export function destroy() {
    console.log('Twilight module destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
}