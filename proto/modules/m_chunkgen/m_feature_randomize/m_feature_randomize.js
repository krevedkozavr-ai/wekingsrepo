import { getChunkNodes } from '../m_chunkgen.js';

let eventUnsubscribers = [];
let processedChunks = new Set();
let eventBusRef = null;
let worldStateRef = null;
let settingsRef = null;

function applyRandomize(chunk, settings, worldState) {
    const zMin = settings.z_min !== undefined ? settings.z_min : 1;
    const zMax = settings.z_max !== undefined ? settings.z_max : 29;
    const percent = settings.percent || 30;
    const materialId = settings.material_id || 15;
    
    const setNode = worldState.get('world.setNode');
    const getNode = worldState.get('world.getNode');
    const radius = worldState.get('world.radius');
    
    if (!setNode || !getNode || radius === undefined) {
        console.warn('setNode or getNode not available, skipping randomize for chunk', chunk.cx, chunk.cy, chunk.cz);
        return;
    }
    
    // ← Фикс: передаём chunk.cz, иначе обрабатывается только cz=0
    const nodes = getChunkNodes(chunk.cx, chunk.cy, chunk.cz || 0);
    let replacedCount = 0;
    
    nodes.forEach(node => {
        if (node.z >= zMin && node.z <= zMax && node.x * node.x + node.y * node.y <= radius * radius) {
            const currentBlock = getNode(node.x, node.y, node.z);
            // Пропускаем воздух (0) и бедрок (1)
            if (currentBlock !== 0 && currentBlock !== 1) {
                if (Math.random() * 100 < percent) {
                    setNode(node.x, node.y, node.z, materialId);
                    replacedCount++;
                }
            }
        }
    });
    
    if (replacedCount > 0) {
        console.log(`Randomized ${replacedCount} nodes in chunk ${chunk.cx},${chunk.cy},cz=${chunk.cz || 0}`);
    }
}

export function init(worldState, eventBus, settings) {
    console.log('🎲 Randomize feature activated:', settings);
    eventBusRef = eventBus;
    worldStateRef = worldState;
    settingsRef = settings;
    
    const unsub = eventBus.subscribe('CHUNK_CREATED_EMPTY', (data) => {
        const chunk = data.chunk;
        const chunkKey = chunk.cx + '_' + chunk.cy + '_' + (chunk.cz || 0);
        if (processedChunks.has(chunkKey)) return;
        
        applyRandomize(chunk, settings, worldState);
        processedChunks.add(chunkKey);
    });
    eventUnsubscribers.push(unsub);
    
    const unsubWorldReady = eventBus.subscribe('WORLD_READY', () => {
        const existingChunks = worldState.get('world.chunks');
        if (existingChunks) {
            console.log('🎲 Applying randomize to', existingChunks.size, 'existing chunks...');
            existingChunks.forEach((chunk) => {
                applyRandomize(chunk, settings, worldState);
            });
            eventBusRef.publish('TERRAIN_MODIFIED');
        }
    });
    eventUnsubscribers.push(unsubWorldReady);
    
    // Если мир уже готов (модуль активирован после генерации)
    if (worldState.get('world.chunks')) {
        console.log('🎲 World already ready, applying randomize immediately...');
        const existingChunks = worldState.get('world.chunks');
        existingChunks.forEach((chunk) => {
            applyRandomize(chunk, settings, worldState);
        });
        eventBusRef.publish('TERRAIN_MODIFIED');
    }
}

export function buildGUI(gui, settings) {
    gui.add(settings, 'z_min', 0, 100, 1).name('Z Min');
    gui.add(settings, 'z_max', 0, 100, 1).name('Z Max');
    gui.add(settings, 'percent', 0, 100, 1).name('Percent %');
    gui.add(settings, 'material_id', 1, 100, 1).name('Material ID');
}

export function update(dt) {}

export function onSettingsChanged(newSettings) {
    console.log('🎲 Randomize settings changed, reapplying...');
    settingsRef = newSettings;
    if (!worldStateRef) return;
    
    const chunks = worldStateRef.get('world.chunks');
    if (!chunks) return;
    
    // Накопительное применение (без очистки старого)
    // Для полного сброса — перезагрузка страницы
    chunks.forEach((chunk) => {
        applyRandomize(chunk, newSettings, worldStateRef);
    });
    
    eventBusRef.publish('TERRAIN_MODIFIED');
}

export function destroy() {
    console.log('🎲 Randomize feature destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    processedChunks.clear();
    eventBusRef = null;
    worldStateRef = null;
    settingsRef = null;
}