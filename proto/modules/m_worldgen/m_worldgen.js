import { createChunk, chunkKey, nodeKey, getChunkNodes, CHUNK_SIZE_X, CHUNK_SIZE_Y, CHUNK_STEP_X, CHUNK_STEP_Y, CHUNK_SIZE_Z } from '../m_chunkgen/m_chunkgen.js';

let chunks = new Map();
let nodes = new Map();
let eventBusRef = null;

function generateChunk(cx, cy, cz) {
    const key = chunkKey(cx, cy, cz);
    
    if (chunks.has(key)) return chunks.get(key);
    
    const chunk = createChunk(cx, cy, cz);
    chunks.set(key, chunk);
    eventBusRef.publish('CHUNK_CREATED_EMPTY', { chunk });
    chunk.is_generated = true;
    
    return chunk;
}

function isNodeInWorld(x, y, z, radius, depthChunks) {
    // Проверяем X, Y по радиусу
    if (x * x + y * y > radius * radius) return false;
    // Проверяем Z по глубине
    const maxZ = depthChunks * CHUNK_SIZE_Z;
    return z >= 0 && z < maxZ;
}

function isChunkInWorld(cx, cy, cz, radius, depthChunks) {
    // Генерируем чанк, если хотя бы один его узел внутри мира
    for (let lz = 0; lz < CHUNK_SIZE_Z; lz++) {
        for (let ly = 0; ly < CHUNK_SIZE_Y; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE_X; lx++) {
                const { x, y, z } = {
                    x: cx * CHUNK_STEP_X + lx,
                    y: cy * CHUNK_STEP_Y + ly,
                    z: cz * CHUNK_SIZE_Z + lz
                };
                if (isNodeInWorld(x, y, z, radius, depthChunks)) {
                    return true;
                }
            }
        }
    }
    return false;
}

function getNode(x, y, z) {
    const key = nodeKey(x, y, z);
    return nodes.get(key) || 0;
}

function setNode(x, y, z, block_id) {
    const key = nodeKey(x, y, z);
    nodes.set(key, block_id);
}

function getQuadNodes(x, y, z) {
    return {
        n00: getNode(x, y, z),
        n10: getNode(x + 1, y, z),
        n01: getNode(x, y + 1, z),
        n11: getNode(x + 1, y + 1, z)
    };
}

export function init(worldState, eventBus, settings) {
    console.log('⏳ Инициализация менеджера мира...');
    eventBusRef = eventBus;
    
    const radius = settings.world_radius || 5;
    const depthChunks = settings.world_depth_chunks || 1;
    
    worldState.set('world.getNode', getNode);
    worldState.set('world.setNode', setNode);
    worldState.set('world.getQuadNodes', getQuadNodes);
    worldState.set('world.nodes', nodes);
    worldState.set('world.chunks', chunks);
    worldState.set('world.radius', radius);
    worldState.set('world.depthChunks', depthChunks);
    
    const maxCx = Math.ceil(radius / CHUNK_STEP_X);
    const maxCy = Math.ceil(radius / CHUNK_STEP_Y);
    
    let generatedCount = 0;
    
    console.log(`⏳ Генерация мира радиусом ${radius} узлов, глубина ${depthChunks} слоёв чанков (${depthChunks * CHUNK_SIZE_Z} узлов)...`);
    
    for (let cz = 0; cz < depthChunks; cz++) {
        for (let cx = -maxCx; cx <= maxCx; cx++) {
            for (let cy = -maxCy; cy <= maxCy; cy++) {
                if (isChunkInWorld(cx, cy, cz, radius, depthChunks)) {
                    generateChunk(cx, cy, cz);
                    generatedCount++;
                }
            }
        }
    }
    
    console.log(`✅ Сгенерировано ${generatedCount} чанков (радиус ${radius}, глубина ${depthChunks} слоёв)`);
    console.log(`📦 world.radius = ${radius}, world.depthChunks = ${depthChunks}`);
    
    console.log('🧪 Тест getNode:');
    console.log(`  (0, 0, 0): ${getNode(0, 0, 0)} (должен быть 0 = воздух)`);
    console.log(`  (${radius}, 0, 0): ${getNode(radius, 0, 0)} (на границе круга)`);
    console.log(`  (${radius+1}, 0, 0): ${getNode(radius+1, 0, 0)} (вне мира)`);
    
    eventBus.publish('WORLD_READY', { chunksCount: generatedCount, worldRadius: radius, worldDepthChunks: depthChunks });
}