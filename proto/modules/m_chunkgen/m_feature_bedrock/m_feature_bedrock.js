import { getLocalIndex } from '../m_chunkgen.js';

let eventUnsubscribers = [];
let processedChunks = new Set();
const CHUNK_SIZE = 10;

function applyBedrockLayer(chunk, settings) {
    const layerHeight = settings.layer_height || 1;
    const blockId = settings.block_id || 1;
    
    for (let lz = 0; lz < layerHeight; lz++) {
        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                const index = getLocalIndex(lx, ly, lz);
                chunk.data[index] = blockId;
            }
        }
    }
}

export function init(worldState, eventBus, settings) {
    console.log('Bedrock feature activated:', settings);
    
    const unsub = eventBus.subscribe('CHUNK_CREATED_EMPTY', (data) => {
        const chunk = data.chunk;
        const chunkKey = chunk.cx + '_' + chunk.cy;
        
        if (processedChunks.has(chunkKey)) return;
        
        applyBedrockLayer(chunk, settings);
        processedChunks.add(chunkKey);
        console.log('Bedrock applied to chunk:', chunkKey);
    });
    
    eventUnsubscribers.push(unsub);
    
    const existingChunks = worldState.get('world.chunks');
    if (existingChunks) {
        console.log('Applying bedrock to', existingChunks.size, 'existing chunks...');
        existingChunks.forEach((chunk) => {
            applyBedrockLayer(chunk, settings);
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