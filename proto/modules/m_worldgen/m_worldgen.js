import { createChunk, chunkKey, nodeKey, getChunkNodes, CHUNK_SIZE_X, CHUNK_SIZE_Y, CHUNK_STEP_X, CHUNK_STEP_Y } from '../m_chunkgen/m_chunkgen.js';

let chunks = new Map();
let nodes = new Map();
let eventBusRef = null;

function generateChunk(cx, cy) {
    const key = chunkKey(cx, cy);
    
    if (chunks.has(key)) return chunks.get(key);
    
    const chunk = createChunk(cx, cy);
    chunks.set(key, chunk);
    eventBusRef.publish('CHUNK_CREATED_EMPTY', { chunk });
    chunk.is_generated = true;
    
    return chunk;
}

function isNodeInWorld(x, y, radius) {
    return x*x + y*y <= radius*radius;
}

function isChunkInWorld(cx, cy, radius) {
    // Генерируем чанк, если хотя бы один его узел внутри круга
    for (let ly = 0; ly < CHUNK_SIZE_Y; ly++) {
        for (let lx = 0; lx < CHUNK_SIZE_X; lx++) {
            const x = cx * CHUNK_STEP_X + lx;
            const y = cy * CHUNK_STEP_Y + ly;
            if (isNodeInWorld(x, y, radius)) {
                return true;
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
    
    worldState.set('world.getNode', getNode);
    worldState.set('world.setNode', setNode);
    worldState.set('world.getQuadNodes', getQuadNodes);
    worldState.set('world.nodes', nodes);
    worldState.set('world.chunks', chunks);
    worldState.set('world.radius', radius);
    
    const maxCx = Math.ceil(radius / CHUNK_STEP_X);
    const maxCy = Math.ceil(radius / CHUNK_STEP_Y);
    
    let generatedCount = 0;
    
    console.log(`⏳ Генерация круглого мира радиусом ${radius} узлов...`);
    
    for (let cx = -maxCx; cx <= maxCx; cx++) {
        for (let cy = -maxCy; cy <= maxCy; cy++) {
            if (isChunkInWorld(cx, cy, radius)) {
                generateChunk(cx, cy);
                generatedCount++;
            }
        }
    }
    
    console.log(`✅ Сгенерировано ${generatedCount} чанков (круг радиусом ${radius})`);
    console.log(`📦 world.radius = ${radius}`);
    
    console.log('🧪 Тест getNode:');
    console.log(`  (0, 0, 0): ${getNode(0, 0, 0)} (должен быть 0 = воздух)`);
    console.log(`  (${radius}, 0, 0): ${getNode(radius, 0, 0)} (на границе круга)`);
    console.log(`  (${radius+1}, 0, 0): ${getNode(radius+1, 0, 0)} (вне мира)`);
    
    eventBus.publish('WORLD_READY', { chunksCount: generatedCount, worldRadius: radius });
}