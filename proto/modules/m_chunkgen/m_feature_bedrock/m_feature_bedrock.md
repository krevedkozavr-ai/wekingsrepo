---
type: module
id: m_feature_bedrock
status: active
parent: m_chunkgen
depends_on: [m_chunkgen]
---

# Фича: Слой бедрока (m_feature_bedrock)

## Назначение
Заполняет нижние слои каждого чанка блоками бедрока (ID=1). Слушает событие создания чанка и применяет модификацию.

## Логика
- При активации подписывается на `CHUNK_CREATED_EMPTY`
- Для каждого нового чанка заполняет слои `z = 0..layer_height-1` блоками `block_id`
- Также применяет бедрок к уже существующим чанкам (защита от порядка загрузки)

## Параметры (settings)
- `layer_height` — количество слоёв бедрока (по умолчанию 1)
- `block_id` — ID материала (по умолчанию 1)

## События
- Слушает: `CHUNK_CREATED_EMPTY`

## Зависимости
- [[m_chunkgen]] — импортирует `getLocalIndex`

## Связано
- [[m_worldgen]] — генерирует чанки, которые эта фича модифицирует

## Код
- `proto/modules/m_chunkgen/m_feature_bedrock/m_feature_bedrock.js`
- `proto/modules/m_chunkgen/m_feature_bedrock/c_feature_bedrock.json`