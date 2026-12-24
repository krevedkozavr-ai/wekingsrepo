import * as THREE from 'three';
import { NODE_SIZE_X, NODE_SIZE_Y, NODE_SIZE_Z } from '../../m_chunkgen/m_chunkgen.js';

let mesh = null;
let eventUnsubscribers = [];

export function init(worldState, eventBus, settings) {
    console.log('Voxel renderer initialized');
    const scene = worldState.get('renderer.scene');
    const getQuadNodes = worldState.get('world.getQuadNodes');

    if (!scene || !getQuadNodes) {
        console.warn('Scene or getQuadNodes not ready. Waiting for renderer...');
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
    const getQuadNodes = worldState.get('world.getQuadNodes');
    const worldRadius = worldState.get('world.radius');

    if (!scene || !getQuadNodes || worldRadius === undefined) {
        console.error('Scene, getQuadNodes, or world.radius not ready!');
        return;
    }

    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];
    let vertexCount = 0;

    // Используем радиус мира вместо захардкоженного range
    const range = worldRadius;
    const maxZ = 10;

    console.log(`Scanning range: [-${range}, ${range}] (world.radius = ${range})`);

    for (let x = -range; x < range; x++) {
        for (let y = -range; y < range; y++) {
            // Проверяем, что центр полигона внутри круга
            const centerX = x + 0.5;
            const centerY = y + 0.5;
            if (centerX*centerX + centerY*centerY > range*range) {
                continue; // Пропускаем полигоны вне круга
            }

            let topZ00 = -1, topZ10 = -1, topZ01 = -1, topZ11 = -1;

            for (let z = 0; z < maxZ; z++) {
                const quad = getQuadNodes(x, y, z);
                if (quad.n00 !== 0) topZ00 = z;
                if (quad.n10 !== 0) topZ10 = z;
                if (quad.n01 !== 0) topZ01 = z;
                if (quad.n11 !== 0) topZ11 = z;
            }

            if (topZ00 >= 0 && topZ10 >= 0 && topZ01 >= 0 && topZ11 >= 0) {
                const z = Math.min(topZ00, topZ10, topZ01, topZ11);

                const worldX0 = x * NODE_SIZE_X;
                const worldX1 = (x + 1) * NODE_SIZE_X;
                const worldY0 = y * NODE_SIZE_Y;
                const worldY1 = (y + 1) * NODE_SIZE_Y;
                const worldZ = z * NODE_SIZE_Z;

                vertices.push(worldX0, worldY0, worldZ);
                vertices.push(worldX1, worldY0, worldZ);
                vertices.push(worldX1, worldY1, worldZ);
                vertices.push(worldX0, worldY1, worldZ);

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
    console.log(`Physical size: ${range*2}m x ${range*2}m x ${maxZ * NODE_SIZE_Z}m`);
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