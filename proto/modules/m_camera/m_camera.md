---
type: module
id: m_camera
status: active
---
# Управление камерой (m_camera)

## Назначение
Кастомное управление камерой с режимами TPP и TopDown.

## Режимы
- **TPP**: WASD + Q/E + Ctrl/Space + мышь (ЛКМ-свайп, ПКМ-вращение)
- **TopDown**: WASD + Ctrl/Space + ЛКМ-свайп

## События
- Публикует: `CAMERA_MODE_CHANGE`, `CAMERA_VIEW_CHANGE`, `CAMERA_MOUSE_TOGGLE`

## Зависимости
- [[m_renderer]]