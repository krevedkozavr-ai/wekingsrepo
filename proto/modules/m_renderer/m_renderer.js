import * as THREE from 'three';

let scene, camera, renderer;
let eventUnsubscribers = [];

export function init(worldState, eventBus, settings) {
    console.log('Renderer initialized');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(settings.background_color || 0x1a1a1a);
    scene.up.set(0, 0, 1);

    camera = new THREE.PerspectiveCamera(
        settings.fov || 60,
        window.innerWidth / window.innerHeight,
        settings.near || 0.1,
        settings.far || 1000
    );
    camera.up.set(0, 0, 1);
    camera.position.set(20, 20, 20);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    const gridHelper = new THREE.GridHelper(100, 100, 0x444444, 0x222222);
    gridHelper.rotation.x = Math.PI / 2;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(5);
    scene.add(axesHelper);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(50, 50, 100);
    scene.add(dirLight);

    // ВАЖНО: Сохраняем в worldState ДО возврата из init
    worldState.set('renderer.scene', scene);
    worldState.set('renderer.camera', camera);
    
    console.log('Scene and camera saved to worldState');

    window.addEventListener('resize', onWindowResize);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

export function update(deltaTime) {
    if (renderer && scene && camera) {
        renderer.render(scene, camera);
    }
}

export function destroy() {
    console.log('Renderer destroyed');
    eventUnsubscribers.forEach(u => u());
    if (renderer) renderer.domElement.remove();
    window.removeEventListener('resize', onWindowResize);
}