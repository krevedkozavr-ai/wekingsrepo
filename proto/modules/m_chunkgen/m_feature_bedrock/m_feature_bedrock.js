import { getChunkNodes } from '../m_chunkgen.js';

let eventUnsubscribers = [];
let processedChunks = new Set();

function applyBedrockLayer(chunk, settings, worldState) {
    const layerHeight = settings.layer_height || 1;
    const blockId = settings.block_id || 1;
    const setNode = worldState.get('world.setNode');
    
    if (!setNode) {
        console.warn('setNode not available yet, skipping bedrock for chunk', chunk.cx, chunk.cy);
        return;
    }
    
    // Получаем все узлы чанка
    const nodes = getChunkNodes(chunk.cx, chunk.cy);
    
    // Применяем бедрок только к узлам на нижней границе мира (z = 0..layerHeight-1)
    nodes.forEach(node => {
        if (node.z < layerHeight) {
            setNode(node.x, node.y, node.z, blockId);
        }
    });
}

export function init(worldState, eventBus, settings) {
    console.log('Bedrock feature activated:', settings);
    
    const unsub = eventBus.subscribe('CHUNK_CREATED_EMPTY', (data) => {
        const chunk = data.chunk;
        const chunkKey = chunk.cx + '_' + chunk.cy;
        
        if (processedChunks.has(chunkKey)) return;
        
        applyBedrockLayer(chunk, settings, worldState);
        processedChunks.add(chunkKey);
        console.log('Bedrock applied to chunk:', chunkKey);
    });
    
    eventUnsubscribers.push(unsub);
    
    // Применяем бедрок к уже существующим чанкам (защита от порядка загрузки)
    const existingChunks = worldState.get('world.chunks');
    if (existingChunks) {
        console.log('Applying bedrock to', existingChunks.size, 'existing chunks...');
        existingChunks.forEach((chunk) => {
            applyBedrockLayer(chunk, settings, worldState);
        });
    }
}

export function update(dt) {}

export function destroy() {
    console.log('Bedrock feature destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    processedChunks.clear();
}