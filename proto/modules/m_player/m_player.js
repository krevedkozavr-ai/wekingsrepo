import * as THREE from 'three';

let scene = null;
let eventBusRef = null;
let playerEntity = null;

export function init(worldState, eventBus, settings) {
    console.log('Player module initialized (Mesh Creation)');
    scene = worldState.get('renderer.scene');
    eventBusRef = eventBus;

    const spawnPos = { 
        x: settings.spawn_x || 0, 
        y: settings.spawn_y || 0, 
        z: 0 
    };

    // Pivot (позиция + bodyYaw)
    const pivot = new THREE.Group();
    pivot.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
    scene.add(pivot);

    // Тело (Капсула)
    const bodyRadius = settings.body_radius || 0.5;
    const bodyLength = settings.body_length || 1.0;
    const bodyGeo = new THREE.CapsuleGeometry(bodyRadius, bodyLength, 4, 8);
    const bodyMat = new THREE.MeshLambertMaterial({ 
        color: new THREE.Color(settings.entity_color || '#4444ff') 
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.rotation.x = Math.PI / 2; // Z-up
    bodyMesh.position.z = (bodyLength / 2) + bodyRadius;
    pivot.add(bodyMesh);

    // === НОВАЯ ИЕРАРХИЯ ГОЛОВЫ ===
    
    // Уровень 1: headYawMesh — вращается только по горизонтали (Z)
    const headYawMesh = new THREE.Group();
    headYawMesh.position.z = settings.head_offset_z || 1.8;
    pivot.add(headYawMesh);

    // Уровень 2: headPitchMesh — вращается только по вертикали (X)
    const headPitchMesh = new THREE.Group();
    headYawMesh.add(headPitchMesh);

    // Визуальная сфера головы (дети headPitchMesh, чтобы наклонялась вместе с ним)
    const headRadius = settings.head_radius || 0.46;
    const headGeo = new THREE.SphereGeometry(headRadius, 16, 16);
    const headVisual = new THREE.Mesh(headGeo, bodyMat);
    headPitchMesh.add(headVisual);

    // Глаза (дети headPitchMesh — наклоняются вместе с головой)
    const eyeRadius = settings.eye_marker_radius || 0.08;
    const eyeGeo = new THREE.SphereGeometry(eyeRadius, 8, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(
        -(settings.eye_marker_offset_x || 0.18),
        settings.eye_forward_offset_y || 0.42,
        settings.eye_up_offset_z || 0.15
    );
    headPitchMesh.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(
        settings.eye_marker_offset_x || 0.18,
        settings.eye_forward_offset_y || 0.42,
        settings.eye_up_offset_z || 0.15
    );
    headPitchMesh.add(rightEye);

    // Сущность
    playerEntity = {
        id: 'player1',
        type: 'player',
        position: { ...spawnPos },
        rotation: { yaw: 0, headYaw: 0, headPitch: 0 },
        mesh: bodyMesh,
        headYawMesh: headYawMesh,   // для горизонтального поворота
        headPitchMesh: headPitchMesh, // для вертикального наклона
        pivot: pivot,
        metadata: { 
            eyeOffsetZ: settings.eye_offset_z || 1.6 
        }
    };

    worldState.get('entities').set(playerEntity.id, playerEntity);
    eventBusRef.publish('ENTITY_CREATED', { entity: playerEntity });
}

export function update() {}

export function destroy() {
    if (playerEntity && playerEntity.pivot) {
        scene.remove(playerEntity.pivot);
    }
}