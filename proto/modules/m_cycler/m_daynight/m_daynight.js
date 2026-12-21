import * as THREE from 'three';

let ambientLight = null;
let dirLight = null;
let sunMesh = null;
let eventUnsubscribers = [];
let worldStateRef = null;
let settingsRef = null;

export function init(worldState, eventBus, settings) {
    console.log('Day/night module initialized');
    worldStateRef = worldState;
    settingsRef = settings;

    const scene = worldState.get('renderer.scene');
    if (!scene) {
        console.error('Scene not found! Make sure m_renderer is activated first.');
        return;
    }

    // Ambient light (общее освещение)
    ambientLight = new THREE.AmbientLight(0xffffff, settings.ambient_intensity_night || 0.1);
    scene.add(ambientLight);

    // Directional light (солнце)
    dirLight = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(dirLight);

    // Визуальное солнце (mesh)
    const sunGeometry = new THREE.SphereGeometry(settings.sun_size || 5, 16, 16);
    const sunMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(settings.sun_color || '#ffffcc')
    });
    sunMesh = new THREE.Mesh(sunGeometry, sunMaterial);
    scene.add(sunMesh);

    // Сохраняем ссылки в WorldState для подмодулей
    worldState.set('daynight.sunMesh', sunMesh);
    worldState.set('daynight.dirLight', dirLight);
    worldState.set('daynight.ambientLight', ambientLight);

    // Подписка на тики времени для обновления положения солнца
    const unsubscribeTimeTick = eventBus.subscribe('TIME_TICK', updateTimeOfDay);
    eventUnsubscribers.push(unsubscribeTimeTick);

    // Первоначальная синхронизация
    updateTimeOfDay();
    
    console.log('Sun (light + mesh) and ambient light added to scene, subscribed to TIME_TICK');
}

function updateTimeOfDay() {
    if (!worldStateRef || !settingsRef || !dirLight || !ambientLight || !sunMesh) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined) return;

    const radius = settingsRef.sun_radius || 100;
    const angle = time.day_progress * Math.PI * 2;

    // Z-up ориентация: X = Восток, Y = Север, Z = Верх
    const sunX = radius * Math.sin(angle);
    const sunZ = -radius * Math.cos(angle);
    const sunY = 0;

    // Обновляем позицию directional light
    dirLight.position.set(sunX, sunY, sunZ);

    // Обновляем позицию визуального солнца (совпадает с light)
    sunMesh.position.set(sunX, sunY, sunZ);

    // Плавный фактор освещенности: 1.0 в полдень, 0.0 в полночь
    const daylightFactor = Math.max(0, -Math.cos(angle));

    dirLight.intensity = daylightFactor * (settingsRef.sun_intensity || 1.2);
    
    const ambientNight = settingsRef.ambient_intensity_night || 0.1;
    const ambientDay = settingsRef.ambient_intensity_day || 0.6;
    ambientLight.intensity = ambientNight + daylightFactor * (ambientDay - ambientNight);
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    
    // Обновляем цвет солнца если изменился
    if (sunMesh && newSettings.sun_color) {
        sunMesh.material.color.set(newSettings.sun_color);
    }
    
    // Обновляем размер солнца если изменился
    if (sunMesh && newSettings.sun_size) {
        sunMesh.geometry.dispose();
        sunMesh.geometry = new THREE.SphereGeometry(newSettings.sun_size, 16, 16);
    }
    
    updateTimeOfDay();
}

export function update(deltaTime) {
    // Логика перенесена в обработчик события TIME_TICK
}

export function destroy() {
    console.log('Day/night module destroyed');
    if (ambientLight && ambientLight.parent) ambientLight.parent.remove(ambientLight);
    if (dirLight && dirLight.parent) dirLight.parent.remove(dirLight);
    if (sunMesh && sunMesh.parent) {
        sunMesh.parent.remove(sunMesh);
        sunMesh.geometry.dispose();
        sunMesh.material.dispose();
    }
    
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
}