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
let currentSettingsCopy = null;

const STORAGE_KEY = 'lootcrafter_settings_v1';

window.openModuleSettings = openModuleSettings;
Object.defineProperty(window, 'currentModuleForGUI', {
    get: () => currentModuleForGUI,
    configurable: true
});

async function initModuleTree() {
    const rootConfig = await moduleManager.loadModuleTree('/modules');
    if (rootConfig) {
        moduleTree = rootConfig.children || [rootConfig];
        syncActiveFlags(moduleTree);
        loadFromLocalStorage(); // ✅ З3: применяем сохранённое поверх дефолтов ДО активации
        renderModuleList();
        await autoActivateModules(moduleTree, true);
    } else {
        console.error('Не удалось загрузить дерево модулей');
    }
}

function syncActiveFlags(modules) {
    modules.forEach(m => {
        if (m.active === undefined) m.active = !!m.active_by_default;
        if (m.children) syncActiveFlags(m.children);
    });
}

async function autoActivateModules(modules, parentActive = true) {
    for (const module of modules) {
        const shouldActivate = parentActive && module.active;
        if (shouldActivate) await moduleManager.activateModule(module);
        if (module.children && module.children.length > 0) {
            await autoActivateModules(module.children, shouldActivate);
        }
    }
}

function renderModuleList() {
    const container = document.getElementById('module-list');
    container.innerHTML = '';

    function renderModule(module, parentElement, parentActive = true) {
        const moduleDiv = document.createElement('div');
        moduleDiv.className = 'module-item';

        const header = document.createElement('div');
        header.className = 'module-header';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = `checkbox-${module.id}`;
        checkbox.checked = !!module.active;
        checkbox.disabled = !parentActive;
        checkbox.addEventListener('change', () => {
            module.active = checkbox.checked;
            pendingChanges.set(module.id, {
                config: module,
                active: checkbox.checked
            });
        });

        const label = document.createElement('label');
        label.htmlFor = `checkbox-${module.id}`;
        label.textContent = module.name;

        const resetBtn = document.createElement('button');
        resetBtn.textContent = '❌';
        resetBtn.title = 'Сбросить настройки модуля';
        resetBtn.addEventListener('click', () => resetModuleSettings(module));

        const settingsBtn = document.createElement('button');
        settingsBtn.textContent = '⚙️';
        settingsBtn.title = 'Настройки модуля';
        settingsBtn.addEventListener('click', () => openModuleSettings(module));

        const applyBtn = document.createElement('button');
        applyBtn.textContent = '💾';
        applyBtn.title = 'Применить настройки модуля';
        applyBtn.addEventListener('click', () => applyModuleSettings(module.id));

        header.appendChild(checkbox);
        header.appendChild(label);
        header.appendChild(resetBtn);
        header.appendChild(settingsBtn);
        header.appendChild(applyBtn);

        moduleDiv.appendChild(header);

        if (module.children && module.children.length > 0) {
            const childrenDiv = document.createElement('div');
            childrenDiv.className = 'module-children';
            module.children.forEach(child => renderModule(child, childrenDiv, !!module.active));
            moduleDiv.appendChild(childrenDiv);
        }

        parentElement.appendChild(moduleDiv);
    }

    moduleTree.forEach(module => renderModule(module, container, true));
}

function openModuleSettings(module, options = {}) {
    if (currentGui) {
        currentGui.destroy();
        currentGui = null;
    }

    currentModuleForGUI = module;

    if (options.reuseBuffer) {
        currentSettingsCopy = worldState.get('m_moon.settings');
    } else {
        currentSettingsCopy = structuredClone(module.settings || {});
    }

    const gui = new GUI({ title: module.name, width: 300, autoPlace: false });
    gui.domElement.style.position = 'absolute';
    gui.domElement.style.top = '10px';
    gui.domElement.style.right = '500px';
    gui.domElement.style.zIndex = '300';
    document.body.appendChild(gui.domElement);
    currentGui = gui;

    const moduleData = moduleManager.activeModules.get(module.id);
    const onSettingChange = () => updatePendingSettings(module.id, currentSettingsCopy);

    if (moduleData && moduleData.instance.buildGUI) {
        moduleData.instance.buildGUI(gui, currentSettingsCopy, onSettingChange);
    } else {
        Object.keys(currentSettingsCopy).forEach(key => {
            const value = currentSettingsCopy[key];
            if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
                gui.add(currentSettingsCopy, key).name(key).onChange(onSettingChange);
            }
        });
    }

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

async function applyModuleSettings(moduleId) {
    const change = pendingChanges.get(moduleId);
    if (!change) {
        console.log(`Нет изменений для модуля ${moduleId}`);
        return;
    }

    const originalConfig = findModuleInTree(moduleTree, moduleId);
    if (originalConfig && change.settings) {
        Object.assign(originalConfig.settings, change.settings);
    }

    const moduleData = moduleManager.activeModules.get(moduleId);
    if (change.active) {
        if (moduleData) {
            if (moduleData.instance.onSettingsChanged) {
                moduleData.instance.onSettingsChanged(change.settings);
            } else if (originalConfig && originalConfig.recreate_on_apply) {
                await moduleManager.deactivateModule(moduleId);
                await moduleManager.activateModule(originalConfig);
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

function resetModuleSettings(module) {
    module.settings = structuredClone(module.default_settings || {});
    pendingChanges.delete(module.id);

    if (currentModuleForGUI && currentModuleForGUI.id === module.id && currentGui) {
        currentGui.destroy();
        currentGui = null;
        openModuleSettings(module);
    }

    console.log(`✅ Настройки модуля ${module.id} сброшены`);
}

async function applyChanges() {
    console.log('🔄 Применение изменений...');

    const changedSettings = new Set();
    for (const [moduleId, change] of pendingChanges.entries()) {
        const originalConfig = findModuleInTree(moduleTree, moduleId);
        if (originalConfig && change.settings) {
            Object.assign(originalConfig.settings, change.settings);
            changedSettings.add(moduleId);
        }
    }

    for (const root of moduleTree) {
        await syncModuleActivation(root, true, changedSettings);
    }

    pendingChanges.clear();

    if (currentGui) {
        currentGui.destroy();
        currentGui = null;
    }

    renderModuleList();
    console.log('✅ Изменения применены');
}

async function syncModuleActivation(module, parentActive, changedSettings) {
    const effective = parentActive && !!module.active;
    const data = moduleManager.activeModules.get(module.id);

    if (effective) {
        if (!data) {
            await moduleManager.activateModule(module);
        } else if (changedSettings.has(module.id)) {
            if (data.instance.onSettingsChanged) {
                data.instance.onSettingsChanged(module.settings);
            } else if (module.recreate_on_apply) {
                await moduleManager.deactivateModule(module.id);
                await moduleManager.activateModule(module);
            } else if (!data.instance.buildGUI) {
                console.info(`ℹ️ ${module.id}: модуль не имеет механизмов реакции на Apply (onSettingsChanged/buildGUI/recreate_on_apply). Изменения применятся только при следующей активации.`);
            }
        }
    } else {
        if (data) await moduleManager.deactivateModule(module.id);
    }

    if (module.children) {
        for (const child of module.children) {
            await syncModuleActivation(child, effective, changedSettings);
        }
    }
}

function resetAllSettings() {
    if (!confirm('Сбросить ВСЕ настройки модулей к значениям по умолчанию?')) return;

    function resetModuleDefaults(modules) {
        modules.forEach(m => {
            m.settings = structuredClone(m.default_settings || {});
            if (m.children) resetModuleDefaults(m.children);
        });
    }

    resetModuleDefaults(moduleTree);
    localStorage.removeItem(STORAGE_KEY); // ✅ З3: очищаем хранилище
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

// ========== ЗАДАЧА 3: Сохранение настроек ==========

function serializeSettings() {
    const modules = [];
    function walk(list) {
        list.forEach(m => {
            modules.push({
                id: m.id,
                active: !!m.active,
                settings: structuredClone(m.settings || {})
            });
            if (m.children) walk(m.children);
        });
    }
    walk(moduleTree);
    return { version: 'v1', timestamp: new Date().toISOString(), modules };
}

function applyImportedSettings(data, applyLive = false) {
    if (!data || !Array.isArray(data.modules)) {
        console.error('❌ Неверный формат настроек');
        return;
    }

    function walk(list) {
        list.forEach(m => {
            const imp = data.modules.find(x => x.id === m.id);
            if (imp) {
                m.settings = structuredClone(imp.settings || {});
                if (typeof imp.active === 'boolean') m.active = imp.active;
                if (applyLive) {
                    const md = moduleManager.activeModules.get(m.id);
                    if (md && md.instance.onSettingsChanged) {
                        md.instance.onSettingsChanged(m.settings);
                    }
                }
            }
            if (m.children) walk(m.children);
        });
    }
    walk(moduleTree);
}

function loadFromLocalStorage() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
        console.log('📭 Сохранённых настроек нет, используем дефолты из c_*.json');
        return false;
    }

    try {
        const data = JSON.parse(stored);
        if (data.version !== 'v1') {
            console.warn('⚠️ Версия настроек не v1 — игнорирую');
            return false;
        }
        applyImportedSettings(data, false);
        console.log('📥 Настройки загружены из localStorage');
        return true;
    } catch (e) {
        console.error('❌ Ошибка парсинга localStorage:', e);
        return false;
    }
}

function saveToLocalStorage() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeSettings()));
        console.log('💾 Настройки сохранены в localStorage');
    } catch (e) {
        console.error('❌ Не удалось сохранить:', e);
        alert('Не удалось сохранить: хранилище переполнено или недоступно.');
    }
}

function exportToFile() {
    const data = serializeSettings();
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lootcrafter_settings_${ts}.json`;
    a.click();
    URL.revokeObjectURL(url);
    console.log('📤 Экспортировано:', a.download);
}

function importFromFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            applyImportedSettings(data, true);
            renderModuleList();
            if (currentGui) {
                currentGui.destroy();
                currentGui = null;
            }
            console.log('📥 Настройки импортированы из файла');
        } catch (err) {
            console.error('❌ Ошибка импорта:', err);
        }
    };
    reader.readAsText(file);
}

function setupModulePanelCollapse() {
    const list = document.getElementById('module-list');
    if (!list) return;

    const panel = list.parentElement;
    if (!panel) return;
    panel.classList.add('module-panel');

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

    const body = document.createElement('div');
    body.className = 'panel-body';
    Array.from(panel.children).forEach(child => {
        if (child !== header) body.appendChild(child);
    });
    panel.appendChild(body);

    const arrow = document.createElement('span');
    arrow.className = 'panel-arrow';
    arrow.textContent = '▼';
    header.appendChild(arrow);

    header.addEventListener('click', () => panel.classList.toggle('collapsed'));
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
    setupModulePanelCollapse();

    document.getElementById('apply-btn').addEventListener('click', applyChanges);

    const resetAllBtn = document.getElementById('reset-all-btn');
    if (resetAllBtn) {
        resetAllBtn.addEventListener('click', resetAllSettings);
    }

    const saveAllBtn = document.getElementById('save-all-btn');
    if (saveAllBtn) {
        saveAllBtn.addEventListener('click', saveToLocalStorage);
    }

    const exportBtn = document.getElementById('export-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportToFile);
    }

    const importBtn = document.getElementById('import-btn');
    if (importBtn) {
        importBtn.addEventListener('click', () => {
            const inp = document.createElement('input');
            inp.type = 'file';
            inp.accept = '.json';
            inp.onchange = (e) => {
                const f = e.target.files[0];
                if (f) importFromFile(f);
            };
            inp.click();
        });
    }

    gameLoop();
    console.log('✅ Ядро запущено');
}

main();