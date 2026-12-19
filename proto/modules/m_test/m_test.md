---
type: module
id: m_test
status: active
---
# Тестовый модуль (m_test)

## Назначение
Базовый модуль для проверки работы ядра, шины событий и хотсвапа.

## API
- `init(worldState, eventBus, settings)`
- `onSettingsChanged(newSettings)`
- `update(dt)`
- `destroy()`

## Зависимости
- (нет)

## Связано
[[m_test_point]]