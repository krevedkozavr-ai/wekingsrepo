import { createChunk, chunkKey, nodeKey, getChunkNodes } from '../m_chunkgen/m_chunkgen.js';

let chunks = new Map(); // Map<"cx_cy", chunk_descriptor>
let nodes = new Map(); // Map<"x,y,z", block_id>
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

function getNode(x, y, z) {
    const key = nodeKey(x, y, z);
    return nodes.get(key) || 0; // 0 = воздух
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
    
    worldState.set('world.getNode', getNode);
    worldState.set('world.setNode', setNode);
    worldState.set('world.getQuadNodes', getQuadNodes);
    worldState.set('world.nodes', nodes);
    worldState.set('world.chunks', chunks);
    
    const range = settings.test_chunks_range || 2;
    let generatedCount = 0;
    
    console.log(`⏳ Генерация тестовых чанков от ${-range} до ${range}...`);
    
    for (let cx = -range; cx <= range; cx++) {
        for (let cy = -range; cy <= range; cy++) {
            generateChunk(cx, cy);
            generatedCount++;
        }
    }
    
    console.log(`✅ Сгенерировано ${generatedCount} чанков`);
    console.log(`📦 getNode(x,y,z) доступна через worldState.get('world.getNode')`);
    console.log(`📦 getQuadNodes(x,y,z) доступна через worldState.get('world.getQuadNodes')`);
    
    console.log('🧪 Тест getNode:');
    console.log(`  (0, 0, 0): ${getNode(0, 0, 0)} (должен быть 0 = воздух, бедрок ещё не применён)`);
    console.log(`  (1, 0, 0): ${getNode(1, 0, 0)} (должен быть 0 = воздух)`);
    console.log(`  (2, 0, 0): ${getNode(2, 0, 0)} (должен быть 0 = воздух)`);
    
    console.log('🧪 Тест перекрытия:');
    console.log(`  Узел (1, 0, 0) принадлежит чанкам cx=0 и cx=1`);
    console.log(`  getNode(1, 0, 0) = ${getNode(1, 0, 0)}`);
    
    eventBus.publish('WORLD_READY', { chunksCount: generatedCount });
}