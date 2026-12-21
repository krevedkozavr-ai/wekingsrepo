type: module
id: m_daynight
status: active
parent: m_cycler
depends_on: [m_cycler, m_renderer]

# День/Ночь (m_daynight)

## Назначение
Управляет освещением сцены: направленный свет (солнце) и общее освещение (ambient). Реагирует на события времени из [[m_cycler]] для создания цикла дня и ночи.

## Архитектура
- Подписывается на событие `TIME_TICK` через [[EventBus]]
- Читает `day_progress` (0.0-1.0) из `WorldState` по пути `time`
- Рассчитывает позицию солнца и интенсивность освещения на основе прогресса дня

## Формулы расчета (Z-up ориентация)
### Позиция солнца
angle = day_progress * 2π
x = radius * sin(angle) // Восток-Запад
z = -radius * cos(angle) // Верх-Низ (зенит в 0.5)
y = 0 // Пока без наклона оси
### Интенсивность освещения
daylight_factor = max(0, -cos(angle)) // 1.0 в полдень, 0.0 в полночь
sun_intensity = daylight_factor * settings.sun_intensity
ambient_intensity = ambient_night + daylight_factor * (ambient_day - ambient_night)

## Связано
- [[m_cycler]] — публикует `TIME_TICK` с данными о времени
- [[m_renderer]] — предоставляет сцену для добавления источников света
- `proto/core/WorldState.js` — хранит текущее время и прогресс дня

## Код
- `proto/modules/m_cycler/m_daynight/m_daynight.js`
- `proto/modules/m_cycler/m_daynight/c_daynight.json`

## Конфигурация (c_daynight.json)
- `sun_radius` — радиус орбиты солнца (по умолчанию 100)
- `sun_intensity` — максимальная интенсивность направленного света (по умолчанию 1.2)
- `ambient_intensity_day` — интенсивность ambient днем (по умолчанию 0.6)
- `ambient_intensity_night` — интенсивность ambient ночью (по умолчанию 0.1)

## Changelog
### v0.0.2 (2026-12-21)
- Реализована подписка на событие `TIME_TICK` из [[m_cycler]]
- Добавлен расчет позиции солнца на основе `day_progress` (дуга в плоскости X-Z)
- Реализована плавная смена интенсивности освещения (солнце и ambient)
- Добавлена функция `onSettingsChanged` для применения изменений конфига на лету
- Оптимизация: обновление происходит только при событии `TIME_TICK`, а не каждый кадр

## Связано
- [[m_cycler]] — публикует `TIME_TICK` с данными о времени
- [[m_renderer]] — предоставляет сцену для добавления источников света
- `proto/core/WorldState.js` — хранит текущее время и прогресс дня

## Код
- `proto/modules/m_cycler/m_daynight/m_daynight.js`
- `proto/modules/m_cycler/m_daynight/c_daynight.json`

## Конфигурация (c_daynight.json)
- `sun_radius` — радиус орбиты солнца (по умолчанию 100)
- `sun_intensity` — максимальная интенсивность направленного света (по умолчанию 1.2)
- `ambient_intensity_day` — интенсивность ambient днем (по умолчанию 0.6)
- `ambient_intensity_night` — интенсивность ambient ночью (по умолчанию 0.1)

## Changelog
### v0.0.2 (2026-12-21)
- Реализована подписка на событие `TIME_TICK` из [[m_cycler]]
- Добавлен расчет позиции солнца на основе `day_progress` (дуга в плоскости X-Z)
- Реализована плавная смена интенсивности освещения (солнце и ambient)
- Добавлена функция `onSettingsChanged` для применения изменений конфига на лету
- Оптимизация: обновление происходит только при событии `TIME_TICK`, а не каждый кадр
