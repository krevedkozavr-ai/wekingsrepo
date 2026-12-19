---
type: module
id: m_chunkgen
status: active
parent: null
depends_on: []
---

# Генератор чанков (m_chunkgen)

## Назначение
Библиотека-утилита для создания пустых чанков и преобразования координат. Не имеет `init/update/destroy` — просто экспортирует функции.

## API
- `createChunk(cx, cy)` → `{ cx, cy, data: Uint8Array(1000) }`
- `getLocalIndex(lx, ly, lz)` → index (0–999)
- `globalToChunkCoords(x, y)` → `{ cx, cy, lx, ly }`

## Константы
- `CHUNK_SIZE = 10`
- `CHUNK_VOLUME = 1000`

## События
- (нет)

## Зависимости
- (нет)

## Связано
- [[m_feature_bedrock]] — фича, модифицирующая чанки
- [[m_worldgen]] — использует для генерации мира

## Код
- `proto/modules/m_chunkgen/m_chunkgen.js`
- `proto/modules/m_chunkgen/c_chunkgen.json`