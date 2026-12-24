```
type: module
id: m_worldgen
status: active
parent: null
depends_on: [m_chunkgen]
```

# Менеджер мира (m_worldgen)

## Назначение
Управляет **глобальным хранилищем узлов** и системой чанков. Чанки — это логические дескрипторы области; данные узлов хранятся в единой таблице `Map<"x,y,z", block_id>`. Предоставляет API для получения узлов по глобальным координатам и для построения полигонов (4 узла).

С v0.0.3 мир генерируется **по кругу** (параметр `world_radius`), а не квадратом.

## Логика
1. При `init()` инициализирует `world.nodes: Map<"x,y,z", block_id>` и `world.chunks: Map<"cx_cy", chunk_descriptor>`
2. Генерирует чанки **внутри круга радиуса `world_radius`** (в узлах) — только те чанки, у которых хотя бы один узел попадает в круг `x² + y² ≤ R²`
3. Для каждого чанка публикует `CHUNK_CREATED_EMPTY` — фичи (например, [[m_feature_bedrock]]) реагируют и заполняют узлы
4. Чанк помечается `is_generated: true` после публикации события
5. Сохраняет `world.radius` в WorldState для использования рендерером и фичами

### Модель хранения данных
- **Один источник истины**: `world.nodes` — глобальный Map всех узлов мира
- **Чанки — это "окна"**: `world.chunks` хранит только дескрипторы `{ cx, cy, is_generated }`
- **Перекрытие по X/Y**: узел на границе чанков физически один в `nodes`, но логически входит в оба чанка. Никакой синхронизации при записи не требуется.
- **Будущая сегментация**: Map может быть заменён на сегментированную структуру (например, Map по чанкам с кэшем соседей) без изменения публичного API.

### Круглый мир (v0.0.3)
- Параметр `world_radius` задаёт радиус мира в узлах
- Формула принадлежности узла миру: `x² + y² ≤ world_radius²`
- Чанки генерируются только если хотя бы один их узел внутри круга
- При `world_radius = 500` генерируется ~787000 чанков (вместо 1000000 для квадрата 1000×1000)

## API (через WorldState)
- `worldState.get('world.getNode')` → функция `getNode(x, y, z)` → `block_id` (0 = воздух)
- `worldState.get('world.setNode')` → функция `setNode(x, y, z, block_id)` → `void`
- `worldState.get('world.getQuadNodes')` → функция `getQuadNodes(x, y, z)` → `{ n00, n10, n01, n11 }` (4 узла для полигона)
- `worldState.get('world.nodes')` → `Map<"x,y,z", block_id>` — глобальное хранилище
- `worldState.get('world.chunks')` → `Map<"cx_cy", chunk_descriptor>` — дескрипторы чанков
- `worldState.get('world.radius')` → `number` — радиус мира в узлах

## Параметры (settings)
- `world_radius` — радиус мира в узлах (по умолчанию 500, даёт круг диаметром 1000 узлов = 1000 метров)

## События
**Публикует:** `CHUNK_CREATED_EMPTY`, `WORLD_READY`

## Зависимости
- [[m_chunkgen]] — создаёт чанки, использует `chunkKey`, `nodeKey`, `getChunkNodes`, `CHUNK_STEP_X/Y`

## Связано
- [[m_feature_bedrock]] — модифицирует данные через `world.setNode` (должен быть активирован ДО worldgen)
- [[m_voxel_renderer]] — читает `world.getQuadNodes` для построения геометрии, использует `world.radius` для сканирования

## Код
- `proto/modules/m_worldgen/m_worldgen.js`
- `proto/modules/m_worldgen/c_worldgen.json`

## Changelog

### v0.0.3 (2026-12-24)
- **v0.0.3** (2026-12-25): Added `world_depth_chunks` config parameter (default: 3). World generation now iterates over all cz layers (0 to depthChunks-1). `isChunkInWorld` checks 3D bounds (X, Y by radius, Z by depth).
- **BREAKING**: Параметр `test_chunks_range` заменён на `world_radius` (радиус мира в узлах)
- **NEW**: Генерация чанков по кругу — только чанки с узлами внутри `x² + y² ≤ R²`
- **NEW**: Добавлен API `worldState.get('world.radius')` — радиус мира для рендерера и фич
- **NEW**: Функции `isNodeInWorld(x, y, radius)` и `isChunkInWorld(cx, cy, radius)` для проверки принадлежности
- **OPTIMIZED**: Убраны лишние `console.log` из циклов генерации

### v0.0.2 (2026-12-24)
- **BREAKING**: Удалён API `world.getBlock` — заменён на `world.getNode` (один узел) и `world.getQuadNodes` (4 узла для полигона)
- **BREAKING**: Чанки больше не хранят `Uint8Array` — данные перенесены в глобальный `world.nodes: Map<"x,y,z", block_id>`
- **NEW**: Добавлены API `world.setNode`, `world.getQuadNodes`, `world.nodes`
- **NEW**: Чанк — это дескриптор `{ cx, cy, is_generated }`
- **CHANGED**: Переход на overlapping chunks (шаг между чанками = `CHUNK_SIZE - 1`)
- **CHANGED**: Тесты в `init()` обновлены для проверки перекрытия узлов на границах чанков

### v0.0.1 (базовая версия)
- Хранение данных в `chunk.data: Uint8Array(1000)`
- API: `world.getBlock(x, y, z)`, `world.getTopBlock(x, y)`, `world.chunks`
- Кубические чанки 10×10×10 без перекрытия