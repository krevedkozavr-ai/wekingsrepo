import * as THREE from 'three';

let camera = null;
let eventBusRef = null;
let eventUnsubscribers = [];
let keys = {};
let mouse = { isDraggingL: false, isDraggingR: false, lastX: 0, lastY: 0 };
let uiContainer = null;
let targetEntity = null;

let state = {
    mode: 'freecam',
    view: 'tpp',
    mouseEnabled: true,
    yaw: 0,
    pitch: 0,
    characterYaw: 0,
    springarm_length: 15,
    target: { x: 0, y: 0, z: 5 },
    freelook: false,
    isMoving: false
};

export function init(worldState, eventBus, settings) {
    camera = worldState.get('renderer.camera');
    if (!camera) { console.error('Camera not found!'); return; }
    
    eventBusRef = eventBus;

    // ЗАЩИТА: Проверяем, не создана ли сущность УЖЕ (из-за порядка загрузки модулей)
    const entities = worldState.get('entities');
    if (entities instanceof Map && entities.size > 0) {
        for (const ent of entities.values()) {
            if (ent && ent.type === 'player') {
                targetEntity = ent;
                state.target = { ...targetEntity.position };
                state.characterYaw = targetEntity.rotation.yaw || 0;
                state.yaw = state.characterYaw;
                console.log('✅ Camera found existing player entity:', targetEntity.id);
                break;
            }
        }
    }

    if (!targetEntity) {
        console.warn('⚠️ Player entity not found yet, waiting for ENTITY_CREATED event');
    }

    // Динамическая подписка на будущие создания
    eventUnsubscribers.push(eventBus.subscribe('ENTITY_CREATED', (data) => {
        if (data.entity && data.entity.type === 'player') {
            targetEntity = data.entity;
            state.target = { ...targetEntity.position };
            state.characterYaw = targetEntity.rotation.yaw || 0;
            state.yaw = state.characterYaw;
            console.log('✅ Camera now following entity:', targetEntity.id);
        }
    }));

    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MODE_CHANGE', (d) => {
        state.mode = d.mode;
        if (state.mode === 'interact' && targetEntity) {
            state.characterYaw = targetEntity.rotation.yaw || 0;
            state.yaw = state.characterYaw;
            state.target = { ...targetEntity.position };
        }
    }));
    
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_VIEW_CHANGE', (d) => {
        state.view = d.view;
        if (state.view === 'topdown') {
            state.pitch = -Math.PI / 2 + 0.1;
        } else if (state.view === 'tpp') {
            state.pitch = 0;
            if (state.mode === 'interact' && targetEntity) {
                state.yaw = state.characterYaw;
            }
        }
    }));
    
    eventUnsubscribers.push(eventBus.subscribe('CAMERA_MOUSE_TOGGLE', (d) => { 
        state.mouseEnabled = d.enabled; 
    }));

    window.addEventListener('keydown', e => keys[e.code] = true);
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
    uiContainer.style.cssText = `position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 1000; display: flex; gap: 10px; background: rgba(0,0,0,0.7); padding: 10px; border-radius: 8px; color: white; font-family: sans-serif;`;
    uiContainer.innerHTML = `
        <button id="btn-freecam" style="padding: 5px 15px; background: #4CAF50; border: none; color: white; cursor: pointer;">FreeCam</button>
        <button id="btn-interact" style="padding: 5px 15px; background: #555; border: none; color: white; cursor: pointer;">Interact</button>
        <div style="border-left: 1px solid #777; margin: 0 10px;"></div>
        <button id="btn-tpp" style="padding: 5px 15px; background: #2196F3; border: none; color: white; cursor: pointer;">TPP</button>
        <button id="btn-topdown" style="padding: 5px 15px; background: #555; border: none; color: white; cursor: pointer;">TopDown</button>
        <label style="display: flex; align-items: center; gap: 5px; margin-left: 10px; cursor: pointer;"><input type="checkbox" id="chk-mouse" checked> Mouse</label>
    `;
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
    if (e.button === 2) { mouse.isDraggingR = false; state.freelook = false; }
}

function onMouseMove(e) {
    if (!state.mouseEnabled || !camera) return;
    const dx = e.clientX - mouse.lastX; 
    const dy = e.clientY - mouse.lastY;
    mouse.lastX = e.clientX; 
    mouse.lastY = e.clientY;
    const sensitivity = 0.005;

    if (mouse.isDraggingL && state.mode === 'freecam') {
        const right = new THREE.Vector3(); 
        const up = new THREE.Vector3(); 
        const forward = new THREE.Vector3();
        camera.matrixWorld.extractBasis(right, up, forward);
        right.z = 0; right.normalize(); 
        up.z = 0; up.normalize();
        const scale = state.springarm_length * sensitivity;
        state.target.x += right.x * dx * scale - up.x * dy * scale;
        state.target.y += right.y * dx * scale - up.y * dy * scale;
    }

    if (mouse.isDraggingR && state.view === 'tpp') {
        state.yaw -= dx * sensitivity;
        state.pitch -= dy * sensitivity;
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

export function update(deltaTime) {
    if (!camera) return;
    const speed = 10 * deltaTime;
    const rotSpeed = 1.5 * deltaTime;

    // --- FREECAM ---
    if (state.mode === 'freecam') {
        if (state.view === 'tpp') {
            if (keys['KeyQ']) state.yaw -= rotSpeed;
            if (keys['KeyE']) state.yaw += rotSpeed;
            
            const forwardX = Math.sin(state.yaw);
            const forwardY = Math.cos(state.yaw);
            const rightX = Math.cos(state.yaw);
            const rightY = -Math.sin(state.yaw);

            let dx = 0, dy = 0;
            if (keys['KeyW']) { dx += forwardX; dy += forwardY; }
            if (keys['KeyS']) { dx -= forwardX; dy -= forwardY; }
            if (keys['KeyA']) { dx -= rightX; dy -= rightY; }
            if (keys['KeyD']) { dx += rightX; dy += rightY; }

            state.target.x += dx * speed;
            state.target.y += dy * speed;
            
            if (keys['ControlLeft'] || keys['ControlRight']) state.target.z -= speed;
            if (keys['Space']) state.target.z += speed;

            const dist = state.springarm_length;
            camera.position.set(
                state.target.x - Math.sin(state.yaw) * Math.cos(state.pitch) * dist,
                state.target.y - Math.cos(state.yaw) * Math.cos(state.pitch) * dist,
                state.target.z + Math.sin(state.pitch) * dist
            );
            camera.lookAt(state.target.x, state.target.y, state.target.z);
        } 
        else if (state.view === 'topdown') {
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
    // --- INTERACT ---
    else if (state.mode === 'interact') {
        if (!targetEntity) {
            console.warn('⚠️ Camera in interact mode but targetEntity is null!');
            return;
        }

        state.target = { ...targetEntity.position };

        let inputDx = 0;
        let inputDy = 0;
        let targetYaw = state.characterYaw;
        let hasRotationInput = false;

		// Q/E — ручной поворот (работает в TPP и TopDown)
		// В TPP: капсула вращается как обычно, камера — в противоположную сторону (следует за затылком)
		// В TopDown: вращается только капсула (камера всегда сверху)
		if (keys['KeyQ']) {
			state.characterYaw += rotSpeed;  // капсула против часовой
			targetYaw = state.characterYaw;
			hasRotationInput = true;
			if (state.view === 'tpp') {
				state.yaw -= rotSpeed;  // камера: инвертировано (по часовой)
			}
		}
		if (keys['KeyE']) {
			state.characterYaw -= rotSpeed;  // капсула по часовой
			targetYaw = state.characterYaw;
			hasRotationInput = true;
			if (state.view === 'tpp') {
				state.yaw += rotSpeed;  // камера: инвертировано (против часовой)
			}
		}

        if (state.view === 'tpp') {
            const forwardX = Math.sin(state.yaw);
            const forwardY = Math.cos(state.yaw);
            const rightX = Math.cos(state.yaw);
            const rightY = -Math.sin(state.yaw);

            let dx = 0, dy = 0;
            if (keys['KeyW']) { dx += forwardX; dy += forwardY; }
            if (keys['KeyS']) { dx -= forwardX; dy -= forwardY; }
            if (keys['KeyA']) { dx -= rightX; dy -= rightY; }
            if (keys['KeyD']) { dx += rightX; dy += rightY; }

            state.isMoving = (dx !== 0 || dy !== 0);

            if (state.isMoving) {
                const len = Math.sqrt(dx * dx + dy * dy);
                inputDx = dx / len;
                inputDy = dy / len;
                targetYaw = Math.atan2(inputDx, inputDy);
                state.characterYaw = targetYaw;
                
                eventBusRef.publish('MOVE_INPUT', { dx: inputDx, dy: inputDy, isMoving: true });
                eventBusRef.publish('ENTITY_ROTATE', { yaw: targetYaw });
            } else if (hasRotationInput) {
                eventBusRef.publish('ENTITY_ROTATE', { yaw: targetYaw });
            } else {
                eventBusRef.publish('MOVE_INPUT', { dx: 0, dy: 0, isMoving: false });
            }

            const dist = state.springarm_length;
            camera.position.set(
                state.target.x - Math.sin(state.yaw) * Math.cos(state.pitch) * dist,
                state.target.y - Math.cos(state.yaw) * Math.cos(state.pitch) * dist,
                state.target.z + Math.sin(state.pitch) * dist
            );
            camera.lookAt(state.target.x, state.target.y, state.target.z);
        } 
        else if (state.view === 'topdown') {
            let dx = 0, dy = 0;
            if (keys['KeyW']) dy += 1; 
            if (keys['KeyS']) dy -= 1;
            if (keys['KeyA']) dx -= 1; 
            if (keys['KeyD']) dx += 1;
            
            state.isMoving = (dx !== 0 || dy !== 0);
            
            if (state.isMoving) {
                const len = Math.sqrt(dx * dx + dy * dy);
                inputDx = dx / len;
                inputDy = dy / len;
                targetYaw = Math.atan2(inputDx, inputDy);
                state.characterYaw = targetYaw;
                
                eventBusRef.publish('MOVE_INPUT', { dx: inputDx, dy: inputDy, isMoving: true });
                eventBusRef.publish('ENTITY_ROTATE', { yaw: targetYaw });
            } else if (hasRotationInput) {
                eventBusRef.publish('ENTITY_ROTATE', { yaw: targetYaw });
            } else {
                eventBusRef.publish('MOVE_INPUT', { dx: 0, dy: 0, isMoving: false });
            }

            camera.position.set(state.target.x, state.target.y, state.springarm_length);
            camera.lookAt(state.target.x, state.target.y - 1, 0);
            camera.rotation.z = 0;
        }
    }
}

export function destroy() {
    console.log('Camera destroyed');
    eventUnsubscribers.forEach(u => u());
    window.removeEventListener('keydown', e => keys[e.code] = false);
    window.removeEventListener('keyup', e => keys[e.code] = false);
    if (uiContainer) uiContainer.remove();
}