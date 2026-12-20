let eventUnsubscribers = [];
let eventBusRef = null;
let targetEntity = null;
let worldStateRef = null;
let currentMode = 'freecam';
let currentInput = { dx: 0, dy: 0, isMoving: false };
let currentYaw = 0;

export function init(worldState, eventBus, settings) {
    console.log('Player controller initialized');
    worldStateRef = worldState;
    eventBusRef = eventBus;

    // ЗАЩИТА: Проверяем, не создана ли сущность УЖЕ (из-за порядка загрузки модулей)
    const entities = worldState.get('entities');
    if (entities instanceof Map && entities.size > 0) {
        for (const ent of entities.values()) {
            if (ent && ent.type === 'player') {
                targetEntity = ent;
                currentYaw = targetEntity.rotation.yaw || 0;
                console.log('✅ Player controller found existing player entity:', targetEntity.id);
                break;
            }
        }
    }

    if (!targetEntity) {
        console.warn('⚠️ Player entity not found yet, waiting for ENTITY_CREATED event');
    }

    // Подписываемся на будущие создания (на случай динамического спавна)
    eventUnsubscribers.push(eventBus.subscribe('ENTITY_CREATED', (data) => {
        if (data.entity && data.entity.type === 'player') {
            targetEntity = data.entity;
            currentYaw = targetEntity.rotation.yaw || 0;
            console.log('✅ Player controller now managing:', targetEntity.id);
        }
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MODE_CHANGE', (data) => {
        currentMode = data.mode;
        console.log('Player controller mode:', currentMode);
    }));

    eventUnsubscribers.push(eventBus.subscribe('MOVE_INPUT', (data) => {
        currentInput = data;
    }));

    eventUnsubscribers.push(eventBus.subscribe('ENTITY_ROTATE', (data) => {
        currentYaw = data.yaw;
    }));
}

export function update(deltaTime) {
    if (!targetEntity) {
        return;
    }
    
    if (currentMode !== 'interact') {
        return;
    }

    const speed = 5 * deltaTime;

    if (currentInput.isMoving) {
        // Обновляем логическую позицию
        targetEntity.position.x += currentInput.dx * speed;
        targetEntity.position.y += currentInput.dy * speed;
        
        // Обновляем ТОЛЬКО pivot (родительский объект)
        // Mesh - дочерний элемент, он двигается вместе с pivot автоматически
        if (targetEntity.pivot) {
            targetEntity.pivot.position.set(
                targetEntity.position.x, 
                targetEntity.position.y, 
                targetEntity.position.z
            );
        }

        // Применяем поворот к pivot
        targetEntity.rotation.yaw = currentYaw;
        if (targetEntity.pivot) {
            targetEntity.pivot.rotation.z = currentYaw;
        }

        eventBusRef.publish('ENTITY_MOVED', { entity: targetEntity });
    } else if (currentYaw !== targetEntity.rotation.yaw) {
        // Только поворот без движения (например, при нажатии Q/E)
        targetEntity.rotation.yaw = currentYaw;
        if (targetEntity.pivot) {
            targetEntity.pivot.rotation.z = currentYaw;
        }
        eventBusRef.publish('ENTITY_MOVED', { entity: targetEntity });
    }
}

export function destroy() {
    console.log('Player controller destroyed');
    eventUnsubscribers.forEach(u => u());
}