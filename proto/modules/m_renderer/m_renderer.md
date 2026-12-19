---
type: module
id: m_renderer
status: active
parent: null
depends_on: []
---

# Рендерер (m_renderer)

## Назначение
Инициализирует Three.js сцену, камеру и WebGL-рендерер. Настраивает ориентацию Z-up (как в CAD/Blender).

## Логика
- Создаёт `THREE.Scene` с `scene.up = (0,0,1)`
- Создаёт `THREE.PerspectiveCamera` с `camera.up = (0,0,1)`
- Добавляет сетку (GridHelper), оси (AxesHelper), освещение (Ambient + Directional)
- Сохраняет сцену и камеру в WorldState для других модулей

## API (через WorldState)
- `worldState.get('renderer.scene')` → THREE.Scene
- `worldState.get('renderer.camera')` → THREE.PerspectiveCamera

## Параметры (settings)
- `background_color` — цвет фона (по умолчанию #1a1a1a)
- `fov` — угол обзора камеры (по умолчанию 60)
- `near`, `far` — плоскости отсечения камеры

## События
- (нет)

## Зависимости
- (нет)

## Связано
- [[m_camera]] — управляет камерой из рендера
- [[m_voxel_renderer]] — рендерит поверхности на сцене

## Код
- `proto/modules/m_renderer/m_renderer.js`
- `proto/modules/m_renderer/c_renderer.json`