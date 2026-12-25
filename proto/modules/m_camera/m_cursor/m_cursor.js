// proto/modules/m_cursor/m_cursor.js
import * as THREE from 'three';

// Локальные константы размеров узла (дублируем из m_chunkgen для автономности модуля)
const NODE_SIZE_X = 1.0;
const NODE_SIZE_Y = 1.0;
const NODE_SIZE_Z = 0.2;

let camera = null;
let eventBusRef = null;
let worldStateRef = null;
let settingsRef = null;
let scene = null;

let lastPos = { x: null, y: null, z: null };
let getNodeFn = null;
let markerMesh = null;

export function init(worldState, eventBus, settings) {
    console.log('🎯 [m_cursor] Инициализация (v4: автономный DDA без импортов)');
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
        console.warn('⚠️ [m_cursor] Функция getNode не найдена. Рейкаст не будет работать.');
    }
    
    // Создаём маркер (сфера)
    const radius = settingsRef?.markerRadius || 0.2;
    const color = settingsRef?.markerColor || "#ffffff";
    const opacity = settingsRef?.markerOpacity !== undefined ? settingsRef.markerOpacity : 0.7;
    const visible = settingsRef?.markerVisible !== undefined ? settingsRef.markerVisible : true;
    
    const geometry = new THREE.SphereGeometry(radius, 16, 16);
    const material = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: opacity
    });
    
    markerMesh = new THREE.Mesh(geometry, material);
    markerMesh.visible = visible;
    scene.add(markerMesh);
    
    lastPos = { x: null, y: null, z: null };
}

export function update(deltaTime) {
    if (!camera || !getNodeFn || !markerMesh) return;

    const pos = camera.position;
    
    // Проверяем изменение позиции камеры (дешёвая проверка)
    if (lastPos.x !== pos.x || lastPos.y !== pos.y || lastPos.z !== pos.z) {
        lastPos.x = pos.x;
        lastPos.y = pos.y;
        lastPos.z = pos.z;
        
        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);
        
        // Защита от нулевого направления
        if (direction.lengthSq() < 0.0001) {
            if (settingsRef?.debug) console.warn('⚠️ [m_cursor] Нулевое направление камеры');
            return;
        }
        
        const rayRange = settingsRef?.rayRange || 50;
        const result = voxelRaycast(pos, direction, rayRange);
        
        eventBusRef.publish('CURSOR_RAYCAST_RESULT', result);
        
        // Обновляем позицию маркера
        if (result.hit) {
            markerMesh.position.set(result.position.x, result.position.y, result.position.z);
            if (settingsRef?.debug) {
                console.log(`🎯 [m_cursor] Попадание: узел (${result.node.x}, ${result.node.y}, ${result.node.z}), дист: ${result.distance.toFixed(2)}`);
            }
        } else {
            // При промахе — маркер на конце луча
            const endPoint = {
                x: pos.x + direction.x * rayRange,
                y: pos.y + direction.y * rayRange,
                z: pos.z + direction.z * rayRange
            };
            markerMesh.position.set(endPoint.x, endPoint.y, endPoint.z);
            if (settingsRef?.debug) console.log(`🎯 [m_cursor] Промах (дист: ${rayRange})`);
        }
    }
}

// Воксельный рейкаст (DDA) с учётом NODE_SIZE и защитой от "притягивания"
function voxelRaycast(origin, direction, maxDistance) {
    // 1. Начальные логические координаты узла
    let nodeX = Math.floor(origin.x / NODE_SIZE_X);
    let nodeY = Math.floor(origin.y / NODE_SIZE_Y);
    let nodeZ = Math.floor(origin.z / NODE_SIZE_Z);
    
    // 2. Направление шага
    const stepX = direction.x > 0 ? 1 : -1;
    const stepY = direction.y > 0 ? 1 : -1;
    const stepZ = direction.z > 0 ? 1 : -1;
    
    // 3. Расстояние между границами узлов (с учётом реальных размеров!)
    const tDeltaX = Math.abs(NODE_SIZE_X / direction.x);
    const tDeltaY = Math.abs(NODE_SIZE_Y / direction.y);
    const tDeltaZ = Math.abs(NODE_SIZE_Z / direction.z);
    
    // 4. Расстояние от начала луча до первой границы узла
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
    
    let distance = 0;
    let face = null;
    
    // 5. ЗАЩИТА ОТ "ПРИТЯГИВАНИЯ": запоминаем блок, в котором находится камера
    const startBlockId = getNodeFn(nodeX, nodeY, nodeZ);
    let skippedStart = (startBlockId === 0); // Если воздух, пропускаем не нужно
    
    while (distance < maxDistance) {
        const blockId = getNodeFn(nodeX, nodeY, nodeZ);
        
        // Если мы всё ещё в стартовом блоке и это не воздух, делаем первый шаг принудительно
        if (!skippedStart && blockId === startBlockId && distance === 0) {
            skippedStart = true;
            if (tMaxX < tMaxY) {
                if (tMaxX < tMaxZ) { nodeX += stepX; distance = tMaxX; tMaxX += tDeltaX; face = { x: -stepX, y: 0, z: 0 }; } 
                else { nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = { x: 0, y: 0, z: -stepZ }; }
            } else {
                if (tMaxY < tMaxZ) { nodeY += stepY; distance = tMaxY; tMaxY += tDeltaY; face = { x: 0, y: -stepY, z: 0 }; } 
                else { nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = { x: 0, y: 0, z: -stepZ }; }
            }
            continue; // Переходим к следующей итерации цикла
        }
        
        // Проверка на попадание в твёрдый блок
        if (blockId !== 0) {
            return {
                hit: true,
                position: { x: origin.x + direction.x * distance, y: origin.y + direction.y * distance, z: origin.z + direction.z * distance },
                node: { x: nodeX, y: nodeY, z: nodeZ },
                face: face,
                distance: distance
            };
        }
        
        // 6. Шаг по наименьшему tMax
        if (tMaxX < tMaxY) {
            if (tMaxX < tMaxZ) {
                nodeX += stepX; distance = tMaxX; tMaxX += tDeltaX; face = { x: -stepX, y: 0, z: 0 };
            } else {
                nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = { x: 0, y: 0, z: -stepZ };
            }
        } else {
            if (tMaxY < tMaxZ) {
                nodeY += stepY; distance = tMaxY; tMaxY += tDeltaY; face = { x: 0, y: -stepY, z: 0 };
            } else {
                nodeZ += stepZ; distance = tMaxZ; tMaxZ += tDeltaZ; face = { x: 0, y: 0, z: -stepZ };
            }
        }
    }
    
    // Промах
    return {
        hit: false,
        position: { x: origin.x + direction.x * maxDistance, y: origin.y + direction.y * maxDistance, z: origin.z + direction.z * maxDistance },
        node: null, face: null, distance: maxDistance
    };
}

export function destroy() {
    console.log('🎯 [m_cursor] Деактивация');
    if (markerMesh && scene) {
        scene.remove(markerMesh);
        markerMesh.geometry.dispose();
        markerMesh.material.dispose();
    }
    camera = null; eventBusRef = null; worldStateRef = null; settingsRef = null;
    scene = null; getNodeFn = null; markerMesh = null;
    lastPos = { x: null, y: null, z: null };
}