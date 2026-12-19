---
type: module
id: m_camera
status: active
parent: null
depends_on: [m_renderer]
---

# Управление камерой (m_camera)

## Назначение
Кастомное управление камерой с режимами FreeCam (TPP/TopDown) и Interact (заглушка).

## Режимы
- **TPP**: WASD (относительно yaw) + Q/E (yaw) + Ctrl/Space (Z) + мышь (ЛКМ-свайп, ПКМ-вращение)
- **TopDown**: WASD (строго по осям мира) + Ctrl/Space (высота камеры) + ЛКМ-свайп. Скролл инвертирован.
- **Interact**: заглушка (будет ограничивать радиус камеры и менять проекции)

## Логика
- Получает камеру из `worldState.get('renderer.camera')`
- Каждый кадр в `update()` пересчитывает позицию камеры на основе state
- UI-кнопки создаются динамически и публикуют события

## Параметры (settings)
- `move_speed`, `rot_speed`, `mouse_sensitivity`
- `tpp_distance`, `topdown_height`

## События
- Публикует: `CAMERA_MODE_CHANGE`, `CAMERA_VIEW_CHANGE`, `CAMERA_MOUSE_TOGGLE`

## Зависимости
- [[m_renderer]] — получает камеру

## Связано
- [[m_test_point]] — камера может следить за точкой (в будущем)

## Код
- `proto/modules/m_camera/m_camera.js`
- `proto/modules/m_camera/c_camera.json`