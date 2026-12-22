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
let currentSettingsCopy = null; // ✅ Буфер для настроек текущего открытого модуля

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
        
        // ✅ ЗАДАЧА 1: Кнопка Reset для модуля (❌) — слева от шестерёнки
        const resetBtn = document.createElement('button');
        resetBtn.textContent = '❌';
        resetBtn.title = 'Сбросить настройки модуля';
        resetBtn.addEventListener('click', () => resetModuleSettings(module));
        
        const settingsBtn = document.createElement('button');
        settingsBtn.textContent = '⚙️';
        settingsBtn.title = 'Настройки модуля';
        settingsBtn.addEventListener('click', () => openModuleSettings(module));
        
        // ✅ ЗАДАЧА 1: Кнопка Apply для модуля (💾) — справа от шестерёнки
        const applyModuleBtn = document.createElement('button');
        applyModuleBtn.textContent = '💾';
        applyModuleBtn.title = 'Применить настройки этого модуля';
        applyModuleBtn.addEventListener('click', () => applyModuleSettings(module.id));
        
        header.appendChild(checkbox);
        header.appendChild(label);
        header.appendChild(resetBtn);
        header.appendChild(settingsBtn);
        header.appendChild(applyModuleBtn);
        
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
    // ✅ ЗАДАЧА 1: Работаем с копией, чтобы не мутировать оригинал до нажатия Apply
    currentSettingsCopy = structuredClone(module.settings || {});
    
    const gui = new GUI({ title: module.name, width: 300, autoPlace: false });
    gui.domElement.style.position = 'absolute';
    gui.domElement.style.top = '10px';
    gui.domElement.style.right = '320px';
    gui.domElement.style.zIndex = '100';
    document.body.appendChild(gui.domElement);
    currentGui = gui;
    
    const moduleData = moduleManager.activeModules.get(module.id);
    
    // Передаём callback для обновления pendingChanges при изменении полей
    const onSettingChange = () => updatePendingSettings(module.id, currentSettingsCopy);

    if (moduleData && moduleData.instance.buildGUI) {
        // ✅ Передаём onSettingChange в кастомный билдер
        moduleData.instance.buildGUI(gui, currentSettingsCopy, onSettingChange);
    } else {
        Object.keys(currentSettingsCopy).forEach(key => {
            const value = currentSettingsCopy[key];
            if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
                gui.add(currentSettingsCopy, key).name(key).onChange(onSettingChange);
            }
        });
    }

    // ✅ ЗАДАЧА 1: Кнопка Reset внутри GUI модуля
    const resetObj = {
        reset: () => {
            Object.assign(currentSettingsCopy, structuredClone(module.default_settings || {}));
            gui.controllers.forEach(c => c.updateDisplay());
            onSettingChange();
        }
    };
    gui.add(resetObj, 'reset').name('❌ Reset Module');
}

function updatePendingSettings(moduleId, newSettings) {
    const checkbox = document.getElementById(`checkbox-${moduleId}`);
    const isActive = checkbox ? checkbox.checked : false;
    
    pendingChanges.set(moduleId, {
        config: findModuleInTree(moduleTree, moduleId) || {},
        active: isActive,
        settings: structuredClone(newSettings)
    });
}

// ✅ ЗАДАЧА 1: Применить настройки конкретного модуля
async function applyModuleSettings(moduleId) {
    const change = pendingChanges.get(moduleId);
    if (!change) {
        console.log(`Нет изменений для модуля ${moduleId}`);
        return;
    }
    
    const moduleData = moduleManager.activeModules.get(moduleId);
    const originalConfig = findModuleInTree(moduleTree, moduleId);
    
    if (originalConfig && change.settings) {
        originalConfig.settings = structuredClone(change.settings);
    }
    
    if (change.active) {
        if (moduleData) {
            if (moduleData.instance.onSettingsChanged) {
                moduleData.instance.onSettingsChanged(change.settings);
            }
        } else {
            await moduleManager.activateModule(change.config);
        }
    } else {
        await moduleManager.deactivateModule(moduleId);
    }
    
    pendingChanges.delete(moduleId);
    console.log(`✅ Настройки модуля ${moduleId} применены`);
}

// ✅ ЗАДАЧА 1: Сбросить настройки конкретного модуля
function resetModuleSettings(module) {
    module.settings = structuredClone(module.default_settings || {});
    pendingChanges.delete(module.id);
    
    if (currentModuleForGUI && currentModuleForGUI.id === module.id && currentGui) {
        currentGui.destroy();
        currentGui = null;
        openModuleSettings(module); // Переоткрыть GUI с новыми (дефолтными) настройками
    }
    
    console.log(`✅ Настройки модуля ${module.id} сброшены`);
}

async function applyChanges() {
    console.log('🔄 Применение всех изменений...');
    
    for (const [moduleId, change] of pendingChanges.entries()) {
        const moduleData = moduleManager.activeModules.get(moduleId);
        const originalConfig = findModuleInTree(moduleTree, moduleId);
        
        if (originalConfig && change.settings) {
            originalConfig.settings = structuredClone(change.settings);
        }
        
        if (change.active) {
            if (moduleData) {
                if (moduleData.instance.onSettingsChanged) {
                    moduleData.instance.onSettingsChanged(change.settings);
                }
            } else {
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
    
    renderModuleList();
    console.log('✅ Все изменения применены');
}

// ✅ ЗАДАЧА 1: Глобальный сброс всех настроек
function resetAllSettings() {
    if (!confirm('Сбросить ВСЕ настройки модулей к значениям по умолчанию?')) return;
    
    function resetModuleDefaults(modules) {
        modules.forEach(m => {
            m.settings = structuredClone(m.default_settings || {});
            if (m.children) resetModuleDefaults(m.children);
        });
    }
    
    resetModuleDefaults(moduleTree);
    pendingChanges.clear();
    
    if (currentGui) {
        currentGui.destroy();
        currentGui = null;
    }
    
    renderModuleList();
    console.log('✅ Все настройки сброшены к значениям по умолчанию');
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

// ✅ UI: сворачивание панели модулей по клику на заголовок "Модули"
function setupModulePanelCollapse() {
    const list = document.getElementById('module-list');
    if (!list) return;

    const panel = list.parentElement;
    if (!panel) return;
    panel.classList.add('module-panel');

    // Ищем заголовок
    let header = null;
    for (const el of panel.children) {
        if (el.tagName !== 'DIV' && el.tagName !== 'BUTTON' && !el.id) {
            if (el.textContent.trim().startsWith('Модули')) { header = el; break; }
        }
    }
    if (!header) {
        header = document.createElement('div');
        header.className = 'panel-toggle';
        header.textContent = 'Модули';
        panel.insertBefore(header, panel.firstChild);
    }
    header.classList.add('panel-toggle');

    // Собираем всё кроме заголовка в panel-body
    const body = document.createElement('div');
    body.className = 'panel-body';
    Array.from(panel.children).forEach(child => {
        if (child !== header) body.appendChild(child);
    });
    panel.appendChild(body);

    // Стрелка
    const arrow = document.createElement('span');
    arrow.className = 'panel-arrow';
    arrow.textContent = '▼';
    header.appendChild(arrow);

    header.addEventListener('click', () => panel.classList.toggle('collapsed'));
}

async function main() {
    console.log('🚀 Запуск LootCrafter Proto v0.0.2...');
    
    await initModuleTree();
    setupModulePanelCollapse();
    document.getElementById('apply-btn').addEventListener('click', applyChanges);
    
    // ✅ ЗАДАЧА 1: Глобальная кнопка Reset All
    const resetAllBtn = document.getElementById('reset-all-btn');
    if (resetAllBtn) {
        resetAllBtn.addEventListener('click', resetAllSettings);
    }
    
    gameLoop();
    console.log('✅ Ядро запущено');
}

main();