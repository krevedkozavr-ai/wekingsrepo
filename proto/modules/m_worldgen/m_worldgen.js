import { createChunk, globalToChunkCoords, getLocalIndex } from '../m_chunkgen/m_chunkgen.js';

let chunks = new Map();
let eventBusRef = null;
let eventUnsubscribers = [];

function generateChunk(cx, cy) {
    const key = `${cx}_${cy}`;
    
    if (chunks.has(key)) return chunks.get(key);
    
    const chunk = createChunk(cx, cy);
    chunks.set(key, chunk);
    eventBusRef.publish('CHUNK_CREATED_EMPTY', { chunk });
    
    return chunk;
}

function getBlock(x, y, z) {
    const { cx, cy, lx, ly } = globalToChunkCoords(x, y);
    const key = `${cx}_${cy}`;
    const chunk = chunks.get(key);
    
    if (!chunk) return 0;
    
    const index = getLocalIndex(lx, ly, z);
    return chunk.data[index];
}

function getTopBlock(x, y) {
    const maxZ = 10;
    for (let z = maxZ - 1; z >= 0; z--) {
        if (getBlock(x, y, z) !== 0) {
            return z;
        }
    }
    return -1;
}

export function init(worldState, eventBus, settings) {
    console.log('⏳ Инициализация менеджера мира...');
    eventBusRef = eventBus;
    
    worldState.set('world.getBlock', getBlock);
    worldState.set('world.getTopBlock', getTopBlock);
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
    console.log(`📦 getBlock(x,y,z) доступна через worldState.get('world.getBlock')`);
    console.log(`📦 getTopBlock(x,y) доступна через worldState.get('world.getTopBlock')`);
    
    console.log('🧪 Тест getBlock:');
    console.log(`  (0, 0, 0): ${getBlock(0, 0, 0)} (должен быть 1 = бедрок)`);
    console.log(`  (0, 0, 1): ${getBlock(0, 0, 1)} (должен быть 0 = воздух)`);
    console.log(`  getTopBlock(0,0): ${getTopBlock(0, 0)} (должен быть 0)`);
    
    eventBus.publish('WORLD_READY', { chunksCount: generatedCount });
}

export function update(dt) {}

export function destroy() {
    console.log('🗑️ Очистка менеджера мира...');
    chunks.clear();
    chunks = null;
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
}