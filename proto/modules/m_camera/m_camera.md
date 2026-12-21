| type | module |
| id | m_camera |
| status | active |
| parent |  |
| depends_on |     |
| --- |
| m_renderer | |

# Управление камерой (m_camera)

Permalink: Управление камерой (m_camera)

## Назначение

Permalink: Назначение

Кастомное управление камерой с режимами FreeCam (TPP/TopDown) и Interact (TPP/TopDown с FPP).

### Ответственность модуля

Permalink: Ответственность модуля

- Управление положением и углом обзора камеры (FreeCam, TPP, TopDown, FPP).
- Обработка ввода (клавиатура, мышь, колесико) для вычисления векторов движения и вращения.
- **Важно (v0.0.2+):** Камера **НЕ мутирует** сущности напрямую. Она только вычисляет целевые векторы и публикует события для контроллера.
- Динамическое слежение за сущностью типа `player` (без хардкода ID).
- **v0.0.2+:** Реализована плавная интерполяция TPP↔FPP через anchor-формулу (камера всегда на уровне глаз при FPP).

## Режимы

Permalink: Режимы

- **FreeCam TPP**: WASD (относительно yaw) + Q/E (yaw) + Ctrl/Space (Z) + мышь (ЛКМ-свайп, ПКМ-вращение)
- **FreeCam TopDown**: WASD (строго по осям мира) + Ctrl/Space (высота камеры) + ЛКМ-свайп. Скролл инвертирован.
- **Interact TPP**: WASD (относительно камеры) + Q/E (yaw) + мышь (ПКМ-вращение). Камера следует за игроком.
- **Interact TopDown**: WASD (строго по осям) + мышь (ПКМ-вращение yaw). Камера сверху.
- **FPP (First Person Perspective)**: Активируется при `springarm_length < fpp_threshold`. Камера на уровне глаз (`eyeOffsetZ`), меш игрока скрывается.

## Логика

Permalink: Логика

- Получает камеру из `worldState.get('renderer.camera')`
- Каждый кадр в `update()` пересчитывает позицию камеры на основе state
- UI-кнопки создаются динамически и публикуют события
- **FPP/TPP интерполяция**: Используется anchor-формула. Камера всегда позиционируется относительно точки на уровне глаз (`target.z + eyeOffsetZ`), а не интерполируется между двумя позициями. Это устраняет "ныряние в ноги" при переходе.
- **Сингулярность lookAt**: При `springarm_length = 0` камера смотрит на точку, смещённую на `look_ahead_distance` вперёд, чтобы избежать ошибки Three.js.

## Параметры (settings)

Permalink: Параметры (settings)

- `move_speed`, `rot_speed`, `mouse_sensitivity`
- `tpp_distance`, `topdown_height`
- **v0.0.2+:** `fpp_threshold` — порог переключения в FPP (по умолчанию 1.0)
- **v0.0.2+:** `look_ahead_distance` — расстояние точки взгляда вперёд для избежания сингулярности (по умолчанию 1.0)

### События (Events)

Permalink: События (Events)

#### Публикует (Publishes):

Permalink: Публикует (Publishes):

- `MOVE_INPUT``{ dx: number, dy: number, isMoving: boolean, yaw?: number }` — нормализованный вектор направления движения относительно камеры (вызывается в режиме `interact`).
- `ENTITY_ROTATE``{ yaw: number }` — целевой угол поворота сущности (при нажатии Q/E).
- `CAMERA_MODE_CHANGE``{ mode: 'freecam' | 'interact' }` — при переключении через UI.
- `CAMERA_VIEW_CHANGE``{ view: 'tpp' | 'topdown' }` — при переключении через UI.
- `CAMERA_MOUSE_TOGGLE``{ enabled: boolean }` — при изменении чекбокса Mouse.
- **v0.0.2+:** `CAMERA_VIEW_UPDATED``{ isFPP: boolean, headYaw: number, headPitch: number }` — каждый кадр в режиме `interact`, передаёт состояние камеры контроллеру для логики "танковой башни".
- **v0.0.2+:** `CAMERA_ROTATION_STOPPED``{ yaw: number }` — при отпускании ПКМ или клавиш Q/E.
- **v0.0.2+:** `CAMERA_FORCE_YAW``{ yaw: number }` — принудительный поворот камеры от тела (несворачиваемая шея).

#### Подписывается (Subscribes):

Permalink: Подписывается (Subscribes):

- `ENTITY_CREATED``{ entity: Entity }` — для динамического захвата цели слежения (fallback, если сущность создана после инициализации камеры).
- **v0.0.2+:** `CAMERA_FORCE_YAW``{ yaw: number }` — для синхронизации `state.yaw` при принудительном повороте от тела.

## Зависимости

Permalink: Зависимости

- [[m_renderer]] — получает камеру

## Связано

Permalink: Связано

- [[m_player_controller]] — получает события камеры для логики "танковой башни"

## Код

Permalink: Код

- `proto/modules/m_camera/m_camera.js`
- `proto/modules/m_camera/c_camera.json`

## История изменений (Changelog)

Permalink: История изменений (Changelog)

- **v0.0.2:** Полный рефакторинг управления. Убрана прямая мутация `entity.position` и `entity.pivot`. Добавлена публикация `MOVE_INPUT` и `ENTITY_ROTATE`. Убран хардкод `'player1'`, добавлен поиск сущности через `worldState.get('entities')` (с поддержкой Map). Исправлена логика Q/E в TPP/TopDown для предотвращения скачков камеры (параллельное вращение вместо мгновенной синхронизации yaw).
- **v0.0.2:** Добавлена логика FPP с anchor-формулой (камера на уровне глаз, интерполяция TPP↔FPP). Добавлены события `CAMERA_VIEW_UPDATED`, `CAMERA_ROTATION_STOPPED`, `CAMERA_FORCE_YAW`. Добавлены параметры `fpp_threshold` и `look_ahead_distance`. Исправлена сингулярность `lookAt` при `springarm_length = 0`.