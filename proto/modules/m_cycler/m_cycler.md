---
type: module
id: m_cycler
status: active
parent: null
depends_on: []
---

# Циклер (m_cycler)

## Назначение
Менеджер времени, погоды и сезонов. В будущем будет публиковать `TIME_TICK` и управлять подмодулями.

## Подмодули
- [[m_daynight]] — солнце и тени

## Связано
- [[m_renderer]] — подмодули циклера добавляют свет на сцену

## Код
- `proto/modules/m_cycler/m_cycler.js`
- `proto/modules/m_cycler/c_cycler.json`