import { getChunkNodes, CHUNK_SIZE_Z } from '../m_chunkgen.js';

let eventUnsubscribers = [];
let processedChunks = new Set();
let eventBusRef = null;
let worldStateRef = null;
let settingsRef = null;

function applyHillsLayer(chunk, settings, worldState) {
    const blockId = settings.block_id || 10;
    const xScale = settings.x_scale || 15.0;
    const yScale = settings.y_scale || 15.0;
    const zAmp = settings.z_amplitude || 8.0;
    
    // Автоматическое определение поверхности на основе глубины мира
    const depthChunks = worldState.get('world.depthChunks') || 1;
    const surfaceBase = (depthChunks - 1) * CHUNK_SIZE_Z; // 0 для depthChunks=1, 20 для depthChunks=3
    
    // Пользователь может переопределить base_height и max_height в конфиге
    const baseHeight = settings.base_height !== undefined ? settings.base_height : Math.max(1, surfaceBase);
    const maxHeight = settings.max_height !== undefined ? settings.max_height : depthChunks * CHUNK_SIZE_Z - 1;
    
    const setNode = worldState.get('world.setNode');
    const radius = worldState.get('world.radius');
    
    if (!setNode || radius === undefined) {
        console.warn('setNode or radius not available, skipping hills for chunk', chunk.cx, chunk.cy, chunk.cz);
        return;
    }
    
    const nodes = getChunkNodes(chunk.cx, chunk.cy, chunk.cz || 0);
    
    // Группируем узлы по (x, y) для эффективного заполнения столбца за одну итерацию
    const columns = new Map();
    nodes.forEach(node => {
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
        const finalZ = Math.max(baseHeight, Math.min(maxHeight, Math.floor(rawZ)));
        
        for (let z = 1; z <= finalZ; z++) {
            setNode(col.x, col.y, z, blockId);
        }
    });
    
    if (eventBusRef) {
        eventBusRef.publish('TERRAIN_MODIFIED');
    }
}

export function init(worldState, eventBus, settings) {
    eventBusRef = eventBus;
    worldStateRef = worldState;
    settingsRef = settings;
    console.log('🏔️ Hills feature activated:', settings);
    
    const unsub = eventBus.subscribe('CHUNK_CREATED_EMPTY', (data) => {
        const chunk = data.chunk;
        const chunkKey = chunk.cx + '_' + chunk.cy + '_' + (chunk.cz || 0);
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

export function buildGUI(gui, settings) {
    gui.add(settings, 'block_id', 1, 100, 1).name('Block ID');
    gui.add(settings, 'x_scale', 1, 100, 1).name('X Scale');
    gui.add(settings, 'y_scale', 1, 100, 1).name('Y Scale');
    gui.add(settings, 'z_amplitude', 0, 50, 1).name('Z Amplitude');
    
    // Опциональные поля (если есть в конфиге)
    if (settings.base_height !== undefined) {
        gui.add(settings, 'base_height', 0, 100, 1).name('Base Height');
    }
    if (settings.max_height !== undefined) {
        gui.add(settings, 'max_height', 0, 100, 1).name('Max Height');
    }
}

export function update(dt) {}

export function onSettingsChanged(newSettings) {
    console.log('🏔️ Hills settings changed, reapplying...');
    settingsRef = newSettings;
    
    if (!worldStateRef) return;
    
    const chunks = worldStateRef.get('world.chunks');
    if (!chunks) return;
    
    // Очищаем старые холмы (удаляем блоки block_id)
    const oldBlockId = settingsRef?.block_id || 10;
    const nodes = worldStateRef.get('world.nodes');
    if (nodes) {
        nodes.forEach((blockId, key) => {
            if (blockId === oldBlockId) {
                nodes.set(key, 0); // Удаляем блок (возвращаем воздух)
            }
        });
    }
    
    // Применяем новые настройки
    chunks.forEach((chunk) => {
        applyHillsLayer(chunk, newSettings, worldStateRef);
    });
    
    eventBusRef.publish('TERRAIN_MODIFIED');
}

export function destroy() {
    console.log('🏔️ Hills feature destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    processedChunks.clear();
    eventBusRef = null;
    worldStateRef = null;
    settingsRef = null;
}