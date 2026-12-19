const CHUNK_SIZE = 10;
const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;

export function createChunk(cx, cy) {
    const data = new Uint8Array(CHUNK_VOLUME);
    return { cx, cy, data };
}

export function getLocalIndex(lx, ly, lz) {
    return lx + (ly * CHUNK_SIZE) + (lz * CHUNK_SIZE * CHUNK_SIZE);
}

export function globalToChunkCoords(x, y) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cy = Math.floor(y / CHUNK_SIZE);
    const lx = x - (cx * CHUNK_SIZE);
    const ly = y - (cy * CHUNK_SIZE);
    return { cx, cy, lx, ly };
}