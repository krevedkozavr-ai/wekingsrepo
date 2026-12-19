import * as THREE from 'three';

let unsubscribers = [];
let ws = null;
let eb = null;
let cur = null;
let pointMesh = null;
let scene = null;

function createPoint(s) {
    const p = { x: s.point_x, y: s.point_y, z: s.point_z, visible: true };
    ws.set('test.point', p);
    eb.publish('POINT_CREATED', p);
    console.log(`📍 Точка: (${p.x}, ${p.y}, ${p.z})`);
    
    // Создаём красную сферу
    if (!pointMesh && scene) {
        const geometry = new THREE.SphereGeometry(0.5, 16, 16);
        const material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        pointMesh = new THREE.Mesh(geometry, material);
        scene.add(pointMesh);
    }
    
    if (pointMesh) {
        pointMesh.position.set(p.x, p.y, p.z);
        pointMesh.visible = true;
    }
}

function removePoint() {
    ws.set('test.point', null);
    eb.publish('POINT_REMOVED', {});
    console.log('🗑️ Точка удалена');
    
    if (pointMesh) {
        pointMesh.visible = false;
    }
}

export function init(worldState, eventBus, settings) {
    ws = worldState;
    eb = eventBus;
    cur = settings;
    scene = worldState.get('renderer.scene');
    
    console.log('📍 m_test_point активен:', settings);
    if (settings.point_visible) createPoint(settings);
}

export function onSettingsChanged(s) {
    const old = cur;
    cur = s;
    if (s.point_visible && !old.point_visible) createPoint(s);
    else if (!s.point_visible && old.point_visible) removePoint();
    else if (s.point_visible) createPoint(s);
}

export function update(dt) {}

export function destroy() {
    if (cur && cur.point_visible) removePoint();
    if (pointMesh && scene) {
        scene.remove(pointMesh);
        pointMesh.geometry.dispose();
        pointMesh.material.dispose();
    }
    unsubscribers.forEach(u => u());
    unsubscribers = [];
}