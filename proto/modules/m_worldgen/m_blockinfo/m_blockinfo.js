let worldStateRef = null;
let settingsRef = null;
let eventBusRef = null;
let eventUnsubscribers = [];

function rebuildPalette() {
    if (!worldStateRef || !settingsRef) {
        console.warn('blockinfo: worldState or settings not ready');
        return;
    }
    if (!settingsRef.blocks) {
        console.warn('blockinfo: settings.blocks is undefined, initializing empty array');
        settingsRef.blocks = [];
    }
    
    const palette = new Map();
    settingsRef.blocks.forEach(block => {
        palette.set(block.id, { name: block.name, color: block.color });
    });
    
    worldStateRef.set('blockinfo.palette', palette);
    eventBusRef.publish('PALETTE_CHANGED');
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
    
    // По паттерну m_mooncircles: берём настройки из worldState, а не из параметра
    settingsRef = worldState.get('m_blockinfo.settings');
    if (!settingsRef) {
        console.warn('m_blockinfo.settings not in worldState, using init param');
        settingsRef = settings || { blocks: [] };
    }
    
    rebuildPalette();
}

export function buildGUI(gui, settings) {
    // settingsRef уже установлен в init, но на всякий случай обновляем
    if (!settingsRef) {
        settingsRef = worldStateRef?.get('m_blockinfo.settings') || settings || { blocks: [] };
    }
    
    if (!settingsRef.blocks) {
        settingsRef.blocks = [];
    }
    
    const blocksFolder = gui.addFolder('Blocks');
    
    const addBlockButton = {
        addBlock: () => {
            const newId = settingsRef.blocks.length > 0 
                ? Math.max(...settingsRef.blocks.map(b => b.id)) + 1 
                : 1;
            const newBlock = {
                id: newId,
                name: `block_${newId}`,
                color: '#888888'
            };
            settingsRef.blocks.push(newBlock);
            rebuildPalette();
            rebuildCurrentGUI();
        }
    };
    blocksFolder.add(addBlockButton, 'addBlock').name('+ Add Block');
    
    settingsRef.blocks.forEach((block, index) => {
        const blockFolder = blocksFolder.addFolder(`ID ${block.id}: ${block.name}`);
        
        blockFolder.add(block, 'id').name('ID').onChange(() => {
            rebuildPalette();
            rebuildCurrentGUI();
        });
        
        blockFolder.add(block, 'name').name('Name').onChange(() => {
            rebuildPalette();
            rebuildCurrentGUI();
        });
        
        blockFolder.addColor(block, 'color').name('Color').onChange(() => {
            rebuildPalette();
        });
        
        const removeBlockButton = {
            removeBlock: () => {
                settingsRef.blocks.splice(index, 1);
                rebuildPalette();
                rebuildCurrentGUI();
            }
        };
        blockFolder.add(removeBlockButton, 'removeBlock').name('✕ Remove');
    });
}

export function update(deltaTime) {}

export function onSettingsChanged(newSettings) {
    settingsRef = newSettings || worldStateRef?.get('m_blockinfo.settings');
    rebuildPalette();
}

export function destroy() {
    console.log('Block info module destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    settingsRef = null;
    eventBusRef = null;
}