---
type: module
id: m_player_controller
status: active
parent: m_player
depends_on: [m_player]
---

# Контроллер игрока (m_player_controller)

## Назначение
Слушает ввод (WASD) и двигает сущность. В будущем — зависимость от статов.

## Логика
- Получает entity из WorldState
- Каждый кадр проверяет нажатые клавиши
- Двигает entity по X/Y (пока noclip)
- Публикует `ENTITY_MOVED`

## Параметры (settings)
- `move_speed` — скорость движения (пока фиксированная)
- `entity_id` — ID управляемой сущности

## События
- Публикует: `ENTITY_MOVED`

## Зависимости
- [[m_player]] — получает entity

## Связано
- [[m_camera]] — камера следит за entity

## Код
- `proto/modules/m_player/m_player_controller/m_player_controller.js`
- `proto/modules/m_player/m_player_controller/c_player_controller.json`