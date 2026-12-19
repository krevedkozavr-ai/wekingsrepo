import * as THREE from 'three';

let mesh = null;
let eventUnsubscribers = [];

export function init(worldState, eventBus, settings) {
    console.log('Voxel renderer initialized');
    const scene = worldState.get('renderer.scene');
    const getBlock = worldState.get('world.getBlock');

    if (!scene || !getBlock) {
        console.warn('Scene or getBlock not ready. Waiting for renderer...');
        // Подписываемся на событие готовности мира
        const unsub = eventBus.subscribe('WORLD_READY', () => {
            initVoxelRenderer(worldState, eventBus, settings);
            unsub();
        });
        eventUnsubscribers.push(unsub);
        return;
    }

    initVoxelRenderer(worldState, eventBus, settings);
}

function initVoxelRenderer(worldState, eventBus, settings) {
    const scene = worldState.get('renderer.scene');
    const getBlock = worldState.get('world.getBlock');

    if (!scene || !getBlock) {
        console.error('Still no scene or getBlock!');
        return;
    }

    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];
    let vertexCount = 0;

    const range = 2;
    const chunkSize = 10;
    const maxZ = 10;

    const minX = -range * chunkSize;
    const maxX = range * chunkSize;
    const minY = -range * chunkSize;
    const maxY = range * chunkSize;

    for (let x = minX; x < maxX; x++) {
        for (let y = minY; y < maxY; y++) {
            let topZ00 = -1, topZ10 = -1, topZ01 = -1, topZ11 = -1;

            for (let z = 0; z < maxZ; z++) {
                if (getBlock(x, y, z) !== 0) topZ00 = z;
                if (getBlock(x + 1, y, z) !== 0) topZ10 = z;
                if (getBlock(x, y + 1, z) !== 0) topZ01 = z;
                if (getBlock(x + 1, y + 1, z) !== 0) topZ11 = z;
            }

            if (topZ00 >= 0 && topZ10 >= 0 && topZ01 >= 0 && topZ11 >= 0) {
                const z = Math.min(topZ00, topZ10, topZ01, topZ11);

                vertices.push(x, y, z);
                vertices.push(x + 1, y, z);
                vertices.push(x + 1, y + 1, z);
                vertices.push(x, y + 1, z);

                indices.push(vertexCount, vertexCount + 1, vertexCount + 2);
                indices.push(vertexCount, vertexCount + 2, vertexCount + 3);

                vertexCount += 4;
            }
        }
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshLambertMaterial({
        color: 0x555555,
        side: THREE.DoubleSide
    });

    mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    console.log('Rendered', vertexCount / 4, 'quads (top surface)');
}

export function update(deltaTime) {}

export function destroy() {
    console.log('Voxel renderer destroyed');
    if (mesh) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.parent.remove(mesh);
    }
    eventUnsubscribers.forEach(u => u());
}