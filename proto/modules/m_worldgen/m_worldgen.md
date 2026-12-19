---
type: module
id: m_worldgen
status: active
---
# Менеджер мира (m_worldgen)

## Назначение
Управляет системой чанков, предоставляет API для получения блоков по координатам.

## API
- `getBlock(x, y, z)` → block_id
- `worldState.get('world.chunks')` → Map чанков

## События
- Публикует: `CHUNK_CREATED_EMPTY`, `WORLD_READY`

## Зависимости
- [[m_chunkgen]]
- [[m_feature_bedrock]]