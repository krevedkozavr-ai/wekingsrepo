---
type: module
id: m_test_point
status: active
parent: m_test
depends_on: [m_renderer]
---

# Точка-маркер (m_test_point)

## Назначение
Создаёт красную сферу в мире для отладки рендера и камеры. Точка существует только когда `point_visible = true`.

## Логика
- При активации с `point_visible=true` создаёт `THREE.Mesh` (сфера, красный цвет)
- Сохраняет координаты в `worldState.set('test.point', ...)`
- Публикует события для других модулей

## Параметры (settings)
- `point_x`, `point_y`, `point_z` — координаты
- `point_visible` — показывать ли точку

## События
- Публикует: `POINT_CREATED`, `POINT_REMOVED`

## Зависимости
- [[m_renderer]] — получает сцену для создания меша

## Связано
- [[m_camera]] — камера может следить за точкой
- [[m_test]] — родительский модуль

## Код
- `proto/modules/m_test/m_test_point/m_test_point.js`
- `proto/modules/m_test/m_test_point/c_test_point.json`