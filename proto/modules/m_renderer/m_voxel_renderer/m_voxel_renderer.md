type: module
id: m_voxel_renderer
status: active
parent: m_renderer
depends_on: [m_renderer, m_worldgen, m_chunkgen]

# Рендер вершин (m_voxel_renderer)

## Назначение

Рендерит поверхности мира на основе вершинной сетки. Находит группы 2×2 активных узлов и натягивает между ними полигоны. Координаты вершин масштабируются физическими размерами узлов (`NODE_SIZE_X/Y/Z`), что даёт "сплюснутый" террейн с шагом 1м×1м×0.2м.

С v0.0.4 использует **наклонные квады**: каждый из 4 углов квада sits на верхней грани своего узла, что даёт сглаженный рельеф без ступенек и совместимо с voxel-моделью (терраформинг через `setNode` меняет ровно те квады, которые видит игрок).

С v0.0.3 сканирует мир по кругу (использует `world.radius`), фильтруя полигоны за пределами круга.

## Логика

При `init()` получает `renderer.scene`, `world.getQuadNodes` и `world.radius` из WorldState. Если мир ещё не готов — подписывается на `WORLD_READY`.

Сканирует диапазон узлов `[-world.radius, world.radius]` по X и Y (в глобальных координатах). Фильтрует полигоны по кругу: если центр полигона `(x+0.5, y+0.5)` вне круга `x² + y² ≤ R²` — пропускаем.

Для каждой пары `(x, y)` и каждого `z` вызывает `getQuadNodes(x, y, z)` — получает 4 узла полигона. Находит верхний заполненный узел для **каждого из 4 углов** отдельно: `topZ00`, `topZ10`, `topZ01`, `topZ11`.

Если хоть один угол пустой (`topZ < 0`) — квад пропускается (консервативно, без рендера неполных клеток).

Координаты вершин (наклонный четырёхугольник, каждый угол на своей высоте):
- `worldX0 = x * NODE_SIZE_X`, `worldX1 = (x+1) * NODE_SIZE_X`
- `worldY0 = y * NODE_SIZE_Y`, `worldY1 = (y+1) * NODE_SIZE_Y`
- `worldZ00 = (topZ00 + 1) * NODE_SIZE_Z` (верхняя грань узла угла 00)
- `worldZ10 = (topZ10 + 1) * NODE_SIZE_Z`
- `worldZ01 = (topZ01 + 1) * NODE_SIZE_Z`
- `worldZ11 = (topZ11 + 1) * NODE_SIZE_Z`

Использует `THREE.BufferGeometry` + `THREE.MeshLambertMaterial` с `DoubleSide`.

## Круглый мир (v0.0.3)

Использует `world.radius` вместо захардкоженного `range`. Фильтрует полигоны по центру: `(x+0.5)² + (y+0.5)² ≤ world_radius²`. Это даёт круглый край террейна без "дырок" на границе.

## Параметры (settings)

(параметр `range` удалён в v0.0.3 — теперь используется `world.radius`)

## События

Слушает: `WORLD_READY` (если мир ещё не готов — ждёт)

## Зависимости

[[m_renderer]] — получает `renderer.scene`
[[m_worldgen]] — получает `world.getQuadNodes` и `world.radius`
[[m_chunkgen]] — импортирует `NODE_SIZE_X`, `NODE_SIZE_Y`, `NODE_SIZE_Z`

## Связано

[[m_feature_bedrock]] — создаёт данные, которые рендерит этот модуль
[[m_worldgen]] — источник данных через `getQuadNodes` и радиус мира
[[m_cursor]] — использует ту же модель (voxel-клетка = квад = 4 угла-узла)

## Код

`proto/modules/m_renderer/m_voxel_renderer/m_voxel_renderer.js`
`proto/modules/m_renderer/m_voxel_renderer/c_voxel_renderer.json`

## Changelog

v0.0.4 (2026-12-28)
BREAKING: Заменён плоский `min`-рендер на наклонные квады
CHANGED: Каждый угол квада теперь на своей высоте `(topZ_угла + 1) * NODE_SIZE_Z` (верхняя грань узла)
CHANGED: Убран `Math.min(topZ00, topZ10, topZ01, topZ11)` — квады больше не "ступенчатые"
NEW: Пропуск квада если любой из 4 углов пустой (совместимо с маркерами m_cursor v8)
NEW: Динамический `maxZ = depthChunks * CHUNK_SIZE_Z` (вместо хардкода 10)
NEW: Импорт `CHUNK_SIZE_Z` из m_chunkgen

v0.0.3 (2026-12-24)
BREAKING: Удалён параметр `range` из settings — теперь используется `world.radius` из WorldState
NEW: Сканирование по кругу радиуса `world.radius` вместо квадрата
NEW: Фильтрация полигонов по центру: `(x+0.5)² + (y+0.5)² ≤ world_radius²`
NEW: В лог выводится `Scanning range: [-R, R] (world.radius = R)`
CHANGED: Читает `world.radius` из WorldState вместо `settings.range`

v0.0.2 (2026-12-24)
BREAKING: Заменён вызов `getBlock(x, y, z)` на `getQuadNodes(x, y, z)` — теперь один запрос возвращает 4 узла полигона
NEW: Координаты вершин масштабируются физическими размерами (`NODE_SIZE_X/Y/Z` из [[m_chunkgen]])
NEW: Добавлен параметр `range` в settings (ранее захардкожен)
NEW: В лог выводится физический размер отрендеренной области
CHANGED: Добавлена зависимость от `m_chunkgen` (для констант физических размеров)

v0.0.1 (базовая версия)
Координаты вершин в узлах (1 unit = 1 м по всем осям)
Диапазон сканирования захардкожен (`range = 2`, `chunkSize = 10`, `maxZ = 10`)
Использовал `getBlock(x, y, z)` для проверки каждого угла отдельно