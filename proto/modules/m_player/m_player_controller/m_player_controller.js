let eventUnsubscribers = [];
let keys = {};
let entity = null;
let worldStateRef = null;
let currentMode = 'freecam';

export function init(worldState, eventBus, settings) {
    console.log('Player controller initialized');
    worldStateRef = worldState;
    
    const entityId = settings.entity_id || 'player1';
    entity = worldState.get(`entities.${entityId}`);
    
    if (!entity) {
        console.error(`Entity ${entityId} not found!`);
        return;
    }

    // Подписываемся на смену режима камеры
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MODE_CHANGE', (data) => {
        currentMode = data.mode;
        console.log('Player controller mode:', currentMode);
    }));

    window.addEventListener('keydown', e => keys[e.code] = true);
    window.addEventListener('keyup', e => keys[e.code] = false);
}

export function update(deltaTime) {
    if (!entity || currentMode !== 'interact') return; // Только в режиме Interact

    const speed = 5 * deltaTime; // Пока фиксированная, потом от статов

    let dx = 0, dy = 0;
    if (keys['KeyW']) dy += 1;
    if (keys['KeyS']) dy -= 1;
    if (keys['KeyA']) dx -= 1;
    if (keys['KeyD']) dx += 1;

    if (dx !== 0 || dy !== 0) {
        entity.position.x += dx * speed;
        entity.position.y += dy * speed;
        
        // Обновляем меш
        if (entity.mesh) {
            entity.mesh.position.set(entity.position.x, entity.position.y, entity.position.z);
        }

        // Публикуем событие
        worldStateRef.get('eventBus')?.publish('ENTITY_MOVED', { entity });
    }
}

export function destroy() {
    console.log('Player controller destroyed');
    window.removeEventListener('keydown', e => keys[e.code] = false);
    window.removeEventListener('keyup', e => keys[e.code] = false);
    eventUnsubscribers.forEach(u => u());
}