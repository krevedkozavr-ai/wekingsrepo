import * as THREE from 'three';

let submoonsData = new Map();
let worldStateRef = null;
let settingsRef = null;
let eventUnsubscribers = []; // ✅ Для отписки

const observerPos = new THREE.Vector3(0, 0, 0);

export function init(worldState, eventBus, settings) {
    console.log('Submoon module initialized');
    worldStateRef = worldState;
    settingsRef = settings;

    const scene = worldState.get('renderer.scene');
    if (!scene) {
        console.error('Scene not found! Make sure m_renderer is activated first.');
        return;
    }

    const moonSettings = worldState.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    moonsConfig.forEach(moonConfig => {
        if (moonConfig.submoons) {
            moonConfig.submoons.forEach(submoonConfig => {
                createSubmoonVisuals(submoonConfig, moonConfig.id, scene);
            });
        }
    });

    // ✅ Подписка на MOON_REMOVED
    const unsub = eventBus.subscribe('MOON_REMOVED', (data) => {
        const { moonId } = data;
        const submoonsToRemove = [];
        submoonsData.forEach((subData, submoonId) => {
            if (subData.parentId === moonId) {
                submoonsToRemove.push(submoonId);
            }
        });
        submoonsToRemove.forEach(submoonId => {
            removeSubmoonVisuals(submoonId);
        });
        console.log(`moon ${moonId} destroyed submoons: ${submoonsToRemove.length}`);
    });
    eventUnsubscribers.push(unsub);

    console.log(`Submoons initialized`);
}

function createSubmoonVisuals(config, parentId, scene) {
    const R = config.radius || 0.5;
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

    submoonsData.set(config.id, {
        pivot,
        topMesh,
        bottomMesh,
        config,
        parentId,
        targetQuaternion: new THREE.Quaternion()
    });
    console.log(`submoon ${config.id} created (parent: ${parentId})`);
}

function removeSubmoonVisuals(submoonId) {
    const data = submoonsData.get(submoonId);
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
    submoonsData.delete(submoonId);
    console.log(`submoon ${submoonId} removed`);
}

export function buildGUI(gui, settings) {
    settingsRef = settings;

    const moonSettings = worldStateRef.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    // Создаём главную папку "Submoons"
    const submoonsFolder = gui.addFolder('Submoons');

    moonsConfig.forEach(moonConfig => {
        // Папка для каждого moon_id
        const moonFolder = submoonsFolder.addFolder(moonConfig.id);

        // Кнопка добавления submoon
        const addSubmoonButton = {
            addSubmoon: () => {
                const newId = `submoon_${Date.now()}`;
                const newSubmoon = {
                    id: newId,
                    color: '#cccccc',
                    bottomColorOpacity: 0.5,
                    orbit_distance: 10,
                    radius: 0.5,
                    tilt: 0,
                    speed: 1.0,
                    orbit_offset: 0
                };
                if (!moonConfig.submoons) {
                    moonConfig.submoons = [];
                }
                moonConfig.submoons.push(newSubmoon);
                createSubmoonVisuals(newSubmoon, moonConfig.id, worldStateRef.get('renderer.scene'));
                rebuildCurrentGUI();
            }
        };
        moonFolder.add(addSubmoonButton, 'addSubmoon').name('+ Add Submoon');

        // Папки для существующих submoons
        if (moonConfig.submoons) {
            moonConfig.submoons.forEach((submoonConfig, submoonIndex) => {
                const submoonFolder = moonFolder.addFolder(submoonConfig.id);
                submoonFolder.addColor(submoonConfig, 'color').name('Top Color').onChange(() => onSettingsChanged(settingsRef));
                submoonFolder.add(submoonConfig, 'bottomColorOpacity', 0, 1.0).name('Bottom Opacity').onChange(() => onSettingsChanged(settingsRef));
                submoonFolder.add(submoonConfig, 'orbit_distance', 5, 50).name('Orbit Dist').onChange(() => onSettingsChanged(settingsRef));
                submoonFolder.add(submoonConfig, 'radius', 0.1, 2.0).name('Radius').onChange(() => onSettingsChanged(settingsRef));
                submoonFolder.add(submoonConfig, 'tilt', -Math.PI, Math.PI).name('Axis Tilt (rad)').onChange(() => onSettingsChanged(settingsRef));
                submoonFolder.add(submoonConfig, 'speed', -10.0, 10.0).name('Speed').onChange(() => onSettingsChanged(settingsRef));
                submoonFolder.add(submoonConfig, 'orbit_offset', 0, Math.PI * 2).name('Orbit Offset (rad)').onChange(() => onSettingsChanged(settingsRef));

                const removeSubmoonButton = {
                    removeSubmoon: () => {
                        removeSubmoonVisuals(submoonConfig.id);
                        moonConfig.submoons.splice(submoonIndex, 1);
                        rebuildCurrentGUI();
                    }
                };
                submoonFolder.add(removeSubmoonButton, 'removeSubmoon').name('✕ Remove');
            });
        }
    });
}

function rebuildCurrentGUI() {
    if (window.openModuleSettings && window.currentModuleForGUI) {
        window.openModuleSettings(window.currentModuleForGUI);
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

export function update(deltaTime) {
    if (!worldStateRef || !settingsRef || submoonsData.size === 0) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined || time.day === undefined) return;

    const sunMesh = worldStateRef.get('daynight.sunMesh');
    const sunPos = sunMesh ? sunMesh.position.clone() : new THREE.Vector3(0, 0, -100);
    const sunColor = (sunMesh && sunMesh.material && sunMesh.material.color)
        ? sunMesh.material.color
        : new THREE.Color(0xffffcc);

    const totalDays = time.day + time.day_progress;

    const moonSettings = worldStateRef.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    submoonsData.forEach((data, submoonId) => {
        const { pivot, topMesh, bottomMesh, config, parentId } = data;

        const parentPos = worldStateRef.get(`moon.positions.${parentId}`);
        if (!parentPos) return;

        const parentVector = new THREE.Vector3(parentPos.x, parentPos.y, parentPos.z);

        const R = config.orbit_distance || 10;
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

        const submoonPos = parentVector.clone().add(P);
        pivot.position.copy(submoonPos);

        const lookAtMatrix = buildLookAtMatrix(submoonPos, sunPos, tilt);
        data.targetQuaternion.setFromRotationMatrix(lookAtMatrix);
        pivot.quaternion.slerp(data.targetQuaternion, 0.15);

        const submoonColor = new THREE.Color(config.color || '#cccccc');
        const finalColor = sunColor.clone().multiply(submoonColor);
        topMesh.material.color.copy(finalColor);

        const parentMoonConfig = moonsConfig.find(m => m.id === parentId);
        if (parentMoonConfig) {
            const parentColor = new THREE.Color(parentMoonConfig.color || '#aaaaaa');
            const parentReflectCoef = parentMoonConfig.reflectCoef !== undefined ? parentMoonConfig.reflectCoef : 1.0;
            const parentFinalColor = sunColor.clone().multiply(parentColor).multiplyScalar(parentReflectCoef);
            const opacity = config.bottomColorOpacity !== undefined ? config.bottomColorOpacity : 0;
            const bottomColor = parentFinalColor.clone().multiplyScalar(1 - opacity);
            bottomMesh.material.color.copy(bottomColor);
        }
    });
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    
    const moonSettings = worldStateRef.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    moonsConfig.forEach(moonConfig => {
        if (moonConfig.submoons) {
            moonConfig.submoons.forEach(submoonConfig => {
                const data = submoonsData.get(submoonConfig.id);
                if (!data) return;

                const R = submoonConfig.radius || 0.5;
                const segments = 32;
                const phiSegments = 16;

                if (submoonConfig.radius && data.topMesh.geometry) {
                    data.topMesh.geometry.dispose();
                    data.topMesh.geometry = new THREE.SphereGeometry(R, segments, phiSegments, 0, Math.PI * 2, 0, Math.PI / 2);
                    
                    data.bottomMesh.geometry.dispose();
                    data.bottomMesh.geometry = new THREE.SphereGeometry(R, segments, phiSegments, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
                }
            });
        }
    });
}

export function destroy() {
    console.log('Submoon module destroyed');
    submoonsData.forEach((data, submoonId) => {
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
    submoonsData.clear();
    eventUnsubscribers.forEach(u => u()); // ✅ Отписка
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
}