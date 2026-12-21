import * as THREE from 'three';

let moonsData = new Map();
let eventUnsubscribers = [];
let worldStateRef = null;
let eventBusRef = null;
let settingsRef = null;

export function init(worldState, eventBus, settings) {
    console.log('Moon module initialized (simplified two-force phase masking)');
    worldStateRef = worldState;
    eventBusRef = eventBus;
    settingsRef = settings;

    const scene = worldState.get('renderer.scene');
    if (!scene) {
        console.error('Scene not found! Make sure m_renderer is activated first.');
        return;
    }

    const moonsConfig = settings.moons || [];
    const stateMoons = [];

    moonsConfig.forEach(config => {
        createMoonVisuals(config, scene);
        stateMoons.push({ id: config.id, phase: 0.0, intensity: 0.0 });
    });

    worldState.set('moon.moons', stateMoons);

    const unsubscribeTimeTick = eventBus.subscribe('TIME_TICK', updateAllMoons);
    eventUnsubscribers.push(unsubscribeTimeTick);

    updateAllMoons();
    console.log(`Moons added to scene: ${moonsConfig.map(m => m.id).join(', ')}`);
}

function createMoonVisuals(config, scene) {
    const light = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(light);

    const geometry = new THREE.SphereGeometry(config.radius || 2.0, 16, 16);
    const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color(config.color || '#aaaaff')
    });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const pivot = new THREE.Object3D();
    const maskRadius = (config.radius || 2.0) * 1.01;
    const maskGeometry = new THREE.SphereGeometry(
        maskRadius, 16, 16,
        0, Math.PI,
        0, Math.PI
    );
    
    const darkness = config.mask_darkness !== undefined ? config.mask_darkness : 0.85;
    const maskBaseColor = new THREE.Color(config.mask_color || '#000000');
    const maskColor = maskBaseColor.clone().multiplyScalar(darkness);
    
    const maskMaterial = new THREE.MeshBasicMaterial({
        color: maskColor,
        side: THREE.FrontSide
    });
    const mask = new THREE.Mesh(maskGeometry, maskMaterial);
    
    // Поворачиваем маску так, чтобы её выпуклая часть смотрела вдоль локальной +Z pivot
    mask.rotation.x = -Math.PI / 2;
    
    pivot.add(mask);
    scene.add(pivot);

    moonsData.set(config.id, { mesh, pivot, mask, light, config, prevPhaseAngle: 0 });
}

function removeMoonVisuals(moonId) {
    const data = moonsData.get(moonId);
    if (!data) return;

    if (data.light && data.light.parent) data.light.parent.remove(data.light);
    if (data.mesh && data.mesh.parent) {
        data.mesh.parent.remove(data.mesh);
        data.mesh.geometry.dispose();
        data.mesh.material.dispose();
    }
    if (data.pivot && data.pivot.parent) {
        data.pivot.parent.remove(data.pivot);
    }
    if (data.mask && data.mask.geometry) {
        data.mask.geometry.dispose();
        data.mask.material.dispose();
    }
    moonsData.delete(moonId);
}

export function buildGUI(gui, settings) {
    settingsRef = settings;
    
    const addMoonButton = {
        addMoon: () => {
            const newId = `moon_${Date.now()}`;
            const newMoon = {
                id: newId,
                radius: 1.5,
                orbit_distance: 60,
                cycle_days: 7,
                light_intensity: 0.3,
                color: '#ffffff',
                mask_color: '#000000',
                mask_darkness: 0.85,
                orbit_direction: 1,
                phase_offset: 0,
                azimuth_offset: 0,
                visible: true
            };
            
            settingsRef.moons.push(newMoon);
            createMoonVisuals(newMoon, worldStateRef.get('renderer.scene'));
            updateWorldState();
            rebuildCurrentGUI();
        }
    };
    
    gui.add(addMoonButton, 'addMoon').name('+ Add Moon');

    settingsRef.moons.forEach((moonConfig, index) => {
        const folder = gui.addFolder(moonConfig.id);
        
        folder.add(moonConfig, 'visible').name('Visible').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'radius', 0.1, 5.0).name('Radius').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'orbit_distance', 10, 200).name('Orbit Dist').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'light_intensity', 0.0, 1.0).name('Light Intensity').onChange(() => onSettingsChanged(settingsRef));
        folder.addColor(moonConfig, 'color').name('Moon Color').onChange(() => onSettingsChanged(settingsRef));
        folder.addColor(moonConfig, 'mask_color').name('Mask Color').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'mask_darkness', 0.0, 1.0).name('Mask Darkness').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'phase_offset', 0, Math.PI * 2).name('Phase Offset').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'azimuth_offset', 0, Math.PI * 2).name('Azimuth (rad)').onChange(() => onSettingsChanged(settingsRef));
        
        const removeMoonButton = {
            removeMoon: () => {
                removeMoonVisuals(moonConfig.id);
                settingsRef.moons.splice(index, 1);
                updateWorldState();
                rebuildCurrentGUI();
            }
        };
        
        folder.add(removeMoonButton, 'removeMoon').name('✕ Remove');
    });
}

function rebuildCurrentGUI() {
    if (window.openModuleSettings && window.currentModuleForGUI) {
        window.openModuleSettings(window.currentModuleForGUI);
    }
}

function updateWorldState() {
    const stateMoons = settingsRef.moons.map(config => ({
        id: config.id,
        phase: 0.0,
        intensity: 0.0
    }));
    worldStateRef.set('moon.moons', stateMoons);
}

function updateAllMoons() {
    if (!worldStateRef || !settingsRef || moonsData.size === 0) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined || time.day === undefined) return;

    const sunAngle = time.day_progress * Math.PI * 2;
    const sunMesh = worldStateRef.get('daynight.sunMesh');
    
    const sunPos = sunMesh ? sunMesh.position.clone() : new THREE.Vector3(0, 0, -100);
    const sunColor = (sunMesh && sunMesh.material && sunMesh.material.color) 
        ? sunMesh.material.color.clone() 
        : new THREE.Color(0xffffcc);

    const observerPos = new THREE.Vector3(0, 0, 0);
    const updatedMoonsState = [];

    moonsData.forEach((data, moonId) => {
        const { mesh, pivot, mask, light, config } = data;
        
        const isVisible = config.visible !== false;
        mesh.visible = isVisible;
        pivot.visible = isVisible;
        light.visible = isVisible;

        const radius = config.orbit_distance || 100;
        const direction = config.orbit_direction !== undefined ? config.orbit_direction : 1;
        const offset = config.phase_offset !== undefined ? config.phase_offset : 0;
        const azimuth = config.azimuth_offset || 0;

        const moonAngle = (sunAngle * direction) + offset;

        const moonX = radius * Math.sin(moonAngle) * Math.cos(azimuth);
        const moonY = radius * Math.sin(moonAngle) * Math.sin(azimuth);
        const moonZ = -radius * Math.cos(moonAngle);
        const moonPos = new THREE.Vector3(moonX, moonY, moonZ);

        mesh.position.copy(moonPos);
        pivot.position.copy(moonPos);
        light.position.copy(moonPos);

        const cycleDays = config.cycle_days || settingsRef.default_cycle_days || 7;
        const moonPhase = (time.day % cycleDays) / cycleDays;
        const phaseIntensity = 0.5 - 0.5 * Math.cos(moonPhase * 2 * Math.PI);

        updatedMoonsState.push({ id: moonId, phase: moonPhase, intensity: phaseIntensity });

        if (time.hour === 0 && time.minute === 0) {
            eventBusRef.publish('MOON_PHASE_CHANGED', { moonId, phase: moonPhase, intensity: phaseIntensity });
            if (settingsRef.debug_mode) {
                console.log(`[MOON_PHASE_CHANGED] ${moonId}: Phase: ${moonPhase.toFixed(2)}, Intensity: ${phaseIntensity.toFixed(2)}`);
            }
        }

        const isAboveHorizon = moonZ > 0;
        const baseIntensity = config.light_intensity !== undefined ? config.light_intensity : (settingsRef.default_light_intensity || 0.3);
        light.intensity = (isVisible && isAboveHorizon) ? baseIntensity * phaseIntensity : 0;

        const moonBaseColor = new THREE.Color(config.color || '#aaaaff');
        const mixedColor = sunColor.clone().multiply(moonBaseColor);
        const finalColor = mixedColor.clone().multiplyScalar(phaseIntensity);
        mesh.material.color.copy(finalColor);
        light.color.copy(finalColor);

        // === УПРОЩЁННАЯ ЛОГИКА "ДВУХ СИЛ" ===
        
        // Сила 1: Ориентация оси pivot к солнцу
        const toSun = sunPos.clone().sub(moonPos); // От луны к солнцу
        const toMoon = moonPos.clone().sub(observerPos); // От наблюдателя к луне
        
        // Угол между toMoon и toSun (определяет фазу)
        const phaseAngle = toMoon.angleTo(toSun);
        
        // Ориентируем pivot так, чтобы его локальная +Z смотрела от луны к солнцу
        const lookDir = toSun.clone().normalize();
        const upDir = new THREE.Vector3(0, 0, 1); // Z-up
        
        let rightDir;
        if (Math.abs(lookDir.z) > 0.99) {
            rightDir = new THREE.Vector3(1, 0, 0);
        } else {
            rightDir = new THREE.Vector3().crossVectors(upDir, lookDir).normalize();
        }
        const localUpDir = new THREE.Vector3().crossVectors(lookDir, rightDir).normalize();

        const m = new THREE.Matrix4();
        m.makeBasis(rightDir, localUpDir, lookDir);
        pivot.quaternion.setFromRotationMatrix(m);

        // Сила 2: Вращение маски (фаза луны)
        // phaseAngle: 0 = новолуние (солнце за луной), PI = полнолуние (солнце за наблюдателем)
        // Поворот маски: от 0 (полностью закрыта) до PI (полностью открыта)
        const maskRotation = phaseAngle - Math.PI; // Инвертируем, чтобы маска закрывала правильную сторону
        
        // Интерполяция для избежания скачков
        const prevAngle = data.prevPhaseAngle || 0;
        let angleDiff = maskRotation - prevAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        const interpolatedAngle = prevAngle + angleDiff * 1.0;
        data.prevPhaseAngle = interpolatedAngle;

        // Применяем через кватернион (вокруг локальной оси Z pivot)
        const axis = new THREE.Vector3(0, 0, 1);
        const quaternion = new THREE.Quaternion();
        quaternion.setFromAxisAngle(axis, interpolatedAngle);
        mask.quaternion.copy(quaternion);
    });

    worldStateRef.set('moon.moons', updatedMoonsState);
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    const moonsConfig = newSettings.moons || [];
    
    moonsConfig.forEach(config => {
        const data = moonsData.get(config.id);
        if (!data) return;

        if (config.radius && data.mesh.geometry) {
            data.mesh.geometry.dispose();
            data.mesh.geometry = new THREE.SphereGeometry(config.radius, 16, 16);
            
            if (data.mask && data.mask.geometry) {
                data.mask.geometry.dispose();
                const maskRadius = config.radius * 1.01;
                data.mask.geometry = new THREE.SphereGeometry(maskRadius, 16, 16, 0, Math.PI, 0, Math.PI);
            }
        }
        if (config.color && data.mesh.material) {
            data.mesh.material.color.set(config.color);
        }
        if (config.mask_color !== undefined && config.mask_darkness !== undefined && data.mask && data.mask.material) {
            const maskBaseColor = new THREE.Color(config.mask_color);
            const maskColor = maskBaseColor.clone().multiplyScalar(config.mask_darkness);
            data.mask.material.color.copy(maskColor);
        }
    });
    updateAllMoons();
}

export function update(deltaTime) {}

export function destroy() {
    console.log('Moon module destroyed');
    moonsData.forEach(data => {
        if (data.light && data.light.parent) data.light.parent.remove(data.light);
        if (data.mesh && data.mesh.parent) {
            data.mesh.parent.remove(data.mesh);
            data.mesh.geometry.dispose();
            data.mesh.material.dispose();
        }
        if (data.pivot && data.pivot.parent) {
            data.pivot.parent.remove(data.pivot);
        }
        if (data.mask && data.mask.geometry) {
            data.mask.geometry.dispose();
            data.mask.material.dispose();
        }
    });
    moonsData.clear();
    
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    eventBusRef = null;
    settingsRef = null;
}