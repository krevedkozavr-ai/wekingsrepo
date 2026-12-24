import * as THREE from 'three';
import { NODE_SIZE_X, NODE_SIZE_Y, NODE_SIZE_Z } from '../../m_chunkgen/m_chunkgen.js';

let mesh = null;
let eventUnsubscribers = [];
let worldStateRef = null;

function getTopZ(x, y, maxZ, getNode) {
    for (let z = maxZ - 1; z >= 0; z--) {
        if (getNode(x, y, z) !== 0) {
            return z;
        }
    }
    return -1;
}

function getBlockId(x, y, z, getNode) {
    return getNode(x, y, z) || 0;
}

function buildTerrain(worldState, settings) {
    const getNode = worldState.get('world.getNode');
    const chunks = worldState.get('world.chunks');
    const radius = worldState.get('world.radius');
    const depthChunks = worldState.get('world.depthChunks') || 1;
    const maxZ = settings.max_z || (depthChunks * 10);
    
    const blockinfoPalette = worldState.get('blockinfo.palette');
    const palette = blockinfoPalette || settings.palette || {};

    if (!getNode || !chunks || radius === undefined) {
        console.error('WorldState not ready for terrain build');
        return null;
    }

    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];
    const colors = [];
    let vertexCount = 0;

    const colorCache = new Map();
    function getColor(blockId) {
        if (colorCache.has(blockId)) return colorCache.get(blockId);
        
        let hex;
        if (blockinfoPalette && blockinfoPalette.has(blockId)) {
            hex = blockinfoPalette.get(blockId).color;
        } else {
            hex = palette[blockId] || '#ffffff';
        }
        
        // Fallback на случай undefined/null
        if (!hex || typeof hex !== 'string') {
            console.warn(`No color for block ${blockId}, using default #888888`);
            hex = '#888888';
        }
        
        const color = new THREE.Color(hex);
        colorCache.set(blockId, color);
        return color;
    }

    chunks.forEach((chunk) => {
        const cx = chunk.cx;
        const cy = chunk.cy;
        const cz = chunk.cz || 0;

        const centerX = cx + 0.5;
        const centerY = cy + 0.5;
        if (centerX * centerX + centerY * centerY > radius * radius) {
            return;
        }

        const corners = [
            { x: cx,     y: cy },
            { x: cx + 1, y: cy },
            { x: cx + 1, y: cy + 1 },
            { x: cx,     y: cy + 1 }
        ];

        const cornerData = corners.map(c => {
            const z = getTopZ(c.x, c.y, maxZ, getNode);
            const blockId = z >= 0 ? getBlockId(c.x, c.y, z, getNode) : 0;
            return { ...c, z, blockId };
        });

        if (cornerData.every(c => c.z < 0)) return;

        const midpoints = [
            { x: cx + 0.5, y: cy,     z: (cornerData[0].z + cornerData[1].z) / 2 },
            { x: cx + 1,   y: cy + 0.5, z: (cornerData[1].z + cornerData[2].z) / 2 },
            { x: cx + 0.5, y: cy + 1,  z: (cornerData[2].z + cornerData[3].z) / 2 },
            { x: cx,       y: cy + 0.5, z: (cornerData[3].z + cornerData[0].z) / 2 }
        ];

        const centerZ = (cornerData[0].z + cornerData[1].z + cornerData[2].z + cornerData[3].z) / 4;
        const center = { x: cx + 0.5, y: cy + 0.5, z: centerZ };

        const triangles = [
            [center, cornerData[0], midpoints[0]],
            [center, midpoints[0], cornerData[1]],
            [center, cornerData[1], midpoints[1]],
            [center, midpoints[1], cornerData[2]],
            [center, cornerData[2], midpoints[2]],
            [center, midpoints[2], cornerData[3]],
            [center, cornerData[3], midpoints[3]],
            [center, midpoints[3], cornerData[0]]
        ];

        const cornerTriangles = [
            [triangles[7], triangles[0]],
            [triangles[1], triangles[2]],
            [triangles[3], triangles[4]],
            [triangles[5], triangles[6]]
        ];

        cornerTriangles.forEach((pair, cornerIndex) => {
            const corner = cornerData[cornerIndex];
            const color = getColor(corner.blockId);
            
            pair.forEach(tri => {
                tri.forEach(vertex => {
                    vertices.push(
                        vertex.x * NODE_SIZE_X,
                        vertex.y * NODE_SIZE_Y,
                        vertex.z * NODE_SIZE_Z
                    );
                    colors.push(color.r, color.g, color.b);
                });
                indices.push(vertexCount, vertexCount + 1, vertexCount + 2);
                vertexCount += 3;
            });
        });
    });

    if (vertices.length === 0) {
        console.log('No terrain to render');
        return null;
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide
    });

    return new THREE.Mesh(geometry, material);
}

function rebuildMesh(worldState, settings) {
    const scene = worldState.get('renderer.scene');
    if (!scene) {
        console.error('Scene not ready');
        return;
    }
    if (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh = null;
    }
    const newMesh = buildTerrain(worldState, settings);
    if (newMesh) {
        scene.add(newMesh);
        mesh = newMesh;
        console.log('Terrain rebuilt:', mesh.geometry.index.count / 3, 'triangles');
    }
}

export function init(worldState, eventBus, settings) {
    console.log('🏔️ Chunk renderer initialized');
    worldStateRef = worldState;

    const unsubWorldReady = eventBus.subscribe('WORLD_READY', () => {
        rebuildMesh(worldState, settings);
    });
    eventUnsubscribers.push(unsubWorldReady);

    const unsubTerrainModified = eventBus.subscribe('TERRAIN_MODIFIED', () => {
        console.log('Terrain modified, rebuilding...');
        rebuildMesh(worldState, settings);
    });
    eventUnsubscribers.push(unsubTerrainModified);

    const unsubPaletteChanged = eventBus.subscribe('PALETTE_CHANGED', () => {
        console.log('Palette changed, rebuilding...');
        rebuildMesh(worldState, settings);
    });
    eventUnsubscribers.push(unsubPaletteChanged);

    if (worldState.get('world.chunks')) {
        rebuildMesh(worldState, settings);
    }
}

export function update(deltaTime) {}

export function destroy() {
    console.log('🏔️ Chunk renderer destroyed');
    if (mesh) {
        const scene = worldStateRef?.get('renderer.scene');
        if (scene) scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh = null;
    }
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
}

export function onSettingsChanged(newSettings) {
    console.log('Chunk renderer settings changed, rebuilding...');
    if (worldStateRef) rebuildMesh(worldStateRef, newSettings);
}