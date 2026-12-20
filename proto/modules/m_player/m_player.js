import * as THREE from 'three';

let eventUnsubscribers = [];
let entities = new Map();

export function init(worldState, eventBus, settings) {
    console.log('Player manager initialized');
    const scene = worldState.get('renderer.scene');
    const getTopBlock = worldState.get('world.getTopBlock');
    
    if (!scene || !getTopBlock) {
        console.error('Scene or getTopBlock not found!');
        return;
    }

    const spawnX = settings.spawn_x || 0;
    const spawnY = settings.spawn_y || 0;
    const spawnZ = getTopBlock(spawnX, spawnY);
    const spawnPos = {
        x: spawnX,
        y: spawnY,
        z: spawnZ >= 0 ? spawnZ + 1 : 0
    };

    console.log('Spawning player at:', spawnPos);

    // Создаем Pivot (группу) для вращения вокруг Z
    const pivot = new THREE.Group();
    pivot.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
    scene.add(pivot);

    // Создаем капсулу внутри Pivot
    const geometry = new THREE.CapsuleGeometry(0.5, 1, 4, 8);
    const material = new THREE.MeshLambertMaterial({ 
        color: new THREE.Color(settings.entity_color || '#4444ff') 
    });
    const mesh = new THREE.Mesh(geometry, material);
    
    // Поворачиваем капсулу, чтобы она стояла вертикально (Z-up)
    mesh.rotation.x = Math.PI / 2;
    
    // Добавляем маркер "лица" (маленький кубик спереди), чтобы видеть куда смотрит персонаж
    const faceGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const faceMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.set(0.6, 0, 0);
    mesh.add(faceMesh);

    pivot.add(mesh);

    // Создаём entity
    const entity = {
        id: 'player1',
        type: 'player',
        position: { ...spawnPos },
        rotation: { yaw: 0 },
        mesh: mesh,
        pivot: pivot
    };

    entities.set(entity.id, entity);
    
    // Сохраняем в WorldState и как Map (для итерации), и как свойство (для прямого доступа)
    const worldEntities = worldState.get('entities');
    if (worldEntities instanceof Map) {
        worldEntities.set(entity.id, entity);
        console.log('Entity saved to worldState Map');
    } else {
        console.warn('worldState.entities is not a Map!');
    }
    worldState.set('entities.' + entity.id, entity);

    console.log('Publishing ENTITY_CREATED for:', entity.id);
    eventBus.publish('ENTITY_CREATED', { entity });
    console.log('✅ Player entity created:', entity.id);
}

export function getEntity(id) {
    return entities.get(id);
}

export function update(deltaTime) {}

export function destroy() {
    console.log('Player manager destroyed');
    entities.forEach((entity) => {
        if (entity.pivot) {
            entity.pivot.parent.remove(entity.pivot);
        }
    });
    entities.clear();
    eventUnsubscribers.forEach(u => u());
}