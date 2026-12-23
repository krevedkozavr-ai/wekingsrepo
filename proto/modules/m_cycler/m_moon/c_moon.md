# m_moon (Луны и фазы)

**Статус**: ✅ Активен (v0.0.6)  
**Родитель**: [[m_cycler]]  
**Подмодули**: [[m_submoon]], [[m_mooncircles]]  
**Конфигурация**: [[c_moon]]  
**Зависимости**: [[m_daynight]], [[m_renderer]]  
**Ядро**: [[EventBus]], [[WorldState]]

Подмодуль `m_cycler`, отвечающий за визуализацию и механику лун, включая фазы, ориентацию LookAtSun, спутники (submoons), кольца (mooncircles) и интерактивную отладку.

## Конфигурация (c_moon.json)

### Глобальные параметры:
- `debug_mode`: включает панель `lil-gui` для интерактивной отладки (true)

### Параметры каждой луны (массив `moons`):
- `id`: уникальный идентификатор (например, "moon_primary")
- `color`: цвет верхней полусферы (hex, "#aaaaaa")
- `bottomColorOpacity`: затемнение нижней полусферы (0.0 = как верхняя, 1.0 = чёрная) (0.5)
- `reflectCoef`: коэффициент отражения солнечного света (0.0..3.0, >1 упирается в белый) (1.0)
- `orbit_distance`: расстояние от центра мира (50)
- `radius`: радиус сферы (2.0)
- `tilt`: наклон оси орбиты в радианах (-π..π) (0)
- `orbit_offset`: стартовый угол на орбите в радианах (0..2π) (0)
- `speed`: скорость обращения (любое число, отрицательное = ретроградное) (1.0)
- `cycle_days`: период смены фазы в оборотах (1..30) (1)
- `phase`: текущая фаза, влияет на начальный spin (0..31) (0)
- `spin`: производное от phase, начальный поворот (вычисляется автоматически)
- `lookAtSun`: ориентация оси вращения на солнце (false)
- `submoons`: массив спутников этой луны (параметры см. [[m_submoon]])
- `circles`: массив колец этой луны (параметры см. [[m_mooncircles]])
- `visible`: видимость луны (true/false)

## Механика

### Позиция и движение

Луна движется по орбите вокруг центра мира (Z-up: X=Восток, Y=Север, Z=Верх).  
Позиция рассчитывается как:
angle = totalDays * 2π * speed + orbit_offset
P_base = R * (sin(angle), 0, -cos(angle))
P = Rz(tilt) * P_base
Позиция и ориентация записываются в WorldState (`moon.positions.{moonId}`, `moon.orientations.{moonId}`) для использования подмодулями [[m_submoon]] и [[m_mooncircles]].

### Двухполусферная модель

Каждая луна состоит из двух полусфер в одном `pivot` (Object3D):
- `topMesh`: верхняя полусфера, цвет = `sunColor * moonColor * reflectCoef`
- `bottomMesh`: нижняя полусфера, цвет = `topColor * (1 - bottomColorOpacity)`

Геометрия полусфер повёрнута на 90° вокруг X, чтобы полюс смотрел вдоль локальной Z pivot'а.

### Вращение (lookAtSun = false)
Плавное вращение вокруг локальной оси Z pivot'а:
omega = (π/8) / cycle_days [радиан в день]
currentSpin += omega * deltaDays
pivot.rotation.z = currentSpin
Фаза инкрементируется при `fullCyclesDone % cycle_days == 0`.

### Вращение (lookAtSun = true)
Pivot ориентируется так, чтобы локальная ось Z смотрела на солнце.  
`tilt` работает как roll вокруг оси "луна-солнце".  
Ориентация интерполируется через `slerp` (коэффициент 0.15) для плавного перехода без скачков.  
Фаза определяется геометрически:
V = normalize(observerPos - moonPos) // наблюдатель в (0,0,0)
S = normalize(sunPos - moonPos)
cosPhase = dot(V, S)
geometricPhaseId = floor((cosPhase + 1) / 2 * 8) % 8 // 0..7
0 = новолуние, 4 = полнолуние.

### Архитектурное решение: позиция наблюдателя
Сейчас: `observerPos = (0,0,0)` (центр мира).  
Заложена возможность переключения режима через `observer_mode`:
- `"center"`: фиксированный наблюдатель (текущий).
- `"camera_xy"`: проекция камеры на плоскость мира (для TPP/FPP, будущее).

### Цвет
- Верхняя полусфера: `sunColor * moonColor * reflectCoef`
- Нижняя полусфера: `topColor * (1 - bottomColorOpacity)`
- Ночное освещение (DirectionalLight) удалено.

### Мульти-поддержка
- Каждая луна независима, имеет свой `pivot` и две полусферы.
- Можно добавлять/удалять луны через GUI в реальном времени.
- Поддержка спутников (submoons) через подмодуль [[m_submoon]].
- Поддержка колец (mooncircles) через подмодуль [[m_mooncircles]].

## GUI (lil-gui)
При `debug_mode: true` создаётся интерактивная панель:
- Кнопка `+ Add Moon` для добавления новой луны
- Папка для каждой луны с параметрами:
  - `Visible`: чекбокс видимости
  - `Top Color`, `Bottom Opacity`: color picker и слайдер
  - `Reflect Coef`, `Orbit Dist`, `Radius`: ползунки
  - `Axis Tilt`, `Orbit Offset`, `Speed`: ползунки
  - `Cycle Days`, `Phase`: ползунки (целые числа)
  - `LookAt Sun`: чекбокс переключения режима
  - `✕ Remove`: кнопка удаления луны

## WorldState

### Записывает:
- `moon.positions.{moonId}` — позиции лун (для submoons и circles)
- `moon.orientations.{moonId}` — ориентации лун (кватернионы, для circles)
- `m_moon.settings` — настройки лун (для submoons и circles)

### Не записывает геймплейные данные (модуль "молча существует").

## События

### Публикует:
- `MOON_CYCLE_COMPLETED`: публикуется при завершении полного оборота. Данные:
`javascript`
{
datetime: { day, day_progress },
moonId: string,
fullCyclesDone: int,
Phase: int, // при lookAtSun=false — счётчик фаз; при lookAtSun=true — geometricPhaseId (0..7)
lookAtSun: bool
}
- `MOON_ADDED`: публикуется при добавлении новой луны через GUI. Данные:
`javascript`
{
  moonId: string,
  moonConfig: object
}
- `MOON_REMOVED`: публикуется при удалении луны через GUI. Данные:
{
  moonId: string
}
### Подписывается:
Пока не подписывается на события других модулей.

### Подмодули

[[m_submoon]] — спутники лун (вращаются вокруг родителей, всегда LookAtSun).
[[m_mooncircles]] — кольца лун (вращаются вместе с родителями, наследуют ориентацию).
### Связано

[[m_daynight]] — читает sunMesh для цвета и позиции солнца
[[m_cycler]] — родительский модуль
### Код

proto/modules/m_cycler/m_moon/m_moon.js
proto/modules/m_cycler/m_moon/c_moon.json
Changelog
# v0.0.6 (2026-12-23):
Добавлен подмодуль [[m_mooncircles]] для колец лун.
m_moon теперь записывает ориентации лун в WorldState (moon.orientations.{moonId}) для circles.
Добавлено поле circles в конфиг луны.
Добавлены события MOON_ADDED/MOON_REMOVED для синхронизации подмодулей.
# v0.0.5 (2026-12-23):
Добавлен подмодуль [[m_submoon]] для спутников лун.
m_moon теперь записывает позиции лун в WorldState (moon.positions.{moonId}) для submoons.
m_moon записывает настройки в WorldState (m_moon.settings) для submoons и circles.
Убрано ограничение на speed в GUI (теперь -10..10, в коде — любое число).
Добавлены поля submoons и circles в конфиг луны.
# v0.0.4 (2026-12-23) — Полная переработка:
Удалена геометрическая маска фаз (шейдер, полусфера-маска, логика "двух сил", DirectionalLight)
Заменена на двухполусферную модель: верхняя — цветная, нижняя — тёмная
Добавлено плавное вращение (Вариант B): omega = (π/8) / cycle_days радиан в день
Добавлены параметры cycle_days и phase для управления сменой фаз
Добавлен параметр lookAtSun для геометрических фаз (ось вращения направлена на солнце)
Реализован slerp для плавного перехода ориентации без скачков
Геометрия полусфер повёрнута на 90° для корректной работы LookAtSun
Событие MOON_PHASE_CHANGED заменено на MOON_CYCLE_COMPLETED с полем Phase
Заложена архитектура для переключения режима наблюдателя (observer_mode)
Удалены параметры: mask_*, light_intensity, azimuth_offset, orbit_direction
# v0.0.3 (2026-12-22):
Создан базовый подмодуль m_moon с визуализацией сферы и DirectionalLight
Добавлена поддержка массива лун (moons в конфиге)
Реализована математическая маска фаз через pivot и кватернионы
Добавлена интеграция lil-gui для интерактивной отладки
# v0.0.2 (2026-12-21):
Добавлена поддержка массива лун
Реализована математическая маска фаз через pivot и makeBasis
