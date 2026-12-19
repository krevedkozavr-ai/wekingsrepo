import * as THREE from 'three';

let ambientLight = null;
let dirLight = null;
let eventUnsubscribers = [];

export function init(worldState, eventBus, settings) {
    console.log('Day/night module initialized');
    const scene = worldState.get('renderer.scene');
    
    if (!scene) {
        console.error('Scene not found! Make sure m_renderer is activated first.');
        return;
    }

    // Ambient light (общее освещение)
    ambientLight = new THREE.AmbientLight(0xffffff, settings.ambient_intensity || 0.6);
    scene.add(ambientLight);

    // Directional light (солнце)
    dirLight = new THREE.DirectionalLight(0xffffff, settings.sun_intensity || 0.8);
    dirLight.position.set(
        settings.sun_x || 50,
        settings.sun_y || 50,
        settings.sun_z || 100
    );
    scene.add(dirLight);

    console.log('Sun and ambient light added to scene');
}

export function onSettingsChanged(newSettings) {
    if (ambientLight) {
        ambientLight.intensity = newSettings.ambient_intensity || 0.6;
    }
    if (dirLight) {
        dirLight.intensity = newSettings.sun_intensity || 0.8;
        dirLight.position.set(
            newSettings.sun_x || 50,
            newSettings.sun_y || 50,
            newSettings.sun_z || 100
        );
    }
}

export function update(deltaTime) {}

export function destroy() {
    console.log('Day/night module destroyed');
    if (ambientLight) ambientLight.parent.remove(ambientLight);
    if (dirLight) dirLight.parent.remove(dirLight);
    eventUnsubscribers.forEach(u => u());
}