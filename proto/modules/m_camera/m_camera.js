import * as THREE from 'three';

let camera = null, eventBusRef = null, eventUnsubscribers = [];
let keys = {}, mouse = { isDraggingL: false, isDraggingR: false, lastX: 0, lastY: 0 };
let uiContainer = null, targetEntity = null, settingsRef = null;

let state = {
    mode: 'freecam', view: 'tpp', mouseEnabled: true,
    yaw: 0, pitch: 0, springarm_length: 15,
    target: { x: 0, y: 0, z: 5 }, freelook: false
};

export function init(worldState, eventBus, settings) {
    camera = worldState.get('renderer.camera');
    if (!camera) { console.error('Camera not found!'); return; }
    eventBusRef = eventBus;
    settingsRef = settings;

    const entities = worldState.get('entities');
    if (entities instanceof Map) {
        for (const ent of entities.values()) {
            if (ent && ent.type === 'player') {
                targetEntity = ent;
                state.target = { ...targetEntity.position };
                state.yaw = targetEntity.rotation.yaw || 0;
                break;
            }
        }
    }

    eventUnsubscribers.push(eventBus.subscribe('ENTITY_CREATED', (d) => {
        if (d.entity && d.entity.type === 'player') {
            targetEntity = d.entity;
            state.target = { ...targetEntity.position };
            state.yaw = targetEntity.rotation.yaw || 0;
        }
    }));
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MODE_CHANGE', (d) => {
        state.mode = d.mode;
        if (state.mode === 'interact' && targetEntity) {
            state.yaw = targetEntity.rotation.yaw || 0;
            state.target = { ...targetEntity.position };
        }
    }));
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_VIEW_CHANGE', (d) => {
        state.view = d.view;
        if (state.view === 'topdown') state.pitch = -Math.PI / 2 + 0.1;
        else if (state.view === 'tpp') {
            state.pitch = 0;
            if (state.mode === 'interact' && targetEntity) state.yaw = targetEntity.rotation.yaw || 0;
        }
    }));
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MOUSE_TOGGLE', (d) => { state.mouseEnabled = d.enabled; }));

    // === Принудительный поворот камеры от тела (несворачиваемая шея) ===
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_FORCE_YAW', (d) => {
        state.yaw = d.yaw;
    }));

    window.addEventListener('keydown', e => {
        keys[e.code] = true;
        if ((e.code === 'KeyQ' || e.code === 'KeyE') && state.mode === 'interact') {
            eventBusRef.publish('CAMERA_ROTATION_STOPPED', { yaw: state.yaw });
        }
    });
    window.addEventListener('keyup', e => keys[e.code] = false);

    const canvas = document.getElementById('canvas-container');
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', (e) => { if (state.mouseEnabled) e.preventDefault(); });

    createUI(eventBus);
}

function createUI(eventBus) {
    uiContainer = document.createElement('div');
    uiContainer.style.cssText = `position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:1000;display:flex;gap:10px;background:rgba(0,0,0,0.7);padding:10px;border-radius:8px;color:white;font-family:sans-serif;`;
    uiContainer.innerHTML = `
        <button id="btn-freecam" style="padding:5px 15px;background:#4CAF50;border:none;color:white;cursor:pointer;">FreeCam</button>
        <button id="btn-interact" style="padding:5px 15px;background:#555;border:none;color:white;cursor:pointer;">Interact</button>
        <div style="border-left:1px solid #777;margin:0 10px;"></div>
        <button id="btn-tpp" style="padding:5px 15px;background:#2196F3;border:none;color:white;cursor:pointer;">TPP</button>
        <button id="btn-topdown" style="padding:5px 15px;background:#555;border:none;color:white;cursor:pointer;">TopDown</button>
        <label style="display:flex;align-items:center;gap:5px;margin-left:10px;cursor:pointer;"><input type="checkbox" id="chk-mouse" checked> Mouse</label>`;
    document.body.appendChild(uiContainer);
    document.getElementById('btn-freecam').onclick = () => { eventBus.publish('CAMERA_MODE_CHANGE', { mode: 'freecam' }); updateButtonStyles('freecam'); };
    document.getElementById('btn-interact').onclick = () => { eventBus.publish('CAMERA_MODE_CHANGE', { mode: 'interact' }); updateButtonStyles('interact'); };
    document.getElementById('btn-tpp').onclick = () => { eventBus.publish('CAMERA_VIEW_CHANGE', { view: 'tpp' }); updateViewStyles('tpp'); };
    document.getElementById('btn-topdown').onclick = () => { eventBus.publish('CAMERA_VIEW_CHANGE', { view: 'topdown' }); updateViewStyles('topdown'); };
    document.getElementById('chk-mouse').onchange = (e) => { eventBus.publish('CAMERA_MOUSE_TOGGLE', { enabled: e.target.checked }); };
}
function updateButtonStyles(m) {
    document.getElementById('btn-freecam').style.background = m === 'freecam' ? '#4CAF50' : '#555';
    document.getElementById('btn-interact').style.background = m === 'interact' ? '#4CAF50' : '#555';
}
function updateViewStyles(v) {
    document.getElementById('btn-tpp').style.background = v === 'tpp' ? '#2196F3' : '#555';
    document.getElementById('btn-topdown').style.background = v === 'topdown' ? '#2196F3' : '#555';
}
function onMouseDown(e) {
    if (!state.mouseEnabled) return;
    if (e.button === 0) mouse.isDraggingL = true;
    if (e.button === 2) { mouse.isDraggingR = true; state.freelook = true; }
    mouse.lastX = e.clientX; mouse.lastY = e.clientY;
}
function onMouseUp(e) {
    if (e.button === 0) mouse.isDraggingL = false;
    if (e.button === 2) {
        mouse.isDraggingR = false; state.freelook = false;
        if (state.mode === 'interact') eventBusRef.publish('CAMERA_ROTATION_STOPPED', { yaw: state.yaw });
    }
}
function onMouseMove(e) {
    if (!state.mouseEnabled || !camera) return;
    const dx = e.clientX - mouse.lastX, dy = e.clientY - mouse.lastY;
    mouse.lastX = e.clientX; mouse.lastY = e.clientY;
    const sens = settingsRef?.mouse_sensitivity || 0.005;
    if (mouse.isDraggingL && state.mode === 'freecam') {
        const right = new THREE.Vector3(), up = new THREE.Vector3();
        camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
        right.z = 0; right.normalize(); up.z = 0; up.normalize();
        const scale = state.springarm_length * sens;
        state.target.x += right.x * dx * scale - up.x * dy * scale;
        state.target.y += right.y * dx * scale - up.y * dy * scale;
    }
    if (mouse.isDraggingR && state.view === 'tpp') {
        state.yaw -= dx * sens;
        state.pitch -= dy * sens;
        state.pitch = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, state.pitch));
    }
}
function onWheel(e) {
    if (!state.mouseEnabled || !camera) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -1 : 1;
    if (state.view === 'topdown') state.springarm_length = Math.max(5, state.springarm_length - delta * 2);
    else if (state.view === 'tpp') state.springarm_length = Math.max(0, Math.min(50, state.springarm_length - delta * 2));
}

function applySpringArm(anchor, dist) {
    const fx = Math.sin(state.yaw) * Math.cos(state.pitch);
    const fy = Math.cos(state.yaw) * Math.cos(state.pitch);
    const fz = -Math.sin(state.pitch);
    camera.position.set(anchor.x - fx * dist, anchor.y - fy * dist, anchor.z - fz * dist);
    const la = settingsRef?.look_ahead_distance || 1.0;
    camera.lookAt(camera.position.x + fx * la, camera.position.y + fy * la, camera.position.z + fz * la);
}

export function update(deltaTime) {
    if (!camera) return;
    const speed = (settingsRef?.move_speed || 10) * deltaTime;
    const rotSpeed = (settingsRef?.rot_speed || 1.5) * deltaTime;

    if (state.mode === 'freecam') {
        if (state.view === 'tpp') {
            if (keys['KeyQ']) state.yaw -= rotSpeed;
            if (keys['KeyE']) state.yaw += rotSpeed;
            const fX = Math.sin(state.yaw), fY = Math.cos(state.yaw);
            const rX = Math.cos(state.yaw), rY = -Math.sin(state.yaw);
            let dx = 0, dy = 0;
            if (keys['KeyW']) { dx += fX; dy += fY; }
            if (keys['KeyS']) { dx -= fX; dy -= fY; }
            if (keys['KeyA']) { dx -= rX; dy -= rY; }
            if (keys['KeyD']) { dx += rX; dy += rY; }
            state.target.x += dx * speed; state.target.y += dy * speed;
            if (keys['ControlLeft'] || keys['ControlRight']) state.target.z -= speed;
            if (keys['Space']) state.target.z += speed;
            applySpringArm(state.target, state.springarm_length);
        } else if (state.view === 'topdown') {
            if (keys['KeyW']) state.target.y += speed;
            if (keys['KeyS']) state.target.y -= speed;
            if (keys['KeyA']) state.target.x -= speed;
            if (keys['KeyD']) state.target.x += speed;
            if (keys['ControlLeft'] || keys['ControlRight']) state.springarm_length -= speed;
            if (keys['Space']) state.springarm_length += speed;
            camera.position.set(state.target.x, state.target.y, state.springarm_length);
            camera.lookAt(state.target.x, state.target.y - 1, 0);
            camera.rotation.z = 0;
        }
    }
    else if (state.mode === 'interact' && targetEntity) {
        state.target = { ...targetEntity.position };
        let targetYaw = state.yaw, hasRot = false;
        if (keys['KeyQ']) { targetYaw += rotSpeed; hasRot = true; if (state.view === 'tpp') state.yaw -= rotSpeed; }
        if (keys['KeyE']) { targetYaw -= rotSpeed; hasRot = true; if (state.view === 'tpp') state.yaw += rotSpeed; }

        if (state.view === 'tpp') {
            const fX = Math.sin(state.yaw), fY = Math.cos(state.yaw);
            const rX = Math.cos(state.yaw), rY = -Math.sin(state.yaw);
            let dx = 0, dy = 0;
            if (keys['KeyW']) { dx += fX; dy += fY; }
            if (keys['KeyS']) { dx -= fX; dy -= fY; }
            if (keys['KeyA']) { dx -= rX; dy -= rY; }
            if (keys['KeyD']) { dx += rX; dy += rY; }
            const isMoving = (dx !== 0 || dy !== 0);
            if (isMoving) {
                const len = Math.hypot(dx, dy);
                targetYaw = Math.atan2(dx / len, dy / len);
                eventBusRef.publish('MOVE_INPUT', { dx: dx / len, dy: dy / len, isMoving: true, yaw: targetYaw });
            } else if (hasRot) {
                eventBusRef.publish('ENTITY_ROTATE', { yaw: targetYaw });
                eventBusRef.publish('MOVE_INPUT', { dx: 0, dy: 0, isMoving: false });
            } else {
                eventBusRef.publish('MOVE_INPUT', { dx: 0, dy: 0, isMoving: false });
            }

            const eyeZ = targetEntity.metadata?.eyeOffsetZ || 1.6;
            const anchor = { x: state.target.x, y: state.target.y, z: state.target.z + eyeZ };
            applySpringArm(anchor, state.springarm_length);
            const isFPP = state.springarm_length < (settingsRef?.fpp_threshold || 1.0);
            eventBusRef.publish('CAMERA_VIEW_UPDATED', {
                isFPP, headYaw: state.yaw, headPitch: state.pitch
            });
        } else if (state.view === 'topdown') {
			let dx = 0, dy = 0;
			if (keys['KeyW']) dy += 1; if (keys['KeyS']) dy -= 1;
			if (keys['KeyA']) dx -= 1; if (keys['KeyD']) dx += 1;
			const isMoving = (dx !== 0 || dy !== 0);
			if (isMoving) {
				const len = Math.hypot(dx, dy);
				targetYaw = Math.atan2(dx / len, dy / len);
				eventBusRef.publish('MOVE_INPUT', { dx: dx / len, dy: dy / len, isMoving: true, yaw: targetYaw });
			} else {
				eventBusRef.publish('MOVE_INPUT', { dx: 0, dy: 0, isMoving: false });
			}
			camera.position.set(state.target.x, state.target.y, state.springarm_length);
			camera.lookAt(state.target.x, state.target.y - 1, 0);
			camera.rotation.z = 0;
			// === ИСПРАВЛЕНО: headPitch = 0 в topdown ===
			eventBusRef.publish('CAMERA_VIEW_UPDATED', { isFPP: false, headYaw: state.yaw, headPitch: 0 });
		}
    }
}

export function destroy() {
    eventUnsubscribers.forEach(u => u());
    if (uiContainer) uiContainer.remove();
}