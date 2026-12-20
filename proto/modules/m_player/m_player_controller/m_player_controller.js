let eventUnsubscribers = [];
let eventBusRef = null;
let targetEntity = null;
let settingsRef = null;

let state = {
    currentMode: 'freecam',
    isMoving: false,
    input: { dx: 0, dy: 0 },
    bodyYaw: 0,
    targetBodyYaw: 0,
    maxHeadAngleRad: 35 * Math.PI / 180,
    lerpFactor: 0.15
};

function normalizeAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
}

function lerpAngle(cur, tgt, f) {
    return cur + normalizeAngle(tgt - cur) * f;
}

export function init(worldState, eventBus, settings) {
    console.log('Player controller initialized');
    eventBusRef = eventBus;
    settingsRef = settings;
    
    state.maxHeadAngleRad = (settings.max_head_angle_deg || 35) * Math.PI / 180;
    state.lerpFactor = settings.lerp_factor || 0.15;

    const entities = worldState.get('entities');
    if (entities instanceof Map) {
        for (const ent of entities.values()) {
            if (ent && ent.type === 'player') {
                targetEntity = ent;
                state.bodyYaw = targetEntity.rotation.yaw || 0;
                state.targetBodyYaw = state.bodyYaw;
                break;
            }
        }
    }

    eventUnsubscribers.push(eventBus.subscribe('ENTITY_CREATED', (d) => {
        if (d.entity && d.entity.type === 'player') {
            targetEntity = d.entity;
            state.bodyYaw = targetEntity.rotation.yaw || 0;
            state.targetBodyYaw = state.bodyYaw;
        }
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MODE_CHANGE', (d) => {
        state.currentMode = d.mode;
    }));

    // === Движение с плавным поворотом тела (убран мгновенный прыжок) ===
    eventUnsubscribers.push(eventBus.subscribe('MOVE_INPUT', (d) => {
        state.isMoving = d.isMoving;
        state.input = { dx: d.dx || 0, dy: d.dy || 0 };
        if (d.isMoving && d.yaw !== undefined && state.currentMode === 'interact') {
            state.targetBodyYaw = d.yaw;
            // УБРАНО: state.bodyYaw = d.yaw; — теперь поворот плавный через lerp
        }
    }));

    // Явный поворот через Q/E
    eventUnsubscribers.push(eventBus.subscribe('ENTITY_ROTATE', (d) => {
        state.targetBodyYaw = d.yaw;
        state.bodyYaw = d.yaw;
        if (targetEntity?.pivot) {
            targetEntity.pivot.rotation.z = Math.PI / 2 - state.bodyYaw;
        }
        targetEntity.rotation.yaw = state.bodyYaw;
    }));

    // Камера (танковая башня + FPP)
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_VIEW_UPDATED', (d) => {
        if (!targetEntity) return;

        // Скрытие мешей в FPP
        if (targetEntity.mesh) targetEntity.mesh.visible = !d.isFPP;
        if (targetEntity.headMesh) targetEntity.headMesh.visible = !d.isFPP;

        if (state.currentMode === 'interact') {
            const delta = normalizeAngle(d.headYaw - state.bodyYaw);
            
            if (!state.isMoving) {
                // В покое: доворачиваем тело к направлению головы
                if (Math.abs(delta) > state.maxHeadAngleRad) {
                    state.targetBodyYaw = d.headYaw - Math.sign(delta) * state.maxHeadAngleRad;
                } else {
                    state.targetBodyYaw = d.headYaw;
                }
            }
            // При движении тело поворачивается к направлению движения (через lerp)

            // Визуальный поворот головы (с компенсацией -90°)
            const rel = normalizeAngle(d.headYaw - state.bodyYaw);
            if (targetEntity.headMesh) {
                targetEntity.headMesh.rotation.z = rel - Math.PI / 2;
                targetEntity.headMesh.rotation.x = d.headPitch;
            }
            targetEntity.rotation.headYaw = d.headYaw;
            targetEntity.rotation.headPitch = d.headPitch;
        }
    }));

    // Окончание вращения
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_ROTATION_STOPPED', (d) => {
        if (!state.isMoving && state.currentMode === 'interact') {
            state.targetBodyYaw = d.yaw;
        }
    }));
}

export function update(deltaTime) {
    if (!targetEntity) return;

    // Движение + плавный поворот тела
    if (state.isMoving && state.currentMode === 'interact') {
        const speed = (settingsRef?.move_speed || 5) * deltaTime;
        targetEntity.position.x += state.input.dx * speed;
        targetEntity.position.y += state.input.dy * speed;
        
        // Плавный поворот тела к направлению движения
        state.bodyYaw = lerpAngle(state.bodyYaw, state.targetBodyYaw, state.lerpFactor);
        if (targetEntity.pivot) {
            targetEntity.pivot.rotation.z = Math.PI / 2 - state.bodyYaw;
        }
        targetEntity.rotation.yaw = state.bodyYaw;
        
        if (targetEntity.pivot) {
            targetEntity.pivot.position.set(
                targetEntity.position.x,
                targetEntity.position.y,
                targetEntity.position.z
            );
        }
        eventBusRef.publish('ENTITY_MOVED', { entity: targetEntity });
    } 
    // Плавный доворот тела в покое
    else if (state.currentMode === 'interact') {
        state.bodyYaw = lerpAngle(state.bodyYaw, state.targetBodyYaw, state.lerpFactor);
        if (targetEntity.pivot) {
            targetEntity.pivot.rotation.z = Math.PI / 2 - state.bodyYaw;
        }
        targetEntity.rotation.yaw = state.bodyYaw;
    }
}

export function destroy() {
    eventUnsubscribers.forEach(u => u());
}