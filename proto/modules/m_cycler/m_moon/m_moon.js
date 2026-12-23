import * as THREE from 'three';

let moonsData = new Map();
let worldStateRef = null;
let eventBusRef = null;
let settingsRef = null; // Ссылка на worldState.get('m_moon.settings')

const observerPos = new THREE.Vector3(0, 0, 0);

export function init(worldState, eventBus, settings) {
    console.log('Moon module initialized (LookAtSun with slerp)');
    worldStateRef = worldState;
    eventBusRef = eventBus;
    
    // ✅ Синхронизация: settings (из module.settings) → worldState
    worldState.set('m_moon.settings', settings);
    settingsRef = worldState.get('m_moon.settings');

    const scene = worldState.get('renderer.scene');
    if (!scene) {
        console.error('Scene not found! Make sure m_renderer is activated first.');
        return;
    }

    const moonsConfig = settingsRef.moons || [];
    moonsConfig.forEach(config => {
        createMoonVisuals(config, scene);
    });

    console.log(`Moons added to scene: ${moonsConfig.map(m => m.id).join(', ')}`);
}

function createMoonVisuals(config, scene) {
    const R = config.radius || 2.0;
    const segments = 32;
    const phiSegments = 16;

    const pivot = new THREE.Object3D();
    scene.add(pivot);

    const topGeo = new THREE.SphereGeometry(R, segments, phiSegments, 0, Math.PI * 2, 0, Math.PI / 2);
    const topMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(config.color || '#aaaaaa')
    });
    const topMesh = new THREE.Mesh(topGeo, topMaterial);
    topMesh.rotation.x = Math.PI / 2;
    pivot.add(topMesh);

    const bottomGeo = new THREE.SphereGeometry(R, segments, phiSegments, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const bottomMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0, 0, 0)
    });
    const bottomMesh = new THREE.Mesh(bottomGeo, bottomMaterial);
    bottomMesh.rotation.x = Math.PI / 2;
    pivot.add(bottomMesh);

    const initialSpin = (config.phase || 0) * (Math.PI / 8);
    pivot.rotation.z = initialSpin;

    moonsData.set(config.id, {
        pivot,
        topMesh,
        bottomMesh,
        config,
        phase: config.phase || 0,
        currentSpin: initialSpin,
        fullCyclesDone: 0,
        prevCyclesInt: 0,
        prevTotalDays: 0,
        targetQuaternion: new THREE.Quaternion(),
        currentQuaternion: new THREE.Quaternion()
    });
    console.log(`moon ${config.id} created (phase=${config.phase || 0}, lookAtSun=${config.lookAtSun || false})`);
}

function removeMoonVisuals(moonId) {
    const data = moonsData.get(moonId);
    if (!data) return;

    if (data.pivot && data.pivot.parent) {
        data.pivot.parent.remove(data.pivot);
    }
    if (data.topMesh) {
        data.topMesh.geometry.dispose();
        data.topMesh.material.dispose();
    }
    if (data.bottomMesh) {
        data.bottomMesh.geometry.dispose();
        data.bottomMesh.material.dispose();
    }
    moonsData.delete(moonId);
    console.log(`moon ${moonId} removed`);
}

export function buildGUI(gui, settings) {
    // ✅ Читаем из worldState, а не из параметра settings
    settingsRef = worldStateRef.get('m_moon.settings');

    const addMoonButton = {
        addMoon: () => {
            const newId = `moon_${Date.now()}`;
            const newMoon = {
                id: newId,
                color: '#aaaaaa',
                bottomColorOpacity: 0.5,
                reflectCoef: 1.0,
                orbit_distance: 50,
                radius: 2.0,
                tilt: 0,
                orbit_offset: 0,
                speed: 1.0,
                spin: 0,
                cycle_days: 1,
                phase: 0,
                lookAtSun: false,
                submoons: [],
                circles: [],
                visible: true
            };
            settingsRef.moons.push(newMoon);
            createMoonVisuals(newMoon, worldStateRef.get('renderer.scene'));
            
            // ✅ Публикуем событие для подмодулей
            eventBusRef.publish('MOON_ADDED', { moonId: newId, moonConfig: newMoon });
            
            rebuildCurrentGUI();
        }
    };
    gui.add(addMoonButton, 'addMoon').name('+ Add Moon');

    settingsRef.moons.forEach((moonConfig, index) => {
        const folder = gui.addFolder(moonConfig.id);
        folder.add(moonConfig, 'visible').name('Visible').onChange(() => onSettingsChanged(settingsRef));
        folder.addColor(moonConfig, 'color').name('Top Color').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'bottomColorOpacity', 0, 1.0).name('Bottom Opacity').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'reflectCoef', 0, 3.0).name('Reflect Coef').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'orbit_distance', 10, 200).name('Orbit Dist').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'radius', 0.1, 5.0).name('Radius').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'tilt', -Math.PI, Math.PI).name('Axis Tilt (rad)').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'orbit_offset', 0, Math.PI * 2).name('Orbit Offset (rad)').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'speed', -10.0, 10.0).name('Speed (any number)').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'cycle_days', 1, 30, 1).name('Cycle Days').onChange(() => onSettingsChanged(settingsRef));
        folder.add(moonConfig, 'phase', 0, 31, 1).name('Phase').onChange((v) => {
            const data = moonsData.get(moonConfig.id);
            if (data && !moonConfig.lookAtSun) {
                data.phase = v;
                data.currentSpin = v * (Math.PI / 8);
                data.pivot.rotation.z = data.currentSpin;
            }
            onSettingsChanged(settingsRef);
        });
        folder.add(moonConfig, 'lookAtSun').name('LookAt Sun').onChange(() => onSettingsChanged(settingsRef));

        const removeMoonButton = {
            removeMoon: () => {
                removeMoonVisuals(moonConfig.id);
                settingsRef.moons.splice(index, 1);
                
                // ✅ Публикуем событие для подмодулей
                eventBusRef.publish('MOON_REMOVED', { moonId: moonConfig.id });
                
                rebuildCurrentGUI();
            }
        };
        folder.add(removeMoonButton, 'removeMoon').name('✕ Remove');
    });
}

function rebuildCurrentGUI() {
    if (window.openModuleSettings && window.currentModuleForGUI) {
        // ✅ Передаём флаг reuseBuffer для m_moon
        window.openModuleSettings(window.currentModuleForGUI, { reuseBuffer: true });
    }
}

function buildLookAtMatrix(moonPos, sunPos, tilt) {
    const Z = new THREE.Vector3().subVectors(sunPos, moonPos).normalize();
    
    let up = new THREE.Vector3(0, 0, 1);
    if (Math.abs(Z.dot(up)) > 0.99) {
        up.set(0, 1, 0);
    }
    
    const X = new THREE.Vector3().crossVectors(up, Z).normalize();
    const Y = new THREE.Vector3().crossVectors(Z, X).normalize();
    
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const X_rot = new THREE.Vector3(
        X.x * cosT + Y.x * sinT,
        X.y * cosT + Y.y * sinT,
        X.z * cosT + Y.z * sinT
    );
    const Y_rot = new THREE.Vector3(
        Y.x * cosT - X.x * sinT,
        Y.y * cosT - X.y * sinT,
        Y.z * cosT - X.z * sinT
    );
    
    const m = new THREE.Matrix4();
    m.makeBasis(X_rot, Y_rot, Z);
    return m;
}

function computeGeometricPhase(moonPos, sunPos) {
    const V = new THREE.Vector3().subVectors(observerPos, moonPos).normalize();
    const S = new THREE.Vector3().subVectors(sunPos, moonPos).normalize();
    const cosPhase = V.dot(S);
    const geometricPhase = (cosPhase + 1) / 2;
    return Math.floor(geometricPhase * 8) % 8;
}

export function update(deltaTime) {
    if (!worldStateRef || !settingsRef || moonsData.size === 0) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined || time.day === undefined) return;

    const sunMesh = worldStateRef.get('daynight.sunMesh');
    const sunPos = sunMesh ? sunMesh.position.clone() : new THREE.Vector3(0, 0, -100);
    const sunColor = (sunMesh && sunMesh.material && sunMesh.material.color)
        ? sunMesh.material.color
        : new THREE.Color(0xffffcc);

    const totalDays = time.day + time.day_progress;

    moonsData.forEach((data, moonId) => {
        const { pivot, topMesh, bottomMesh, config } = data;
        const isVisible = config.visible !== false;
        pivot.visible = isVisible;

        if (!isVisible) return;

        const R = config.orbit_distance || 50;
        const speed = config.speed || 1.0;
        const angle = totalDays * 2 * Math.PI * speed + (config.orbit_offset || 0);
        
        const P_base = new THREE.Vector3(
            R * Math.sin(angle),
            0,
            -R * Math.cos(angle)
        );

        const tilt = config.tilt || 0;
        const m = new THREE.Matrix4();
        m.makeRotationZ(tilt);
        const P = P_base.clone().applyMatrix4(m);

        pivot.position.copy(P);

        const lookAtSun = config.lookAtSun || false;

        if (lookAtSun) {
            const lookAtMatrix = buildLookAtMatrix(P, sunPos, tilt);
            data.targetQuaternion.setFromRotationMatrix(lookAtMatrix);
            pivot.quaternion.slerp(data.targetQuaternion, 0.15);
        } else {
            const cycleDays = Math.max(1, config.cycle_days || 1);
            const omega = (Math.PI / 8) / cycleDays;
            const deltaDays = totalDays - data.prevTotalDays;
            data.currentSpin += omega * deltaDays;
            pivot.rotation.z = data.currentSpin;
        }
        data.prevTotalDays = totalDays;

        worldStateRef.set(`moon.positions.${moonId}`, { x: P.x, y: P.y, z: P.z });
        worldStateRef.set(`moon.orientations.${moonId}`, {
            x: pivot.quaternion.x,
            y: pivot.quaternion.y,
            z: pivot.quaternion.z,
            w: pivot.quaternion.w
        });

        const moonColor = new THREE.Color(config.color || '#aaaaaa');
        const reflectCoef = config.reflectCoef !== undefined ? config.reflectCoef : 1.0;
        const finalColor = sunColor.clone().multiply(moonColor).multiplyScalar(reflectCoef);
        topMesh.material.color.copy(finalColor);

        const opacity = config.bottomColorOpacity !== undefined ? config.bottomColorOpacity : 0;
        const bottomColor = finalColor.clone().multiplyScalar(1 - opacity);
        bottomMesh.material.color.copy(bottomColor);

        const cyclesFloat = speed > 0 ? angle / (2 * Math.PI) : -angle / (2 * Math.PI);
        const cyclesInt = Math.floor(cyclesFloat);

        if (cyclesInt > data.prevCyclesInt) {
            data.fullCyclesDone++;
            
            let reportedPhase;
            if (lookAtSun) {
                reportedPhase = computeGeometricPhase(P, sunPos);
            } else {
                data.phase++;
                config.phase = data.phase;
                config.spin = data.currentSpin;
                reportedPhase = data.phase;
            }

            const datetime = { day: time.day, day_progress: time.day_progress };
            const report = { 
                datetime, 
                moonId, 
                fullCyclesDone: data.fullCyclesDone, 
                Phase: reportedPhase,
                lookAtSun: lookAtSun
            };
            
            console.log(`[MOON_CYCLE] ${JSON.stringify(report)}`);
            if (eventBusRef) {
                eventBusRef.publish('MOON_CYCLE_COMPLETED', report);
            }
        }
        data.prevCyclesInt = cyclesInt;
    });
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    worldStateRef.set('m_moon.settings', newSettings);
    
    const moonsConfig = newSettings.moons || [];

    moonsConfig.forEach(config => {
        const data = moonsData.get(config.id);
        if (!data) return;

        const R = config.radius || 2.0;
        const segments = 32;
        const phiSegments = 16;

        if (config.radius && data.topMesh.geometry) {
            data.topMesh.geometry.dispose();
            data.topMesh.geometry = new THREE.SphereGeometry(R, segments, phiSegments, 0, Math.PI * 2, 0, Math.PI / 2);
            
            data.bottomMesh.geometry.dispose();
            data.bottomMesh.geometry = new THREE.SphereGeometry(R, segments, phiSegments, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
        }
    });
}

export function destroy() {
    console.log('Moon module destroyed');
    moonsData.forEach((data, moonId) => {
        if (data.pivot && data.pivot.parent) {
            data.pivot.parent.remove(data.pivot);
        }
        if (data.topMesh) {
            data.topMesh.geometry.dispose();
            data.topMesh.material.dispose();
        }
        if (data.bottomMesh) {
            data.bottomMesh.geometry.dispose();
            data.bottomMesh.material.dispose();
        }
    });
    moonsData.clear();
    worldStateRef = null;
    eventBusRef = null;
    settingsRef = null;
}