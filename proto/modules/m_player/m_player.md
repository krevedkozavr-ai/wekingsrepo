---
type: module
id: m_player
status: active
parent: null
depends_on: [m_renderer, m_worldgen]
---

# Менеджер сущностей (m_player)

## Назначение
Создаёт и управляет сущностями (игрок, NPC). В будущем — основа для мультиплеера.

## Логика
- Находит верхнюю активную вершину в точке спавна
- Создаёт меш (капсула) и добавляет на сцену
- Сохраняет entity в WorldState
- Публикует `ENTITY_CREATED`

## Параметры (settings)
- `spawn_x`, `spawn_y` — координаты спавна
- `entity_color` — цвет меша

## API
- `getEntity(id)` → entity
- `worldState.get('entities.player1')` → entity

## События
- Публикует: `ENTITY_CREATED`

## Зависимости
- [[m_renderer]] — получает сцену
- [[m_worldgen]] — получает `getTopBlock`

## Связано
- [[m_player_controller]] — управляет сущностью

## Код
- `proto/modules/m_player/m_player.js`
- `proto/modules/m_player/c_player.json`

## 📜 История изменений (Changelog)
- **v0.0.2:** Исправлено сохранение сущности в `worldState`. Теперь сущность добавляется и как свойство (`entities.player1`), и в коллекцию `Map` (`entities.set()`), что позволяет другим модулям (камера, контроллер) надежно итерировать сущности независимо от порядка загрузки.