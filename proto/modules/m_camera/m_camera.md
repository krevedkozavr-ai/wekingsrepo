---
type: module
id: m_camera
status: active
parent: null
depends_on: [m_renderer]
---

# Управление камерой (m_camera)

## Назначение
Кастомное управление камерой с режимами FreeCam (TPP/TopDown) и Interact (заглушка).

### Ответственность модуля
- Управление положением и углом обзора камеры (FreeCam, TPP, TopDown).
- Обработка ввода (клавиатура, мышь, колесико) для вычисления векторов движения и вращения.
- **Важно (v0.0.2+):** Камера **НЕ мутирует** сущности напрямую. Она только вычисляет целевые векторы и публикует события для контроллера.
- Динамическое слежение за сущностью типа `player` (без хардкода ID).

## Режимы
- **TPP**: WASD (относительно yaw) + Q/E (yaw) + Ctrl/Space (Z) + мышь (ЛКМ-свайп, ПКМ-вращение)
- **TopDown**: WASD (строго по осям мира) + Ctrl/Space (высота камеры) + ЛКМ-свайп. Скролл инвертирован.
- **Interact**: заглушка (будет ограничивать радиус камеры и менять проекции)

## Логика
- Получает камеру из `worldState.get('renderer.camera')`
- Каждый кадр в `update()` пересчитывает позицию камеры на основе state
- UI-кнопки создаются динамически и публикуют события

## Параметры (settings)
- `move_speed`, `rot_speed`, `mouse_sensitivity`
- `tpp_distance`, `topdown_height`

### События (Events)

#### Публикует (Publishes):
- `MOVE_INPUT` `{ dx: number, dy: number, isMoving: boolean }` — нормализованный вектор направления движения относительно камеры (вызывается в режиме `interact`).
- `ENTITY_ROTATE` `{ yaw: number }` — целевой угол поворота сущности (при движении или нажатии Q/E).
- `CAMERA_MODE_CHANGE` `{ mode: 'freecam' | 'interact' }` — при переключении через UI.
- `CAMERA_VIEW_CHANGE` `{ view: 'tpp' | 'topdown' }` — при переключении через UI.
- `CAMERA_MOUSE_TOGGLE` `{ enabled: boolean }` — при изменении чекбокса Mouse.

#### Подписывается (Subscribes):
- `ENTITY_CREATED` `{ entity: Entity }` — для динамического захвата цели слежения (fallback, если сущность создана после инициализации камеры).

## Зависимости
- [[m_renderer]] — получает камеру

## Связано
- [[m_test_point]] — камера может следить за точкой (в будущем)

## Код
- `proto/modules/m_camera/m_camera.js`
- `proto/modules/m_camera/c_camera.json`

## История изменений (Changelog)
- **v0.0.2:** Полный рефакторинг управления. Убрана прямая мутация `entity.position` и `entity.pivot`. Добавлена публикация `MOVE_INPUT` и `ENTITY_ROTATE`. Убран хардкод `'player1'`, добавлен поиск сущности через `worldState.get('entities')` (с поддержкой Map). Исправлена логика Q/E в TPP/TopDown для предотвращения скачков камеры (параллельное вращение вместо мгновенной синхронизации yaw).