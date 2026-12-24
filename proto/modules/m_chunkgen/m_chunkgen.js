// Константы размеров чанка (в узлах)
export const CHUNK_SIZE_X = 2;
export const CHUNK_SIZE_Y = 2;
export const CHUNK_SIZE_Z = 10;
export const CHUNK_VOLUME = CHUNK_SIZE_X * CHUNK_SIZE_Y * CHUNK_SIZE_Z; // 40

// Константы физических размеров (в метрах на один узел)
export const NODE_SIZE_X = 1.0;
export const NODE_SIZE_Y = 1.0;
export const NODE_SIZE_Z = 0.2;

// Шаг между чанками (с учётом перекрытия по X и Y, без перекрытия по Z)
export const CHUNK_STEP_X = CHUNK_SIZE_X - 1; // 1
export const CHUNK_STEP_Y = CHUNK_SIZE_Y - 1; // 1

// Создание дескриптора чанка (без данных, данные в глобальном Map)
export function createChunk(cx, cy, cz = 0) {
    return { cx, cy, cz, is_generated: false };
}

// Перевод глобальных координат в чанковые (с перекрытием по X и Y, без перекрытия по Z)
export function globalToChunkCoords(x, y, z = 0) {
    const cx = Math.floor(x / CHUNK_STEP_X);
    const cy = Math.floor(y / CHUNK_STEP_Y);
    const cz = Math.floor(z / CHUNK_SIZE_Z);
    
    const lx = x - (cx * CHUNK_STEP_X);
    const ly = y - (cy * CHUNK_STEP_Y);
    const lz = z - (cz * CHUNK_SIZE_Z);
    
    return { cx, cy, cz, lx, ly, lz };
}

// Перевод чанковых координат в глобальные
export function chunkToGlobalCoords(cx, cy, cz, lx, ly, lz) {
    const x = cx * CHUNK_STEP_X + lx;
    const y = cy * CHUNK_STEP_Y + ly;
    const z = cz * CHUNK_SIZE_Z + lz;
    return { x, y, z };
}

// Ключ для Map (глобальные координаты узла)
export function nodeKey(x, y, z) {
    return `${x},${y},${z}`;
}

// Ключ для чанка
export function chunkKey(cx, cy, cz = 0) {
    return `${cx}_${cy}_${cz}`;
}

// Получить список глобальных координат всех узлов в чанке
export function getChunkNodes(cx, cy, cz = 0) {
    const nodes = [];
    for (let lz = 0; lz < CHUNK_SIZE_Z; lz++) {
        for (let ly = 0; ly < CHUNK_SIZE_Y; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE_X; lx++) {
                const { x, y, z } = chunkToGlobalCoords(cx, cy, cz, lx, ly, lz);
                nodes.push({ x, y, z, lx, ly, lz });
            }
        }
    }
    return nodes;
}