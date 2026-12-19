---
type: module
id: m_voxel_renderer
status: active
parent: m_renderer
depends_on: [m_renderer, m_worldgen]
---

# Рендер вершин (m_voxel_renderer)

## Назначение
Рендерит поверхности мира на основе вершинной сетки. Находит группы 2×2 активных вершин и натягивает между ними полигоны.

## Логика
- Сканирует диапазон чанков [-range, range] глобально (без дырок на стыках)
- Для каждой пары (x, y) находит максимальный z с активным блоком для 4 углов
- Если все 4 угла имеют блоки — создаёт квадрат на минимальной из высот
- Использует `THREE.BufferGeometry` + `THREE.MeshLambertMaterial`

## Параметры (settings)
- (пока нет, диапазон захардкожен в ±2 чанка)

## События
- Слушает: `WORLD_READY` (если мир ещё не готов — ждёт)

## Зависимости
- [[m_renderer]] — получает сцену
- [[m_worldgen]] — получает `getBlock(x,y,z)`

## Связано
- [[m_feature_bedrock]] — создаёт данные, которые рендерит этот модуль

## Код
- `proto/modules/m_renderer/m_voxel_renderer/m_voxel_renderer.js`
- `proto/modules/m_renderer/m_voxel_renderer/c_voxel_renderer.json`