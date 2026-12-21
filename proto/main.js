import { EventBus } from './core/EventBus.js';
import { WorldState } from './core/WorldState.js';
import { ModuleManager } from './core/ModuleManager.js';
import GUI from 'lil-gui';

const eventBus = new EventBus();
const worldState = new WorldState();
const moduleManager = new ModuleManager(eventBus, worldState);

let moduleTree = [];
let pendingChanges = new Map();
let currentGui = null;
let currentModuleForGUI = null;

// Экспортируем для доступа из модулей
window.openModuleSettings = openModuleSettings;

async function initModuleTree() {
    const rootConfig = await moduleManager.loadModuleTree('/modules');
    if (rootConfig) {
        moduleTree = rootConfig.children || [rootConfig];
        renderModuleList();
        await autoActivateModules(moduleTree);
    } else {
        console.error('Не удалось загрузить дерево модулей');
    }
}

async function autoActivateModules(modules) {
    for (const module of modules) {
        if (module.active_by_default) {
            await moduleManager.activateModule(module);
        }
        if (module.children && module.children.length > 0) {
            await autoActivateModules(module.children);
        }
    }
}

function renderModuleList() {
    const container = document.getElementById('module-list');
    container.innerHTML = '';
    
    function renderModule(module, parentElement) {
        const moduleDiv = document.createElement('div');
        moduleDiv.className = 'module-item';
        
        const header = document.createElement('div');
        header.className = 'module-header';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = `checkbox-${module.id}`;
        checkbox.checked = module.active_by_default || false;
        checkbox.addEventListener('change', () => {
            pendingChanges.set(module.id, {
                config: module,
                active: checkbox.checked
            });
        });
        
        const label = document.createElement('label');
        label.htmlFor = `checkbox-${module.id}`;
        label.textContent = module.name;
        
        const settingsBtn = document.createElement('button');
        settingsBtn.textContent = '⚙️';
        settingsBtn.title = 'Настройки модуля';
        settingsBtn.addEventListener('click', () => openModuleSettings(module));
        
        header.appendChild(checkbox);
        header.appendChild(label);
        header.appendChild(settingsBtn);
        
        moduleDiv.appendChild(header);
        
        if (module.children && module.children.length > 0) {
            const childrenDiv = document.createElement('div');
            childrenDiv.className = 'module-children';
            module.children.forEach(child => renderModule(child, childrenDiv));
            moduleDiv.appendChild(childrenDiv);
        }
        
        parentElement.appendChild(moduleDiv);
    }
    
    moduleTree.forEach(module => renderModule(module, container));
}

function openModuleSettings(module) {
    if (currentGui) {
        currentGui.destroy();
        currentGui = null;
    }
    
    currentModuleForGUI = module;
    
    const gui = new GUI({ title: module.name, width: 300, autoPlace: false });
    gui.domElement.style.position = 'absolute';
    gui.domElement.style.top = '10px';
    gui.domElement.style.right = '320px';
    gui.domElement.style.zIndex = '100';
    document.body.appendChild(gui.domElement);
    currentGui = gui;
    
    const settings = module.settings || {};
    
    // Проверка: есть ли у модуля кастомный buildGUI
    const moduleData = moduleManager.activeModules.get(module.id);
    if (moduleData && moduleData.instance.buildGUI) {
        // Вызываем кастомный билдер GUI
        moduleData.instance.buildGUI(gui, settings);
    } else {
        // Стандартное построение GUI для других модулей
        Object.keys(settings).forEach(key => {
            const value = settings[key];
            if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
                gui.add(settings, key).name(key).onChange(() => {
                    updatePendingSettings(module.id, settings);
                });
            }
        });
    }
}

function updatePendingSettings(moduleId, newSettings) {
    const checkbox = document.getElementById(`checkbox-${moduleId}`);
    const isActive = checkbox ? checkbox.checked : false;
    
    pendingChanges.set(moduleId, {
        config: moduleTree.find(m => m.id === moduleId) || {},
        active: isActive,
        settings: { ...newSettings }
    });
}

async function applyChanges() {
    console.log('🔄 Применение изменений...');
    
    for (const [moduleId, change] of pendingChanges.entries()) {
        const moduleData = moduleManager.activeModules.get(moduleId);
        const originalConfig = findModuleInTree(moduleTree, moduleId);
        
        if (originalConfig && change.settings) {
            originalConfig.settings = { ...change.settings };
        }
        
        if (change.active) {
            if (moduleData && change.settings) {
                if (moduleData.instance.onSettingsChanged) {
                    moduleData.instance.onSettingsChanged(change.settings);
                }
            } else if (!moduleData) {
                await moduleManager.activateModule(change.config);
            }
        } else {
            await moduleManager.deactivateModule(moduleId);
        }
    }
    
    pendingChanges.clear();
    
    if (currentGui) {
        currentGui.destroy();
        currentGui = null;
    }
    
    console.log('✅ Изменения применены');
}

function findModuleInTree(modules, moduleId) {
    for (const module of modules) {
        if (module.id === moduleId) return module;
        if (module.children && module.children.length > 0) {
            const found = findModuleInTree(module.children, moduleId);
            if (found) return found;
        }
    }
    return null;
}

let lastTime = performance.now();
function gameLoop() {
    const currentTime = performance.now();
    const deltaTime = (currentTime - lastTime) / 1000;
    lastTime = currentTime;
    
    moduleManager.update(deltaTime);
    
    requestAnimationFrame(gameLoop);
}

async function main() {
    console.log('🚀 Запуск LootCrafter Proto v0.0.2...');
    
    await initModuleTree();
    
    document.getElementById('apply-btn').addEventListener('click', applyChanges);
    
    gameLoop();
    
    console.log('✅ Ядро запущено');
}

main();