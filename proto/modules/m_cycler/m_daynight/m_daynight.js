import * as THREE from 'three';

let ambientLight = null;
let dirLight = null;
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
    dirLight = new THREE.DirectionalLight(0xffffff, 0); // Начальная интенсивность будет рассчитана
    scene.add(dirLight);

    // Подписка на тики времени для обновления положения солнца
    const unsubscribeTimeTick = eventBus.subscribe('TIME_TICK', updateTimeOfDay);
    eventUnsubscribers.push(unsubscribeTimeTick);

    // Первоначальная синхронизация
    updateTimeOfDay();
    
    console.log('Sun and ambient light added to scene, subscribed to TIME_TICK');
}

function updateTimeOfDay() {
    if (!worldStateRef || !settingsRef || !dirLight || !ambientLight) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined) return;

    const radius = settingsRef.sun_radius || 100;
    const angle = time.day_progress * Math.PI * 2;

    // Z-up ориентация: X = Восток, Y = Север, Z = Верх
    // В 0.5 (полдень) angle = PI, sin(PI)=0, -cos(PI)=1 -> x=0, z=radius (зенит)
    // В 0.25 (рассвет) angle = PI/2, sin(PI/2)=1, -cos(PI/2)=0 -> x=radius, z=0 (горизонт)
    const sunX = radius * Math.sin(angle);
    const sunZ = -radius * Math.cos(angle);
    const sunY = 0; // Пока без наклона по оси Y (север-юг)

    dirLight.position.set(sunX, sunY, sunZ);

    // Плавный фактор освещенности: 1.0 в полдень, 0.0 в полночь
    const daylightFactor = Math.max(0, -Math.cos(angle));

    dirLight.intensity = daylightFactor * (settingsRef.sun_intensity || 1.2);
    
    const ambientNight = settingsRef.ambient_intensity_night || 0.1;
    const ambientDay = settingsRef.ambient_intensity_day || 0.6;
    ambientLight.intensity = ambientNight + daylightFactor * (ambientDay - ambientNight);
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    // Принудительно обновляем состояние при смене настроек
    updateTimeOfDay();
}

export function update(deltaTime) {
    // Логика перенесена в обработчик события TIME_TICK для оптимизации
    // (нет необходимости пересчитывать каждый кадр, если время не изменилось)
}

export function destroy() {
    console.log('Day/night module destroyed');
    if (ambientLight && ambientLight.parent) ambientLight.parent.remove(ambientLight);
    if (dirLight && dirLight.parent) dirLight.parent.remove(dirLight);
    
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
}