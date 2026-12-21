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
    headYaw: 0,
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
                state.headYaw = state.bodyYaw;
                break;
            }
        }
    }

    eventUnsubscribers.push(eventBus.subscribe('ENTITY_CREATED', (d) => {
        if (d.entity && d.entity.type === 'player') {
            targetEntity = d.entity;
            state.bodyYaw = targetEntity.rotation.yaw || 0;
            state.targetBodyYaw = state.bodyYaw;
            state.headYaw = state.bodyYaw;
        }
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MODE_CHANGE', (d) => {
        state.currentMode = d.mode;
    }));

    eventUnsubscribers.push(eventBus.subscribe('MOVE_INPUT', (d) => {
        state.isMoving = d.isMoving;
        state.input = { dx: d.dx || 0, dy: d.dy || 0 };
    }));

    eventUnsubscribers.push(eventBus.subscribe('ENTITY_ROTATE', (d) => {
        state.targetBodyYaw = normalizeAngle(d.yaw);
        state.bodyYaw = state.targetBodyYaw;
        if (targetEntity?.pivot) {
            targetEntity.pivot.rotation.z = Math.PI / 2 - state.bodyYaw;
        }
        targetEntity.rotation.yaw = state.bodyYaw;
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_VIEW_UPDATED', (d) => {
        if (!targetEntity) return;

        // Скрытие мешей в FPP
        if (targetEntity.mesh) targetEntity.mesh.visible = !d.isFPP;
        if (targetEntity.headYawMesh) targetEntity.headYawMesh.visible = !d.isFPP;

        if (state.currentMode === 'interact') {
            state.headYaw = d.headYaw;
			state.headPitch = d.headPitch;

            // Логика "несворачиваемой шеи"
            let delta = normalizeAngle(state.headYaw - state.bodyYaw);
            if (Math.abs(delta) > state.maxHeadAngleRad) {
                state.targetBodyYaw = normalizeAngle(state.headYaw - Math.sign(delta) * state.maxHeadAngleRad);
            } else {
                state.targetBodyYaw = state.headYaw;
            }

            // === РАЗДЕЛЁННОЕ ВРАЩЕНИЕ ГОЛОВЫ ===
            // Горизонтальный поворот (относительно тела)
            const rel = normalizeAngle(state.headYaw - state.bodyYaw);
            if (targetEntity.headYawMesh) {
                targetEntity.headYawMesh.rotation.z = rel - Math.PI / 2;
            }
            // Вертикальный наклон (локальная ось X, теперь корректно работает)
            const ele = normalizeAngle(state.headPitch);
			if (targetEntity.headPitchMesh) {
                targetEntity.headPitchMesh.rotation.x = -ele; // Меняем X на Y из-за поворота родителя на -90
            }

            targetEntity.rotation.headYaw = state.headYaw;
            targetEntity.rotation.headPitch = d.headPitch;
        }
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_FORCE_YAW', (d) => {
        state.headYaw = d.yaw;
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_ROTATION_STOPPED', (d) => {
        if (!state.isMoving && state.currentMode === 'interact') {
            state.targetBodyYaw = d.yaw;
        }
    }));
}

export function update(deltaTime) {
    if (!targetEntity) return;

    if (state.currentMode === 'interact') {
        // Плавный доворот тела
        state.bodyYaw = normalizeAngle(lerpAngle(state.bodyYaw, state.targetBodyYaw, state.lerpFactor));

        if (targetEntity.pivot) {
            targetEntity.pivot.rotation.z = Math.PI / 2 - state.bodyYaw;
        }
        targetEntity.rotation.yaw = state.bodyYaw;

        // Несворачиваемая шея: если тело ушло дальше лимита — тянем голову (и камеру) за собой
        let delta = normalizeAngle(state.headYaw - state.bodyYaw);
        if (Math.abs(delta) > state.maxHeadAngleRad) {
            const forcedHeadYaw = normalizeAngle(state.bodyYaw + Math.sign(delta) * state.maxHeadAngleRad);
            state.headYaw = forcedHeadYaw;
            eventBusRef.publish('CAMERA_FORCE_YAW', { yaw: forcedHeadYaw });
        }

        // Движение
        if (state.isMoving) {
            const speed = (settingsRef?.move_speed || 5) * deltaTime;
            targetEntity.position.x += state.input.dx * speed;
            targetEntity.position.y += state.input.dy * speed;

            if (targetEntity.pivot) {
                targetEntity.pivot.position.set(
                    targetEntity.position.x,
                    targetEntity.position.y,
                    targetEntity.position.z
                );
            }
            eventBusRef.publish('ENTITY_MOVED', { entity: targetEntity });
        }
    }
}

export function destroy() {
    eventUnsubscribers.forEach(u => u());
}