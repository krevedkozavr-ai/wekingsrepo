---
type: module
id: m_test
status: active
parent: null
depends_on: []
---

# Тестовый модуль (m_test)

## Назначение
Базовый модуль для проверки работы ядра, шины событий и хотсвапа.

## Логика
- Публикует `TEST_EVENT` с интервалом `tick_rate`
- Подписывается на `TIME_TICK` (будущее событие циклера)

## Параметры (settings)
- `tick_rate` — интервал в секундах
- `debug_mode` — выводить ли логи
- `message` — текст для вывода

## Связано
- [[m_test_point]] — дочерний модуль

## Код
- `proto/modules/m_test/m_test.js`
- `proto/modules/m_test/c_test.json`