let worldStateRef = null;
let settingsRef = null;   // ЖИВОЙ config.settings (для rebuildCurrentGUI)
let eventBusRef = null;
let eventUnsubscribers = [];

function rebuildPalette() {
    if (!worldStateRef || !settingsRef) { console.warn('blockinfo: not ready'); return; }
    if (!settingsRef.blocks) settingsRef.blocks = [];
    const palette = new Map();
    settingsRef.blocks.forEach(b => palette.set(b.id, { name: b.name, color: b.color }));
    worldStateRef.set('blockinfo.palette', palette);
    if (eventBusRef) eventBusRef.publish('PALETTE_CHANGED');
    console.log('Block palette rebuilt:', palette.size, 'blocks');
}

function rebuildCurrentGUI() {
    if (window.openModuleSettings && window.currentModuleForGUI) {
        window.openModuleSettings(window.currentModuleForGUI);
    }
}

export function init(worldState, eventBus, settings) {
    console.log('Block info module initialized');
    worldStateRef = worldState;
    eventBusRef = eventBus;
    settingsRef = settings || { blocks: [] };          // живой moduleConfig.settings
    worldState.set('blockinfo.settings', settingsRef); // ссылка на живой для rebuildCurrentGUI
    rebuildPalette();
}

// 3-й аргумент onSettingChange — мост в pendingChanges (main.js)
export function buildGUI(gui, settings, onSettingChange) {
    const live = settingsRef;                 // живой config.settings
    if (!settings.blocks) settings.blocks = [];
    if (!live.blocks) live.blocks = [];

    const blocksFolder = gui.addFolder('Blocks');

    const addBlockButton = {
        addBlock: () => {
            const newId = live.blocks.length ? Math.max(...live.blocks.map(b => b.id)) + 1 : 1;
            const newBlock = { id: newId, name: `block_${newId}`, color: '#888888' };
            live.blocks.push(newBlock);
            settings.blocks.push({ ...newBlock });   // копия → pendingChanges
            onSettingChange();
            rebuildCurrentGUI();
        }
    };
    blocksFolder.add(addBlockButton, 'addBlock').name('+ Add Block');

    settings.blocks.forEach((block, index) => {
        const liveBlock = live.blocks[index];
        const blockFolder = blocksFolder.addFolder(`ID ${block.id}: ${block.name}`);

        blockFolder.add(block, 'id').name('ID').onChange(v => {
            if (liveBlock) liveBlock.id = v;
            onSettingChange();
        });
        blockFolder.add(block, 'name').name('Name').onChange(v => {
            if (liveBlock) liveBlock.name = v;
            onSettingChange();
        });
        blockFolder.addColor(block, 'color').name('Color').onChange(v => {
            if (liveBlock) liveBlock.color = v;
            onSettingChange();          // НЕТ rebuildPalette — только пометили pendingChanges
        });

        const removeBlockButton = {
            removeBlock: () => {
                live.blocks.splice(index, 1);
                settings.blocks.splice(index, 1);
                onSettingChange();
                rebuildCurrentGUI();
            }
        };
        blockFolder.add(removeBlockButton, 'removeBlock').name('✕ Remove');
    });
}

export function update(deltaTime) {}

// Вызывается main.js при клике Apply (если pendingChanges содержит модуль)
export function onSettingsChanged(newSettings) {
    settingsRef = newSettings || worldStateRef?.get('blockinfo.settings');
    rebuildPalette();   // ← тяжёлое перестроение меша — ТОЛЬКО здесь
}

export function destroy() {
    console.log('Block info module destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
    eventBusRef = null;
}