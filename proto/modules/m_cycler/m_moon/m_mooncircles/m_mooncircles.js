import * as THREE from 'three';

let circlesData = new Map();
let worldStateRef = null;
let settingsRef = null;
let eventUnsubscribers = []; // ✅

export function init(worldState, eventBus, settings) {
    console.log('Moon circles module initialized');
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
        if (moonConfig.circles) {
            moonConfig.circles.forEach(circleConfig => {
                createCircleVisuals(circleConfig, moonConfig.id, scene);
            });
        }
    });

    // ✅ Подписка на MOON_REMOVED
    const unsub = eventBus.subscribe('MOON_REMOVED', (data) => {
        const { moonId } = data;
        const circlesToRemove = [];
        circlesData.forEach((circleData, circleId) => {
            if (circleData.parentId === moonId) {
                circlesToRemove.push(circleId);
            }
        });
        circlesToRemove.forEach(circleId => {
            removeCircleVisuals(circleId);
        });
        console.log(`moon ${moonId} destroyed circles: ${circlesToRemove.length}`);
    });
    eventUnsubscribers.push(unsub);

    console.log(`Moon circles initialized`);
}

function createCircleVisuals(config, parentId, scene) {
    const orbitDistance = config.orbit_distance || 5;
    const width = config.width || 0.5;
    const thickness = config.thickness !== undefined ? config.thickness : 0.1;
    const radialSegments = 64;
    const tubularSegments = 16;

    const pivot = new THREE.Object3D();
    scene.add(pivot);

    // TorusGeometry лежит в плоскости XY по умолчанию
    const torusGeo = new THREE.TorusGeometry(orbitDistance, width, radialSegments, tubularSegments);
    const torusMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffffff),
        side: THREE.DoubleSide
    });
    const torusMesh = new THREE.Mesh(torusGeo, torusMaterial);
    
    // Сплющивание по Z для thickness
    const scaleZ = thickness / (2 * width);
    torusMesh.scale.set(1, 1, scaleZ);
    
    pivot.add(torusMesh);

    circlesData.set(config.id, {
        pivot,
        torusMesh,
        config,
        parentId
    });
    console.log(`circle ${config.id} created (parent: ${parentId})`);
}

function removeCircleVisuals(circleId) {
    const data = circlesData.get(circleId);
    if (!data) return;

    if (data.pivot && data.pivot.parent) {
        data.pivot.parent.remove(data.pivot);
    }
    if (data.torusMesh) {
        data.torusMesh.geometry.dispose();
        data.torusMesh.material.dispose();
    }
    circlesData.delete(circleId);
    console.log(`circle ${circleId} removed`);
}

export function buildGUI(gui, settings) {
    settingsRef = settings;

    const moonSettings = worldStateRef.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    const circlesFolder = gui.addFolder('Moon Circles');

    moonsConfig.forEach(moonConfig => {
        const moonFolder = circlesFolder.addFolder(moonConfig.id);

        const addCircleButton = {
            addCircle: () => {
                const newId = `circle_${Date.now()}`;
                const newCircle = {
                    id: newId,
                    color: '#ffffff',
                    intensity: 1.0,
                    orbit_distance: 5,
                    width: 0.5,
                    thickness: 0.1,
                    tilt: 0,
                    visible: true
                };
                if (!moonConfig.circles) {
                    moonConfig.circles = [];
                }
                moonConfig.circles.push(newCircle);
                createCircleVisuals(newCircle, moonConfig.id, worldStateRef.get('renderer.scene'));
                rebuildCurrentGUI();
            }
        };
        moonFolder.add(addCircleButton, 'addCircle').name('+ Add Circle');

        if (moonConfig.circles) {
            moonConfig.circles.forEach((circleConfig, circleIndex) => {
                const circleFolder = moonFolder.addFolder(circleConfig.id);
                circleFolder.add(circleConfig, 'visible').name('Visible').onChange(() => onSettingsChanged(settingsRef));
                circleFolder.addColor(circleConfig, 'color').name('Ring Color').onChange(() => onSettingsChanged(settingsRef));
                circleFolder.add(circleConfig, 'intensity', 0, 3.0).name('Intensity').onChange(() => onSettingsChanged(settingsRef));
                circleFolder.add(circleConfig, 'orbit_distance', 1, 30).name('Orbit Dist').onChange(() => onSettingsChanged(settingsRef));
                circleFolder.add(circleConfig, 'width', 0.1, 5.0).name('Width').onChange(() => onSettingsChanged(settingsRef));
                circleFolder.add(circleConfig, 'thickness', 0, 10.0).name('Thickness').onChange(() => onSettingsChanged(settingsRef));
                circleFolder.add(circleConfig, 'tilt', -Math.PI, Math.PI).name('Tilt (rad)').onChange(() => onSettingsChanged(settingsRef));

                const removeCircleButton = {
                    removeCircle: () => {
                        removeCircleVisuals(circleConfig.id);
                        moonConfig.circles.splice(circleIndex, 1);
                        rebuildCurrentGUI();
                    }
                };
                circleFolder.add(removeCircleButton, 'removeCircle').name('✕ Remove');
            });
        }
    });
}

function rebuildCurrentGUI() {
    if (window.openModuleSettings && window.currentModuleForGUI) {
        window.openModuleSettings(window.currentModuleForGUI);
    }
}

export function update(deltaTime) {
    if (!worldStateRef || !settingsRef || circlesData.size === 0) return;

    const time = worldStateRef.get('time');
    if (!time || time.day_progress === undefined || time.day === undefined) return;

    const sunMesh = worldStateRef.get('daynight.sunMesh');
    const sunColor = (sunMesh && sunMesh.material && sunMesh.material.color)
        ? sunMesh.material.color
        : new THREE.Color(0xffffcc);

    const moonSettings = worldStateRef.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    circlesData.forEach((data, circleId) => {
        const { pivot, torusMesh, config, parentId } = data;

        const parentPos = worldStateRef.get(`moon.positions.${parentId}`);
        const parentOrient = worldStateRef.get(`moon.orientations.${parentId}`);
        if (!parentPos || !parentOrient) return;

        const parentVector = new THREE.Vector3(parentPos.x, parentPos.y, parentPos.z);
        const parentQuaternion = new THREE.Quaternion(
            parentOrient.x,
            parentOrient.y,
            parentOrient.z,
            parentOrient.w
        );

        pivot.position.copy(parentVector);

        // Ориентация: quaternion родителя * rotation.z(tilt)
        const tilt = config.tilt || 0;
        const tiltQuaternion = new THREE.Quaternion();
        tiltQuaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
        pivot.quaternion.copy(parentQuaternion).multiply(tiltQuaternion);

        const isVisible = config.visible !== false;
        pivot.visible = isVisible;

        if (!isVisible) return;

        // Цвет: parentFinalColor * ringColor * intensity
        const parentMoonConfig = moonsConfig.find(m => m.id === parentId);
        if (parentMoonConfig) {
            const parentColor = new THREE.Color(parentMoonConfig.color || '#aaaaaa');
            const parentReflectCoef = parentMoonConfig.reflectCoef !== undefined ? parentMoonConfig.reflectCoef : 1.0;
            const parentFinalColor = sunColor.clone().multiply(parentColor).multiplyScalar(parentReflectCoef);
            
            const ringColor = new THREE.Color(config.color || '#ffffff');
            const intensity = config.intensity !== undefined ? config.intensity : 1.0;
            const finalColor = parentFinalColor.clone().multiply(ringColor).multiplyScalar(intensity);
            torusMesh.material.color.copy(finalColor);
        }

        // Обновление геометрии при изменении параметров
        const orbitDistance = config.orbit_distance || 5;
        const width = config.width || 0.5;
        const thickness = config.thickness !== undefined ? config.thickness : 0.1;
        const scaleZ = thickness / (2 * width);
        torusMesh.scale.set(1, 1, scaleZ);
    });
}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings;
    
    const moonSettings = worldStateRef.get('m_moon.settings');
    const moonsConfig = moonSettings?.moons || [];

    moonsConfig.forEach(moonConfig => {
        if (moonConfig.circles) {
            moonConfig.circles.forEach(circleConfig => {
                const data = circlesData.get(circleConfig.id);
                if (!data) return;

                const orbitDistance = circleConfig.orbit_distance || 5;
                const width = circleConfig.width || 0.5;
                const radialSegments = 64;
                const tubularSegments = 16;

                if (circleConfig.orbit_distance || circleConfig.width) {
                    data.torusMesh.geometry.dispose();
                    data.torusMesh.geometry = new THREE.TorusGeometry(orbitDistance, width, radialSegments, tubularSegments);
                }
            });
        }
    });
}

export function destroy() {
    console.log('Moon circles module destroyed');
    circlesData.forEach((data, circleId) => {
        if (data.pivot && data.pivot.parent) {
            data.pivot.parent.remove(data.pivot);
        }
        if (data.torusMesh) {
            data.torusMesh.geometry.dispose();
            data.torusMesh.material.dispose();
        }
    });
    circlesData.clear();
    eventUnsubscribers.forEach(u => u()); // ✅ Отписка
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
}