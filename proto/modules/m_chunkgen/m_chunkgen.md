```
type: module
id: m_chunkgen
status: active
parent: null
depends_on: []
```

# Генератор чанков (m_chunkgen)

## Назначение
Библиотека-утилита для создания чанков, преобразования координат и определения физических размеров узлов. Не имеет `init/update/destroy` — просто экспортирует функции и константы.

С v0.0.2 чанк представляет собой **вертикальный столб 2×2×10 узлов** с перекрытием по осям X и Y (adjacent chunks share boundary nodes). Данные узлов хранятся не внутри чанка, а в глобальном хранилище `world.nodes` (см. [[m_worldgen]]).

## API

### Координаты
- `globalToChunkCoords(x, y, z = 0)` → `{ cx, cy, lx, ly, lz }` — перевод глобальных координат в чанковые с учётом перекрытия по X/Y
- `chunkToGlobalCoords(cx, cy, lx, ly, lz)` → `{ x, y, z }` — обратный перевод

### Чанки
- `createChunk(cx, cy)` → `{ cx, cy, is_generated: false }` — создаёт дескриптор чанка (без данных)
- `getChunkNodes(cx, cy)` → `Array<{ x, y, z, lx, ly, lz }>` — список всех 40 узлов чанка с глобальными координатами

### Ключи
- `nodeKey(x, y, z)` → `"x,y,z"` — ключ для глобального Map узлов
- `chunkKey(cx, cy)` → `"cx_cy"` — ключ для Map чанков

## Константы

### Размеры чанка (в узлах)
- `CHUNK_SIZE_X = 2`
- `CHUNK_SIZE_Y = 2`
- `CHUNK_SIZE_Z = 10`
- `CHUNK_VOLUME = 40`

### Шаг между чанками (overlapping)
- `CHUNK_STEP_X = CHUNK_SIZE_X - 1 = 1`
- `CHUNK_STEP_Y = CHUNK_SIZE_Y - 1 = 1`

### Физические размеры (в метрах на один узел)
- `NODE_SIZE_X = 1.0`
- `NODE_SIZE_Y = 1.0`
- `NODE_SIZE_Z = 0.2`

### Итоговый физический размер чанка
- Ширина: `CHUNK_STEP_X * NODE_SIZE_X = 1.0 м`
- Глубина: `CHUNK_STEP_Y * NODE_SIZE_Y = 1.0 м`
- Высота: `(CHUNK_SIZE_Z - 1) * NODE_SIZE_Z = 1.8 м` (или `10 * 0.2 = 2.0 м` при подсчёте от низа до верха столба)

## События
(нет)

## Зависимости
(нет)

## Связано
- [[m_feature_bedrock]] — фича, использующая `getChunkNodes`
- [[m_worldgen]] — использует для генерации мира, хранит глобальные данные узлов
- [[m_voxel_renderer]] — импортирует `NODE_SIZE_*` для физического масштабирования вершин

## Код
- `proto/modules/m_chunkgen/m_chunkgen.js`
- `proto/modules/m_chunkgen/c_chunkgen.json`

## Changelog

### v0.0.3 (2026-12-24)
- **v0.0.3** (2026-12-25): Added Z-layers support. `cz` coordinate added to `createChunk`, `chunkKey`, `getChunkNodes`, `globalToChunkCoords`. World now generates 3D grid of chunks (cx, cy, cz). Backward compatible: generators still work on cz=0 only.
- **OPTIMIZED**: Убран `console.log` из циклов генерации (ускорение в 10-50 раз при больших радиусах)

### v0.0.2 (2026-12-24)
- **BREAKING**: Переход на анизотропный размер чанка `2×2×10` вместо `10×10×10`
- **BREAKING**: Удалена функция `getLocalIndex` — данные узлов теперь в глобальном `Map<"x,y,z", block_id>`
- **BREAKING**: `createChunk` возвращает дескриптор `{ cx, cy, is_generated }` вместо `{ cx, cy, data: Uint8Array }`
- **NEW**: Добавлены константы `CHUNK_SIZE_X/Y/Z`, `CHUNK_STEP_X/Y`, `NODE_SIZE_X/Y/Z`
- **NEW**: Добавлены функции `chunkToGlobalCoords`, `nodeKey`, `chunkKey`, `getChunkNodes`
- **CHANGED**: `globalToChunkCoords` теперь поддерживает 3D-координаты и перекрытие по X/Y
- **CHANGED**: `CHUNK_VOLUME` уменьшен с 1000 до 40

### v0.0.1 (базовая версия)
- Кубический чанк 10×10×10, данные в `Uint8Array` внутри чанка
- 2D-адресация чанков, `z` — локальная координата