// proto/modules/m_cursor/m_cursor.js
import * as THREE from 'three';
import { NODE_SIZE_X, NODE_SIZE_Y, NODE_SIZE_Z, CHUNK_SIZE_Z } from '../../m_chunkgen/m_chunkgen.js';

let camera = null;
let eventBusRef = null;
let worldStateRef = null;
let settingsRef = null;
let scene = null;

let lastPos = { x: null, y: null, z: null };
let getNodeFn = null;

let markerMesh = null;
let snapMarkerMesh = null;
let extraMarkers = [];
let snapLines = null;
let perimeterLines = null;

let currentSnapNode = { x: null, y: null };

const NEIGHBOR_DIRS = [
    [-1,-1],[0,-1],[1,-1],
    [-1, 0],       [1, 0],
    [-1, 1],[0, 1],[1, 1]
];
const PERIMETER_ORDER = [0, 1, 2, 4, 7, 6, 5, 3, 0];

export function init(worldState, eventBus, settings) {
    console.log('🎯 [m_cursor] Инициализация (v8: Z по поверхности квада)');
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
    if (!getNodeFn) console.warn('⚠️ [m_cursor] getNode не найдена.');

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

    // === 8 допмаркеров (цвет = инверсия snapColor, размер = 0.5 * snapRadius) ===
    const snapInt = parseInt(String(snapColor).replace('#', ''), 16) || 0xFF0000;
    const invInt = 0xFFFFFF ^ snapInt;
    const extraRadius = snapRadius * 0.5;
    const extraGeo = new THREE.SphereGeometry(extraRadius, 12, 12);
    const extraMat = new THREE.MeshBasicMaterial({ color: invInt, transparent: true, opacity: snapOpacity });
    extraMarkers = NEIGHBOR_DIRS.map(([dx, dy]) => {
        const m = new THREE.Mesh(extraGeo, extraMat);
        m.visible = snapVisible;
        m.userData = { dx, dy };
        scene.add(m);
        return m;
    });

    // === Линии ===
    const linesVisible = settingsRef?.linesVisible !== undefined ? settingsRef.linesVisible : true;
    const snapLineGeo = new THREE.BufferGeometry();
    snapLines = new THREE.LineSegments(snapLineGeo, new THREE.LineBasicMaterial({
        color: snapColor, transparent: true, opacity: snapOpacity
    }));
    snapLines.visible = linesVisible;
    scene.add(snapLines);

    const perimLineGeo = new THREE.BufferGeometry();
    perimeterLines = new THREE.LineSegments(perimLineGeo, new THREE.LineBasicMaterial({
        color: invInt, transparent: true, opacity: snapOpacity
    }));
    perimeterLines.visible = linesVisible;
    scene.add(perimeterLines);

    lastPos = { x: null, y: null, z: null };
    currentSnapNode = { x: null, y: null };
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

        // Белый маркер (точка пересечения луча)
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

        // Целевая клетка = квад (x,y)
        let targetNodeX, targetNodeY;
        if (result.hit) {
            targetNodeX = result.node.x;
            targetNodeY = result.node.y;
        } else {
            targetNodeX = Math.floor((pos.x + direction.x * rayRange) / NODE_SIZE_X);
            targetNodeY = Math.floor((pos.y + direction.y * rayRange) / NODE_SIZE_Y);
        }

        // === ТРИГГЕР: смена клетки ===
        if (targetNodeX !== currentSnapNode.x || targetNodeY !== currentSnapNode.y) {
            currentSnapNode.x = targetNodeX;
            currentSnapNode.y = targetNodeY;

            // 4 угла квада (heightmap-высота угла = верхняя грань узла)
            const tz00 = findSurfaceZ(targetNodeX,     targetNodeY);
            const tz10 = findSurfaceZ(targetNodeX + 1, targetNodeY);
            const tz01 = findSurfaceZ(targetNodeX,     targetNodeY + 1);
            const tz11 = findSurfaceZ(targetNodeX + 1, targetNodeY + 1);

            // Квад не нарисован (любой угол пуст) → скрываем маркеры клетки
            if (tz00 === null || tz10 === null || tz01 === null || tz11 === null) {
                snapMarkerMesh.visible = false;
                extraMarkers.forEach(m => m.visible = false);
                snapLines.visible = false;
                perimeterLines.visible = false;
                if (settingsRef?.debug) console.log(`🔴 [m_cursor] Квад (${targetNodeX},${targetNodeY}) неполный → скрыт`);
                return;
            }

            const h00 = (tz00 + 0) * NODE_SIZE_Z;
            const h10 = (tz10 + 0) * NODE_SIZE_Z;
            const h01 = (tz01 + 0) * NODE_SIZE_Z;
            const h11 = (tz11 + 0) * NODE_SIZE_Z;

            // Билинейная интерполяция высоты поверхности по долям клетки (ux,uy)
            const h = (ux, uy) =>
                h00 * (1 - ux) * (1 - uy) +
                h10 *      ux  * (1 - uy) +
                h01 * (1 - ux) *      uy  +
                h11 *      ux  *      uy;

            const snapCenterX = (targetNodeX + 0.5) * NODE_SIZE_X;
            const snapCenterY = (targetNodeY + 0.5) * NODE_SIZE_Y;
            const snapTopZ = h(0.5, 0.5); // центр клетки

            snapMarkerMesh.position.set(snapCenterX, snapCenterY, snapTopZ);
            snapMarkerMesh.visible = settingsRef?.snapMarkerVisible ?? true;

            // 8 допмаркеров: X/Y не трогаем, Z = h(ux,uy)
            const extraPositions = [];
            for (const m of extraMarkers) {
                const ux = 0.5 + m.userData.dx * 0.5; // {0, 0.5, 1}
                const uy = 0.5 + m.userData.dy * 0.5;
                const midX = snapCenterX + m.userData.dx * NODE_SIZE_X * 0.5;
                const midY = snapCenterY + m.userData.dy * NODE_SIZE_Y * 0.5;
                const midZ = h(ux, uy);
                m.position.set(midX, midY, midZ);
                m.visible = settingsRef?.snapMarkerVisible ?? true;
                extraPositions.push(midX, midY, midZ);
            }

            // Линии от snap к допмаркерам
            const snapLinePositions = new Float32Array(8 * 2 * 3);
            let si = 0;
            for (let i = 0; i < extraPositions.length; i += 3) {
                snapLinePositions[si++] = snapCenterX;
                snapLinePositions[si++] = snapCenterY;
                snapLinePositions[si++] = snapTopZ;
                snapLinePositions[si++] = extraPositions[i];
                snapLinePositions[si++] = extraPositions[i + 1];
                snapLinePositions[si++] = extraPositions[i + 2];
            }
            snapLines.geometry.setAttribute('position', new THREE.BufferAttribute(snapLinePositions, 3));
            snapLines.geometry.attributes.position.needsUpdate = true;
            snapLines.geometry.computeBoundingBox();
            snapLines.geometry.computeBoundingSphere();
            snapLines.visible = settingsRef?.linesVisible ?? true;

            // Линии по периметру (4 угла + 4 midpoints по кругу)
            const perimLinePositions = new Float32Array(8 * 2 * 3);
            let pi = 0;
            for (let i = 0; i < PERIMETER_ORDER.length - 1; i++) {
                const a = PERIMETER_ORDER[i] * 3;
                const b = PERIMETER_ORDER[i + 1] * 3;
                perimLinePositions[pi++] = extraPositions[a];
                perimLinePositions[pi++] = extraPositions[a + 1];
                perimLinePositions[pi++] = extraPositions[a + 2];
                perimLinePositions[pi++] = extraPositions[b];
                perimLinePositions[pi++] = extraPositions[b + 1];
                perimLinePositions[pi++] = extraPositions[b + 2];
            }
            perimeterLines.geometry.setAttribute('position', new THREE.BufferAttribute(perimLinePositions, 3));
            perimeterLines.geometry.attributes.position.needsUpdate = true;
            perimeterLines.geometry.computeBoundingBox();
            perimeterLines.geometry.computeBoundingSphere();
            perimeterLines.visible = settingsRef?.linesVisible ?? true;

            if (settingsRef?.debug) {
                console.log(`🔴 [m_cursor] Квад (${targetNodeX},${targetNodeY}) углы h=[${h00.toFixed(2)},${h10.toFixed(2)},${h01.toFixed(2)},${h11.toFixed(2)}] snapZ=${snapTopZ.toFixed(2)}`);
            }
        }
    }
}

// Верхний ненулевой узел столбца (угол heightmap); null если пуст/вне мира
function findSurfaceZ(x, y) {
    const depthChunks = worldStateRef.get('world.depthChunks') || 1;
    const maxZ = depthChunks * CHUNK_SIZE_Z;
    for (let z = maxZ - 1; z >= 0; z--) {
        if (getNodeFn(x, y, z) !== 0) return z;
    }
    return null;
}

// DDA (без изменений)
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
        if (o && scene) { scene.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }
    };
    removeObj(markerMesh); removeObj(snapMarkerMesh);
    extraMarkers.forEach(removeObj);
    removeObj(snapLines); removeObj(perimeterLines);
    extraMarkers = [];
    camera = null; eventBusRef = null; worldStateRef = null; settingsRef = null;
    scene = null; getNodeFn = null; markerMesh = null; snapMarkerMesh = null;
    snapLines = null; perimeterLines = null;
    lastPos = { x: null, y: null, z: null };
    currentSnapNode = { x: null, y: null };
}