---
type: module
id: m_daynight
status: active
parent: m_cycler
depends_on: [m_renderer]
---

# Солнце и тени (m_daynight)

## Назначение
Добавляет освещение на сцену: ambient (общее) и directional (солнце).

## Параметры (settings)
- `ambient_intensity` — яркость общего света (0–1)
- `sun_intensity` — яркость солнца (0–1)
- `sun_x`, `sun_y`, `sun_z` — позиция солнца

## Логика
- Получает сцену из `worldState.get('renderer.scene')`
- Создаёт `AmbientLight` и `DirectionalLight`
- Поддерживает `onSettingsChanged` для изменения параметров на лету

## Зависимости
- [[m_renderer]] — получает сцену
- [[m_cycler]] — родительский модуль

## Связано
- [[m_cycler]] — в будущем будет управлять временем суток

## Код
- `proto/modules/m_cycler/m_daynight/m_daynight.js`
- `proto/modules/m_cycler/m_daynight/c_daynight.json`