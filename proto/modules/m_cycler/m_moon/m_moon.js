import * as THREE from 'three';

let moonsData = new Map();
let eventUnsubscribers = [];
let worldStateRef = null;
let eventBusRef = null;
let settingsRef = null;

export function init(worldState, eventBus, settings) {
    console.log('Moon module initialized (dynamic phase masking with correct axes)');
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
        const light = new THREE.DirectionalLight(0xffffff, 0);
        scene.add(light);

        const geometry = new THREE.SphereGeometry(config.radius || 2.0, 16, 16);
        const material = new THREE.MeshBasicMaterial({
            color: new THREE.Color(config.color || '#aaaaff')
        });
        const mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        // Pivot для маски: будет ориентирован так, чтобы смотреть на центр мира
        const pivot = new THREE.Object3D();

        // Маска: полусфера, которая по умолчанию "смотрит" вдоль локальной оси +Y
        const maskRadius = (config.radius || 2.0) * 1.01;
        const maskGeometry = new THREE.SphereGeometry(
            maskRadius, 16, 16,
            0, Math.PI,      // phi: половина сферы (область Y > 0)
            0, Math.PI       // theta: вся высота
        );
        
        const darkness = config.mask_darkness !== undefined ? config.mask_darkness : 0.85;
        const baseColor = new THREE.Color(config.color || '#aaaaff');
        // Интерполяция: 1.0 = черный, 0.0 = цвет луны (невидимая маска)
        const maskColor = new THREE.Color(0x000000).lerp(baseColor, 1 - darkness);
        
        const maskMaterial = new THREE.MeshBasicMaterial({
            color: maskColor,
            side: THREE.FrontSide
        });
        const mask = new THREE.Mesh(maskGeometry, maskMaterial);
        
        pivot.add(mask);
        scene.add(pivot);

        moonsData.set(config.id, { mesh, pivot, mask, light, config });
        stateMoons.push({ id: config.id, phase: 0.0, intensity: 0.0 });
    });

    worldState.set('moon.moons', stateMoons);

    const unsubscribeTimeTick = eventBus.subscribe('TIME_TICK', updateAllMoons);
    eventUnsubscribers.push(unsubscribeTimeTick);

    updateAllMoons();
    console.log(`Moons added to scene: ${moonsConfig.map(m => m.id).join(', ')}`);
}

function updateAllMoons() {
    if (!worldStateRef || !settingsRef || moonsData.size === 0) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined || time.day === undefined) return;

    const sunAngle = time.day_progress * Math.PI * 2;
    const sunMesh = worldStateRef.get('daynight.sunMesh');
    
    // Получаем позицию и цвет солнца
    const sunPos = sunMesh ? sunMesh.position.clone() : new THREE.Vector3(0, 0, -100);
    const S_global = sunPos.clone().normalize();
    const sunColor = (sunMesh && sunMesh.material && sunMesh.material.color) 
        ? sunMesh.material.color.clone() 
        : new THREE.Color(0xffffcc);

    const updatedMoonsState = [];

    moonsData.forEach((data, moonId) => {
        const { mesh, pivot, mask, light, config } = data;
        const radius = config.orbit_distance || 100;
        const direction = config.orbit_direction !== undefined ? config.orbit_direction : 1;
        const offset = config.phase_offset !== undefined ? config.phase_offset : 0;
        const azimuth = config.azimuth_offset || 0;

        const moonAngle = (sunAngle * direction) + offset;

        const moonX = radius * Math.sin(moonAngle) * Math.cos(azimuth);
        const moonY = radius * Math.sin(moonAngle) * Math.sin(azimuth);
        const moonZ = -radius * Math.cos(moonAngle);
        const moonPos = new THREE.Vector3(moonX, moonY, moonZ);

        // Обновляем позиции
        mesh.position.copy(moonPos);
        pivot.position.copy(moonPos);
        light.position.copy(moonPos);

        // Вычисляем фазу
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

        // Освещение
        const isVisible = moonZ > 0;
        const baseIntensity = config.light_intensity !== undefined ? config.light_intensity : (settingsRef.default_light_intensity || 0.3);
        light.intensity = isVisible ? baseIntensity * phaseIntensity : 0;

        const moonBaseColor = new THREE.Color(config.color || '#aaaaff');
        const mixedColor = sunColor.clone().multiply(moonBaseColor);
        const finalColor = mixedColor.clone().multiplyScalar(phaseIntensity);
        mesh.material.color.copy(finalColor);
        light.color.copy(finalColor);

        // === МАТЕМАТИЧЕСКАЯ МАСКА ФАЗЫ ===
        const M = moonPos.clone().normalize(); // Направление от центра к луне
        const dotSM = S_global.dot(M);         // Косинус угла между солнцем и луной

        if (dotSM < -0.95) {
            // Полнолуние: солнце прямо за наблюдателем, луна полностью освещена
            mask.visible = false;
        } else if (dotSM > 0.95) {
            // Новолуние: солнце прямо за луной, маска закрывает всё
            mask.visible = true;
            mask.rotation.z = 0; 
        } else {
            mask.visible = true;
            
            // 1. Ориентируем pivot так, чтобы его локальная ось Z смотрела на центр мира (0,0,0)
            // а локальная ось Y была максимально близка к глобальному верху (0,0,1)
            const lookDir = M.clone().negate();
            const upDir = new THREE.Vector3(0, 0, 1);
            
            let rightDir;
            if (Math.abs(lookDir.z) > 0.99) {
                // Защита от gimbal lock, если луна точно в зените или надире
                rightDir = new THREE.Vector3(1, 0, 0);
            } else {
                rightDir = new THREE.Vector3().crossVectors(upDir, lookDir).normalize();
            }
            const localUpDir = new THREE.Vector3().crossVectors(lookDir, rightDir).normalize();

            const m = new THREE.Matrix4();
            m.makeBasis(rightDir, localUpDir, lookDir);
            pivot.quaternion.setFromRotationMatrix(m);

            // 2. Находим направление тени (противоположно солнцу) в локальных координатах маски
            const shadowDir = S_global.clone().negate();
            const localShadow = shadowDir.clone().applyQuaternion(pivot.quaternion.clone().invert());
            
            // 3. Поворачиваем маску так, чтобы её "середина" (локальная +Y) смотрела в сторону тени
            const phaseAngle = Math.atan2(localShadow.x, localShadow.y);
            mask.rotation.z = phaseAngle;
        }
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
        if (config.mask_darkness !== undefined && data.mask && data.mask.material) {
            const darkness = config.mask_darkness;
            const baseColor = new THREE.Color(config.color || '#aaaaff');
            const maskColor = new THREE.Color(0x000000).lerp(baseColor, 1 - darkness);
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