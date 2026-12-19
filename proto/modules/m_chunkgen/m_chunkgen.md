---
type: module
id: m_chunkgen
status: active
---
# Генератор чанков (m_chunkgen)

## Назначение
Библиотека для создания пустых чанков и преобразования координат.

## API
- `createChunk(cx, cy)` → chunk
- `getLocalIndex(lx, ly, lz)` → index
- `globalToChunkCoords(x, y)` → {cx, cy, lx, ly}

## Зависимости
- (нет)

## Связано
[[m_feature_bedrock]] [[m_worldgen]]