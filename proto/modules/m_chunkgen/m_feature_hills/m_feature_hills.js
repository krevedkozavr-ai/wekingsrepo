import { getChunkNodes } from '../m_chunkgen.js';

let eventUnsubscribers = [];
let processedChunks = new Set();
let eventBusRef = null;

function applyHillsLayer(chunk, settings, worldState) {
    const blockId = settings.block_id || 10;
    const baseHeight = settings.base_height || 1;
    const maxHeight = settings.max_height || 9;
    const xScale = settings.x_scale || 15.0;
    const yScale = settings.y_scale || 15.0;
    const zAmp = settings.z_amplitude || 8.0;
    
    const setNode = worldState.get('world.setNode');
    const radius = worldState.get('world.radius');
    
    if (!setNode || radius === undefined) {
        console.warn('setNode or radius not available, skipping hills for chunk', chunk.cx, chunk.cy);
        return;
    }
    
    const nodes = getChunkNodes(chunk.cx, chunk.cy);
    
    // Группируем узлы по (x, y) для эффективного заполнения столбца за одну итерацию
    const columns = new Map();
    nodes.forEach(node => {
        // Проверяем, что узел внутри радиуса мира
        if (node.x * node.x + node.y * node.y <= radius * radius) {
            const key = `${node.x},${node.y}`;
            if (!columns.has(key)) {
                columns.set(key, { x: node.x, y: node.y });
            }
        }
    });

    // Заполняем столбцы
    columns.forEach(col => {
        const rawZ = baseHeight + zAmp * Math.sin(col.x / xScale) * Math.cos(col.y / yScale);
        // Ограничиваем высоту, чтобы не сломать бедрок (Z=0) и не выйти за пределы чанка (Z=9)
        const finalZ = Math.max(baseHeight, Math.min(maxHeight, Math.floor(rawZ)));
        
        for (let z = 1; z <= finalZ; z++) {
            setNode(col.x, col.y, z, blockId);
        }
    });
	worldState.get('eventBus')?.publish('TERRAIN_MODIFIED');
	if (eventBusRef) {
    eventBusRef.publish('TERRAIN_MODIFIED');
	}
}

export function init(worldState, eventBus, settings) {
    eventBusRef = eventBus;
	console.log('🏔️ Hills feature activated:', settings);
    
    const unsub = eventBus.subscribe('CHUNK_CREATED_EMPTY', (data) => {
        const chunk = data.chunk;
        const chunkKey = chunk.cx + '_' + chunk.cy;
        if (processedChunks.has(chunkKey)) return;
        
        applyHillsLayer(chunk, settings, worldState);
        processedChunks.add(chunkKey);
    });
    eventUnsubscribers.push(unsub);
    
    const unsubWorldReady = eventBus.subscribe('WORLD_READY', () => {
        const existingChunks = worldState.get('world.chunks');
        if (existingChunks) {
            console.log('🏔️ Applying hills to', existingChunks.size, 'existing chunks...');
            existingChunks.forEach((chunk) => {
                applyHillsLayer(chunk, settings, worldState);
            });
        }
    });
    eventUnsubscribers.push(unsubWorldReady);
}

export function update(dt) {}

export function destroy() {
    console.log('🏔️ Hills feature destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    processedChunks.clear();
}