---
type: module
id: m_worldgen
status: active
parent: null
depends_on: [m_chunkgen]
---

# Менеджер мира (m_worldgen)

## Назначение
Управляет системой чанков: создаёт, хранит, предоставляет API для получения блоков по глобальным координатам.

## Логика
- При `init()` генерирует тестовую область чанков (параметр `test_chunks_range`, по умолчанию ±2)
- Для каждого чанка публикует `CHUNK_CREATED_EMPTY` (фичи могут модифицировать)
- Хранит чанки в `Map<"cx_cy", chunk>`

## API (через WorldState)
- `worldState.get('world.getBlock')` → функция `getBlock(x, y, z)` → block_id
- `worldState.get('world.chunks')` → Map чанков

## События
- Публикует: `CHUNK_CREATED_EMPTY`, `WORLD_READY`

## Зависимости
- [[m_chunkgen]] — создаёт чанки
- [[m_feature_bedrock]] — модифицирует чанки (должен быть активирован ДО worldgen)

## Связано
- [[m_voxel_renderer]] — читает данные мира для рендера

## Код
- `proto/modules/m_worldgen/m_worldgen.js`
- `proto/modules/m_worldgen/c_worldgen.json`