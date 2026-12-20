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

### 🎯 Ответственность модуля
- Физическое/логическое перемещение сущности игрока на основе событий ввода.
- Управление поворотом `pivot` и логическим `rotation.yaw` сущности.
- Синхронизация позиции `pivot` и логической `position` (дочерний `mesh` обновляется автоматически через иерархию Three.js).
- Игнорирование ввода, если текущий режим камеры не `'interact'`.

## Параметры (settings)
- `move_speed` — скорость движения (пока фиксированная)
- `entity_id` — ID управляемой сущности

### 📡 События (Events)

#### Публикует (Publishes):
- `ENTITY_MOVED` `{ entity: Entity }` — уведомление об успешном обновлении позиции/поворота сущности.

#### Подписывается (Subscribes):
- `MOVE_INPUT` `{ dx, dy, isMoving }` — получает нормализованный вектор от камеры, применяет `speed * deltaTime`.
- `ENTITY_ROTATE` `{ yaw }` — получает целевой угол поворота от камеры.
- `CAMERA_MODE_CHANGE` `{ mode }` — для блокировки движения в режимах, отличных от `'interact'`.
- `ENTITY_CREATED` `{ entity }` — для перехвата сущности при инициализации (защита от порядка загрузки модулей).

## Зависимости
- [[m_player]] — получает entity

## Связано
- [[m_camera]] — камера следит за entity

## Код
- `proto/modules/m_player/m_player_controller/m_player_controller.js`
- `proto/modules/m_player/m_player_controller/c_player_controller.json`

## 📜 История изменений (Changelog)
- **v0.0.2:** Модуль активирован и интегрирован в пайплайн. Удалён дублирующий опрос клавиатуры (WASD). Теперь полностью управляется событиями `MOVE_INPUT` и `ENTITY_ROTATE` от `m_camera`. Добавлена защита от порядка загрузки: поиск сущности в `worldState.get('entities')` (поддержка Map) при `init`, если событие `ENTITY_CREATED` уже было опубликовано.