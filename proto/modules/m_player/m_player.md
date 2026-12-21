| type | module |
| id | m_player |
| status | active |
| parent |  |
| depends_on |     |     |
| --- | --- |
| m_renderer | m_worldgen | |

# Менеджер сущностей (m_player)

Permalink: Менеджер сущностей (m_player)

## Назначение

Permalink: Назначение

Создаёт и управляет сущностями (игрок, NPC). В будущем — основа для мультиплеера.

## Логика

Permalink: Логика

- Находит верхнюю активную вершину в точке спавна
- Создаёт иерархию мешей: `pivot` → `bodyMesh` (капсула) + `headYawMesh` → `headPitchMesh` → (визуальная сфера + глаза)
- Сохраняет entity в WorldState с метаданными (`eyeOffsetZ`)
- Публикует `ENTITY_CREATED`

### Иерархия мешей (v0.0.2+)

Permalink: Иерархия мешей (v0.0.2+)
pivot (позиция + bodyYaw, вращение по Z)
├── bodyMesh (капсула, Z-up)
└── headYawMesh (группа, вращение по Z — горизонтальный поворот головы)
└── headPitchMesh (группа, вращение по X — вертикальный наклон головы)
├── headVisual (сфера, визуальная голова)
├── leftEye (сфера, чёрный маркер)
└── rightEye (сфера, чёрный маркер)

**Почему два меша для головы?** Разделение yaw/pitch устраняет проблему порядка вращений Euler. При повороте `headYawMesh` по Z, локальная ось X `headPitchMesh` остаётся корректной для наклона вверх/вниз.

## Параметры (settings)

Permalink: Параметры (settings)

- `spawn_x`, `spawn_y` — координаты спавна
- `entity_color` — цвет меша
- **v0.0.2+:** `body_radius`, `body_length` — размеры капсулы
- **v0.0.2+:** `head_radius`, `head_offset_z` — размер и позиция головы
- **v0.0.2+:** `eye_offset_z` — высота глаз от земли (для камеры в FPP)
- **v0.0.2+:** `eye_marker_offset_x`, `eye_forward_offset_y`, `eye_up_offset_z` — позиция глаз относительно центра головы
- **v0.0.2+:** `eye_marker_radius` — размер глаз
- **v0.0.2+:** `move_speed` — скорость движения (дублируется в контроллере)

## Метаданные сущности (v0.0.2+)

Permalink: Метаданные сущности (v0.0.2+)

- `metadata.eyeOffsetZ` — высота глаз, читается камерой для FPP

## API

Permalink: API

- `getEntity(id)` → entity
- `worldState.get('entities.player1')` → entity

## События

Permalink: События

- Публикует: `ENTITY_CREATED``{ entity: Entity }`

## Зависимости

Permalink: Зависимости

- [[m_renderer]] — получает сцену
- [[m_worldgen]] — получает `getTopBlock`

## Связано

Permalink: Связано

- [[m_player_controller]] — управляет сущностью
- [[m_camera]] — камера следит за entity, читает `metadata.eyeOffsetZ`

## Код

Permalink: Код

- `proto/modules/m_player/m_player.js`
- `proto/modules/m_player/c_player.json`

## 📜 История изменений (Changelog)

Permalink: 📜 История изменений (Changelog)

- **v0.0.2:** Исправлено сохранение сущности в `worldState`. Теперь сущность добавляется и как свойство (`entities.player1`), и в коллекцию `Map` (`entities.set()`), что позволяет другим модулям (камера, контроллер) надежно итерировать сущности независимо от порядка загрузки.
- **v0.0.2:** Добавлена иерархия мешей: pivot → body → headYawMesh → headPitchMesh → (сфера + глаза). Добавлены метаданные `eyeOffsetZ`. Добавлены параметры размеров тела/головы/глаз в конфиг. Глаза — дочерние объекты `headPitchMesh`, вращаются вместе с головой.