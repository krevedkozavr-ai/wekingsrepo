---
type: module
id: m_renderer
status: active
---
# Рендерер (m_renderer)

## Назначение
Инициализирует Three.js сцену, камеру и рендерер. Настраивает Z-up ориентацию.

## API
- `worldState.get('renderer.scene')` → THREE.Scene
- `worldState.get('renderer.camera')` → THREE.PerspectiveCamera

## События
- Слушает: `POINT_CREATED`

## Зависимости
- (нет)

## Связано
[[m_camera]] [[m_voxel_renderer]]