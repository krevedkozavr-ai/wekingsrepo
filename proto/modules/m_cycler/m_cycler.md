type: module
id: m_cycler
status: active
parent: null
depends_on: []
# Циклер (m_cycler)

## Назначение
Менеджер времени, погоды и сезонов. Публикует события `TIME_TICK`, `DAY_CHANGED`, `SEASON_CHANGED` и управляет подмодулями.

## Подмодули
- [[m_daynight]] — солнце и тени (реагирует на `TIME_TICK`)
- [[m_twilight]] — рассветы и закаты (реагирует на `TIME_TICK`, читает объекты из `m_daynight`)
- [[m_moon]] — луны, фазы, ночное освещение (реагирует на `TIME_TICK`, читает солнце из `m_daynight`)

## Связано
- [[m_renderer]] — подмодули циклера добавляют свет на сцену
- `proto/core/EventBus.js`
- `proto/core/WorldState.js`

## Код
- `proto/modules/m_cycler/m_cycler.js`
- `proto/modules/m_cycler/c_cycler.json`

## Changelog
- **v0.0.2 (2026-12-22)**:
  - Добавлен подмодуль [[m_moon]] для управления лунами, их фазами и ночным освещением
- **v0.0.2 (2026-12-21)**:
  - Реализован полноценный тикер времени с независимым от FPS накоплением `deltaTime`
  - Добавлена поддержка настраиваемой скорости времени (`day_duration_seconds`)
  - Реализована логика сезонов на основе строки `season_string` (например, "wsShSawc")
  - Время, прогресс дня/сезона, а также `daylight_hours`/`night_hours` сохраняются в `WorldState` по пути `time`
  - Публикация событий: `TIME_TICK` (строго при смене минуты), `DAY_CHANGED`, `SEASON_CHANGED`
  - Добавлен `debug_mode` для вывода текущего времени в консоль при `TIME_TICK`
  - Добавлена возможность паузы (`pause` в конфиге)
  - Добавлен подмодуль [[m_twilight]] для рассветов/закатов