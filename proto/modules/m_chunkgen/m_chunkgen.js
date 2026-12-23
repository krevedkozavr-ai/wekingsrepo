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
export function createChunk(cx, cy) {
    return { cx, cy, is_generated: false };
}

// Перевод глобальных координат в чанковые (с перекрытием по X и Y)
export function globalToChunkCoords(x, y, z = 0) {
    const cx = Math.floor(x / CHUNK_STEP_X);
    const cy = Math.floor(y / CHUNK_STEP_Y);
    
    const lx = x - (cx * CHUNK_STEP_X);
    const ly = y - (cy * CHUNK_STEP_Y);
    const lz = z; // Z остаётся локальным, без перекрытия
    
    return { cx, cy, lx, ly, lz };
}

// Перевод чанковых координат в глобальные
export function chunkToGlobalCoords(cx, cy, lx, ly, lz) {
    const x = cx * CHUNK_STEP_X + lx;
    const y = cy * CHUNK_STEP_Y + ly;
    const z = lz;
    return { x, y, z };
}

// Ключ для Map (глобальные координаты узла)
export function nodeKey(x, y, z) {
    return `${x},${y},${z}`;
}

// Ключ для чанка
export function chunkKey(cx, cy) {
    return `${cx}_${cy}`;
}

// Получить список глобальных координат всех узлов в чанке
export function getChunkNodes(cx, cy) {
    const nodes = [];
    for (let lz = 0; lz < CHUNK_SIZE_Z; lz++) {
        for (let ly = 0; ly < CHUNK_SIZE_Y; ly++) {
            for (let lx = 0; lx < CHUNK_SIZE_X; lx++) {
                const { x, y, z } = chunkToGlobalCoords(cx, cy, lx, ly, lz);
                nodes.push({ x, y, z, lx, ly, lz });
            }
        }
    }
    return nodes;
}