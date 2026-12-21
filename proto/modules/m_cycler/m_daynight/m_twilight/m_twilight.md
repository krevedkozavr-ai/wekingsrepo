type: module
id: m_twilight
status: active
parent: m_daynight
depends_on: [m_daynight]

# Рассветы и закаты (m_twilight)

## Назначение
Меняет цвета солнца, направленного света и ambient в зависимости от фазы дня (рассвет/день/закат/ночь) и текущего сезона. Читает ссылки на объекты освещения из `WorldState`, установленные [[m_daynight]].

## Архитектура
- Подписывается на событие `TIME_TICK` через [[EventBus]]
- Читает `day_progress`, `season_index`, `daylight_hours` из `WorldState` по пути `time`
- Получает ссылки на объекты: `daynight.sunMesh`, `daynight.dirLight`, `daynight.ambientLight`
- Рассчитывает фазу дня и интерполирует цвет по ключевым точкам (color stops)
- Применяет итоговый цвет ко всем трем объектам освещения

## Фазы дня
dawnStart = 0.5 - dayFraction/2 - twilightDuration
dawnEnd = 0.5 - dayFraction/2
dayEnd = 0.5 + dayFraction/2
duskEnd = dayEnd + twilightDuration
где:
dayFraction = daylight_hours / 24
twilightDuration = dayFraction * twilight_duration_factor[season]

## Интерполяция цветов
- Для каждой фазы (рассвет/закат) задан массив color stops: `{position: 0..1, color: hex}`
- Модуль находит два ближайших стопа и линейно интерполирует между ними через `THREE.Color.lerp`
- Для фазы "день" используется белый цвет `#ffffff`
- Для фазы "ночь" используется темно-синий `#1a1a3e`
- Ambient получает тот же цвет, но с пониженной яркостью (0.3 ночью, 0.7 в остальных фазах)

## Связано
- [[m_daynight]] — родительский модуль, создает объекты освещения и сохраняет ссылки в `WorldState`
- [[m_cycler]] — публикует `TIME_TICK` с данными о времени и сезоне
- `proto/core/WorldState.js` — источник данных о времени и ссылки на объекты

## Код
- `proto/modules/m_cycler/m_daynight/m_twilight/m_twilight.js`
- `proto/modules/m_cycler/m_daynight/m_twilight/c_twilight.json`

## Конфигурация (c_twilight.json)
- `enabled` — галочка включения модуля (по умолчанию true)
- `seasons` — объект с настройками для каждого индекса сезона (0-7):
  - `twilight_duration_factor` — доля светового дня, занимаемая рассветом/закатом (например, 0.3 = 30% от дня)
  - `dawn_colors` — массив color stops для рассвета (от ночи к дню)
  - `dusk_colors` — массив color stops для заката (от дня к ночи)

## Changelog
### v0.0.2 (2026-12-21)
- Первый релиз модуля
- Реализована интерполяция цветов по ключевым точкам для рассветов и закатов
- Добавлена поддержка индивидуальных настроек для каждого из 8 сезонов
- Изменение цвета применяется ко всем трем объектам: `sunMesh`, `dirLight`, `ambientLight`
- Добавлена галочка `enabled` для отключения модуля без удаления
