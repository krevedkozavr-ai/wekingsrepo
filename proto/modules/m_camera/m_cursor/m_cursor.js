// proto/modules/m_cursor/m_cursor.js
import * as THREE from 'three';

// Локальные константы размеров узла (для автономности модуля)
const NODE_SIZE_X = 1.0;
const NODE_SIZE_Y = 1.0;
const NODE_SIZE_Z = 0.2;
const CHUNK_SIZE_Z = 10;

let camera = null;
let eventBusRef = null;
let worldStateRef = null;
let settingsRef = null;
let scene = null;

let lastPos = { x: null, y: null, z: null };
let getNodeFn = null;

let markerMesh = null;         // белый (точка пересечения луча)
let snapMarkerMesh = null;     // красный (центр верхней грани snap-узла)
let extraMarkers = [];         // 8 допмаркеров (midpoint-соседи)
let snapLines = null;          // линии от snap к допмаркерам
let perimeterLines = null;     // линии по внешнему периметру

let currentSnapNode = { x: null, y: null, z: null };

// 8 направлений соседей (без центра)
const NEIGHBOR_DIRS = [
    [-1,-1],[0,-1],[1,-1],
    [-1, 0],       [1, 0],
    [-1, 1],[0, 1],[1, 1]
];

// Порядок обхода периметра (по часовой стрелке, с замыканием)
const PERIMETER_ORDER = [0, 1, 2, 4, 7, 6, 5, 3, 0];

export function init(worldState, eventBus, settings) {
    console.log('🎯 [m_cursor] Инициализация (v7: маркеры + линии)');
    camera = worldState.get('renderer.camera');
    scene = worldState.get('renderer.scene');
    eventBusRef = eventBus;
    worldStateRef = worldState;
    settingsRef = settings;

    if (!camera || !scene) {
        console.warn('⚠️ [m_cursor] Камера или сцена не найдены в worldState.');
        return;
    }

    getNodeFn = worldState.get('world.getNode');
    if (!getNodeFn) {
        console.warn('⚠️ [m_cursor] Функция getNode не найдена.');
    }

    // === Белый маркер ===
    const radius = settingsRef?.markerRadius || 0.2;
    const color = settingsRef?.markerColor || "#ffffff";
    const opacity = settingsRef?.markerOpacity !== undefined ? settingsRef.markerOpacity : 0.7;
    const visible = settingsRef?.markerVisible !== undefined ? settingsRef.markerVisible : true;

    markerMesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 16, 16),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
    );
    markerMesh.visible = visible;
    scene.add(markerMesh);

    // === Красный snap-маркер ===
    const snapRadius = settingsRef?.snapMarkerRadius || 0.25;
    const snapColor = settingsRef?.snapMarkerColor || "#ff0000";
    const snapOpacity = settingsRef?.snapMarkerOpacity !== undefined ? settingsRef.snapMarkerOpacity : 0.9;
    const snapVisible = settingsRef?.snapMarkerVisible !== undefined ? settingsRef.snapMarkerVisible : true;

    snapMarkerMesh = new THREE.Mesh(
        new THREE.SphereGeometry(snapRadius, 16, 16),
        new THREE.MeshBasicMaterial({ color: snapColor, transparent: true, opacity: snapOpacity })
    );
    snapMarkerMesh.visible = snapVisible;
    scene.add(snapMarkerMesh);

    // === 8 допмаркеров: цвет = инверсия snapColor, размер = 0.5 * snapRadius ===
    const snapInt = parseInt(String(snapColor).replace('#', ''), 16) || 0xFF0000;
    const invInt = 0xFFFFFF ^ snapInt;
    const extraRadius = snapRadius * 0.5;
    const extraGeo = new THREE.SphereGeometry(extraRadius, 12, 12);
    const extraMat = new THREE.MeshBasicMaterial({
        color: invInt, transparent: true, opacity: snapOpacity
    });

    extraMarkers = NEIGHBOR_DIRS.map(([dx, dy]) => {
        const m = new THREE.Mesh(extraGeo, extraMat);
        m.visible = snapVisible;
        m.userData = { dx, dy };
        scene.add(m);
        return m;
    });

    // === Линии от snap к допмаркерам (8 сегментов) ===
    const linesVisible = settingsRef?.linesVisible !== undefined ? settingsRef.linesVisible : true;

    const snapLineGeo = new THREE.BufferGeometry();
    const snapLineMat = new THREE.LineBasicMaterial({
        color: snapColor,
        transparent: true,
        opacity: snapOpacity
    });
    snapLines = new THREE.LineSegments(snapLineGeo, snapLineMat);
    snapLines.visible = linesVisible;
    scene.add(snapLines);

    // === Линии по периметру (8 сегментов) ===
    const perimLineGeo = new THREE.BufferGeometry();
    const perimLineMat = new THREE.LineBasicMaterial({
        color: invInt,
        transparent: true,
        opacity: snapOpacity
    });
    perimeterLines = new THREE.LineSegments(perimLineGeo, perimLineMat);
    perimeterLines.visible = linesVisible;
    scene.add(perimeterLines);

    lastPos = { x: null, y: null, z: null };
    currentSnapNode = { x: null, y: null, z: null };
}

export function update(deltaTime) {
    if (!camera || !getNodeFn || !markerMesh || !snapMarkerMesh) return;

    const pos = camera.position;
    if (lastPos.x !== pos.x || lastPos.y !== pos.y || lastPos.z !== pos.z) {
        lastPos.x = pos.x; lastPos.y = pos.y; lastPos.z = pos.z;

        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);
        if (direction.lengthSq() < 0.0001) {
            if (settingsRef?.debug) console.warn('⚠️ [m_cursor] Нулевое направление');
            return;
        }

        const rayRange = settingsRef?.rayRange || 50;
        const result = voxelRaycast(pos, direction, rayRange);
        eventBusRef.publish('CURSOR_RAYCAST_RESULT', result);

        // Белый маркер
        if (result.hit) {
            markerMesh.position.set(result.position.x, result.position.y, result.position.z);
        } else {
            markerMesh.position.set(
                pos.x + direction.x * rayRange,
                pos.y + direction.y * rayRange,
                pos.z + direction.z * rayRange
            );
        }
        markerMesh.visible = settingsRef?.markerVisible ?? true;

        // Целевой столбец (X,Y) для snap
        let targetNodeX, targetNodeY;
        if (result.hit) {
            targetNodeX = result.node.x;
            targetNodeY = result.node.y;
        } else {
            targetNodeX = Math.floor((pos.x + direction.x * rayRange) / NODE_SIZE_X);
            targetNodeY = Math.floor((pos.y + direction.y * rayRange) / NODE_SIZE_Y);
        }

        // === ТРИГГЕР: пересчёт только при смене столбца ===
        if (targetNodeX !== currentSnapNode.x || targetNodeY !== currentSnapNode.y) {
            currentSnapNode.x = targetNodeX;
            currentSnapNode.y = targetNodeY;

            const snapSurface = findSurfaceZ(targetNodeX, targetNodeY);
            const snapZ = snapSurface === null ? 0 : snapSurface;
            currentSnapNode.z = snapZ;

            const snapCenterX = targetNodeX * NODE_SIZE_X + NODE_SIZE_X / 2;
            const snapCenterY = targetNodeY * NODE_SIZE_Y + NODE_SIZE_Y / 2;
            const snapTopZ = snapZ * NODE_SIZE_Z + NODE_SIZE_Z;

            snapMarkerMesh.position.set(snapCenterX, snapCenterY, snapTopZ);
            snapMarkerMesh.visible = settingsRef?.snapMarkerVisible ?? true;

            const czSnap = Math.floor(snapZ / CHUNK_SIZE_Z);
            const floorZ = (CHUNK_SIZE_Z * czSnap) * NODE_SIZE_Z;

            // Собираем позиции допмаркеров (flat array XYZ)
            const extraPositions = [];
            for (const m of extraMarkers) {
                const nx = targetNodeX + m.userData.dx;
                const ny = targetNodeY + m.userData.dy;
                const ns = findSurfaceZ(nx, ny);
                const nz = ns === null ? null : ns;

                const midX = snapCenterX + m.userData.dx * NODE_SIZE_X * 0.5;
                const midY = snapCenterY + m.userData.dy * NODE_SIZE_Y * 0.5;
                const midZ = (nz === null) ? floorZ : (nz * NODE_SIZE_Z + NODE_SIZE_Z);

                m.position.set(midX, midY, midZ);
                m.visible = settingsRef?.snapMarkerVisible ?? true;
                extraPositions.push(midX, midY, midZ);
            }

            // === Линии от snap к допмаркерам ===
            const snapLinePositions = new Float32Array(8 * 2 * 3);
            let si = 0;
            for (let i = 0; i < extraPositions.length; i += 3) {
                snapLinePositions[si++] = snapCenterX;
                snapLinePositions[si++] = snapCenterY;
                snapLinePositions[si++] = snapTopZ;
                snapLinePositions[si++] = extraPositions[i];
                snapLinePositions[si++] = extraPositions[i+1];
                snapLinePositions[si++] = extraPositions[i+2];
            }
            snapLines.geometry.setAttribute('position', new THREE.BufferAttribute(snapLinePositions, 3));
            snapLines.geometry.attributes.position.needsUpdate = true;
			snapLines.geometry.computeBoundingBox(); // ← ДОБАВИТЬ
			snapLines.geometry.computeBoundingSphere(); // ← ДОБАВИТЬ
			snapLines.visible = settingsRef?.linesVisible ?? true;
            // === Линии по периметру ===
            const perimLinePositions = new Float32Array(8 * 2 * 3);
            let pi = 0;
            for (let i = 0; i < PERIMETER_ORDER.length - 1; i++) {
                const idx1 = PERIMETER_ORDER[i] * 3;
                const idx2 = PERIMETER_ORDER[i+1] * 3;
                perimLinePositions[pi++] = extraPositions[idx1];
                perimLinePositions[pi++] = extraPositions[idx1+1];
                perimLinePositions[pi++] = extraPositions[idx1+2];
                perimLinePositions[pi++] = extraPositions[idx2];
                perimLinePositions[pi++] = extraPositions[idx2+1];
                perimLinePositions[pi++] = extraPositions[idx2+2];
            }
            perimeterLines.geometry.setAttribute('position', new THREE.BufferAttribute(perimLinePositions, 3));
            // После обновления perimeterLines
			perimeterLines.geometry.attributes.position.needsUpdate = true;
			perimeterLines.geometry.computeBoundingBox(); // ← ДОБАВИТЬ
			perimeterLines.geometry.computeBoundingSphere(); // ← ДОБАВИТЬ
			perimeterLines.visible = settingsRef?.linesVisible ?? true;
            
			if (settingsRef?.debug) {
                console.log(`🔴 [m_cursor] Snap: (${targetNodeX},${targetNodeY}) z=${snapZ} cz=${czSnap}`);
            }
        }
    }
}

// Поиск верхнего ненулевого узла в столбце; null если столбец пуст/вне мира
function findSurfaceZ(x, y) {
    const depthChunks = worldStateRef.get('world.depthChunks') || 1;
    const maxZ = depthChunks * CHUNK_SIZE_Z;
    for (let z = maxZ - 1; z >= 0; z--) {
        if (getNodeFn(x, y, z) !== 0) return z;
    }
    return null;
}

// Воксельный рейкаст DDA с учётом NODE_SIZE и защитой от "притягивания"
function voxelRaycast(origin, direction, maxDistance) {
    let nodeX = Math.floor(origin.x / NODE_SIZE_X);
    let nodeY = Math.floor(origin.y / NODE_SIZE_Y);
    let nodeZ = Math.floor(origin.z / NODE_SIZE_Z);

    const stepX = direction.x > 0 ? 1 : -1;
    const stepY = direction.y > 0 ? 1 : -1;
    const stepZ = direction.z > 0 ? 1 : -1;

    const tDeltaX = Math.abs(NODE_SIZE_X / direction.x);
    const tDeltaY = Math.abs(NODE_SIZE_Y / direction.y);
    const tDeltaZ = Math.abs(NODE_SIZE_Z / direction.z);

    let tMaxX, tMaxY, tMaxZ;
    if (direction.x > 0) tMaxX = ((nodeX + 1) * NODE_SIZE_X - origin.x) * (tDeltaX / NODE_SIZE_X);
    else if (direction.x < 0) tMaxX = (nodeX * NODE_SIZE_X - origin.x) * (tDeltaX / NODE_SIZE_X);
    else tMaxX = Infinity;

    if (direction.y > 0) tMaxY = ((nodeY + 1) * NODE_SIZE_Y - origin.y) * (tDeltaY / NODE_SIZE_Y);
    else if (direction.y < 0) tMaxY = (nodeY * NODE_SIZE_Y - origin.y) * (tDeltaY / NODE_SIZE_Y);
    else tMaxY = Infinity;

    if (direction.z > 0) tMaxZ = ((nodeZ + 1) * NODE_SIZE_Z - origin.z) * (tDeltaZ / NODE_SIZE_Z);
    else if (direction.z < 0) tMaxZ = (nodeZ * NODE_SIZE_Z - origin.z) * (tDeltaZ / NODE_SIZE_Z);
    else tMaxZ = Infinity;

    let distance = 0, face = null;
    const startBlockId = getNodeFn(nodeX, nodeY, nodeZ);
    let skippedStart = (startBlockId === 0);

    while (distance < maxDistance) {
        const blockId = getNodeFn(nodeX, nodeY, nodeZ);
        if (!skippedStart && blockId === startBlockId && distance === 0) {
            skippedStart = true;
            if (tMaxX < tMaxY) {
                if (tMaxX < tMaxZ) { nodeX += stepX; distance = tMaxX; tMaxX += tDeltaX; face = {x:-stepX,y:0,z:0}; }
                else { nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = {x:0,y:0,z:-stepZ}; }
            } else {
                if (tMaxY < tMaxZ) { nodeY += stepY; distance = tMaxY; tMaxY += tDeltaY; face = {x:0,y:-stepY,z:0}; }
                else { nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = {x:0,y:0,z:-stepZ}; }
            }
            continue;
        }
        if (blockId !== 0) {
            return { hit: true,
                position: { x: origin.x + direction.x*distance, y: origin.y + direction.y*distance, z: origin.z + direction.z*distance },
                node: { x: nodeX, y: nodeY, z: nodeZ }, face, distance };
        }
        if (tMaxX < tMaxY) {
            if (tMaxX < tMaxZ) { nodeX += stepX; distance = tMaxX; tMaxX += tDeltaX; face = {x:-stepX,y:0,z:0}; }
            else { nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = {x:0,y:0,z:-stepZ}; }
        } else {
            if (tMaxY < tMaxZ) { nodeY += stepY; distance = tMaxY; tMaxY += tDeltaY; face = {x:0,y:-stepY,z:0}; }
            else { nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = {x:0,y:0,z:-stepZ}; }
        }
    }
    return { hit: false,
        position: { x: origin.x + direction.x*maxDistance, y: origin.y + direction.y*maxDistance, z: origin.z + direction.z*maxDistance },
        node: null, face: null, distance: maxDistance };
}

export function destroy() {
    console.log('🎯 [m_cursor] Деактивация');
    const removeObj = (o) => {
        if (o && scene) {
            scene.remove(o);
            if (o.geometry) o.geometry.dispose();
            if (o.material) o.material.dispose();
        }
    };
    removeObj(markerMesh);
    removeObj(snapMarkerMesh);
    extraMarkers.forEach(removeObj);
    removeObj(snapLines);
    removeObj(perimeterLines);

    extraMarkers = [];
    camera = null; eventBusRef = null; worldStateRef = null; settingsRef = null;
    scene = null; getNodeFn = null; markerMesh = null; snapMarkerMesh = null;
    snapLines = null; perimeterLines = null;
    lastPos = { x: null, y: null, z: null };
    currentSnapNode = { x: null, y: null, z: null };
}