import { getChunkNodes } from '../m_chunkgen.js';

let eventUnsubscribers = [];
let processedChunks = new Set();
let bedrockChunksCount = 0;

function applyBedrockLayer(chunk, settings, worldState) {
    const layerHeight = settings.layer_height || 1;
    const blockId = settings.block_id || 1;
    const setNode = worldState.get('world.setNode');
    const radius = worldState.get('world.radius');
    
	bedrockChunksCount++;
	
    if (!setNode || radius === undefined) {
        console.warn('setNode or radius not available, skipping bedrock for chunk', chunk.cx, chunk.cy);
        return;
    }
    
    const nodes = getChunkNodes(chunk.cx, chunk.cy);
    
    nodes.forEach(node => {
        // Заполняем только узлы внутри круга мира
        if (node.z < layerHeight && node.x*node.x + node.y*node.y <= radius*radius) {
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
        //console.log('Bedrock applied to chunk:', chunkKey);
    });
    
    eventUnsubscribers.push(unsub);
    
    // Применяем бедрок к существующим чанкам после WORLD_READY
    const unsubWorldReady = eventBus.subscribe('WORLD_READY', () => {
        const existingChunks = worldState.get('world.chunks');
        if (existingChunks) {
            console.log('Applying bedrock to', existingChunks.size, 'existing chunks...');
            existingChunks.forEach((chunk) => {
                applyBedrockLayer(chunk, settings, worldState);
            });
        }
    });
    
    eventUnsubscribers.push(unsubWorldReady);
	console.log(`✅ Бедрок применён к ${bedrockChunksCount} чанкам`);
}

export function update(dt) {}

export function destroy() {
    console.log('Bedrock feature destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    processedChunks.clear();
}