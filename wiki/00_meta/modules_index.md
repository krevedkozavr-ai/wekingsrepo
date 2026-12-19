---
type: index
---

# Модули проекта

## Ядро (core/)
- `EventBus.js` — шина событий
- `WorldState.js` — глобальное состояние
- `ModuleManager.js` — загрузчик модулей

## Активные модули

### Генерация мира
- [[m_chunkgen]] — генератор чанков (библиотека)
  - [[m_feature_bedrock]] — фича: слой бедрока
- [[m_worldgen]] — менеджер мира

### Рендер
- [[m_renderer]] — Three.js сцена и камера
  - [[m_voxel_renderer]] — рендер поверхностей (вершинный)

### Управление
- [[m_camera]] — кастомная камера (TPP/TopDown)

### Тестовые
- [[m_test]] — базовый тестовый модуль
  - [[m_test_point]] — точка-маркер

## В разработке
- `m_cycler` — менеджер времени/погоды/сезонов
  - `m_cycler_sun` — солнце и тени
- `m_player` — заглушка игрока
- `m_crafting` — система крафта

## Зависимости (граф)
m_chunkgen ← m_feature_bedrock ← m_worldgen ← m_voxel_renderer
↑
m_renderer ← m_camera
m_renderer ← m_voxel_renderer
m_renderer ← m_test_point