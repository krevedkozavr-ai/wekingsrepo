export class ModuleManager {
    constructor(eventBus, worldState) {
        this.eventBus = eventBus;
        this.worldState = worldState;
        this.activeModules = new Map();
        this.moduleTree = [];
    }

    /**
     * Определяет имя конфига по пути папки.
     * /modules → config.json (мастер-конфиг)
     * /modules/m_chunkgen → c_chunkgen.json
     * /modules/m_chunkgen/m_feature_bedrock → c_feature_bedrock.json
     */
    getConfigFileName(path) {
        if (path === '/modules' || path.endsWith('/modules')) {
            return 'config.json';
        }
        const folderName = path.split('/').pop(); // "m_chunkgen"
        return folderName.replace(/^m_/, 'c_') + '.json'; // "c_chunkgen.json"
    }

    async loadModuleTree(path = '/modules') {
        try {
            const configFileName = this.getConfigFileName(path);
            const configPath = `${path}/${configFileName}?t=${Date.now()}`;
            const response = await fetch(configPath);
            
            if (!response.ok) {
                console.warn(`Конфиг не найден: ${configPath}`);
                return null;
            }

            const config = await response.json();
            config.path = path;
            config.children = [];

            // ✅ ЗАДАЧА 1: Сохраняем глубокую копию дефолтных настроек для функции Reset
            config.default_settings = structuredClone(config.settings || {});

            if (config.children_folders && config.children_folders.length > 0) {
                for (const childFolder of config.children_folders) {
                    const childPath = `${path}/${childFolder}`;
                    const childTree = await this.loadModuleTree(childPath);
                    if (childTree) {
                        config.children.push(childTree);
                    }
                }
            }

            return config;
        } catch (error) {
            console.error(`Ошибка загрузки модуля из ${path}:`, error);
            return null;
        }
    }

    async activateModule(moduleConfig) {
        const moduleId = moduleConfig.id;
        
        if (this.activeModules.has(moduleId)) {
            console.warn(`Модуль ${moduleId} уже активен`);
            return;
        }

        try {
            const modulePath = `${moduleConfig.path}/${moduleConfig.entry}?t=${Date.now()}`;
            const module = await import(modulePath);

            if (module.init) {
                await module.init(this.worldState, this.eventBus, moduleConfig.settings || {});
            }

            this.activeModules.set(moduleId, {
                config: moduleConfig,
                instance: module
            });

            console.log(`✅ Модуль ${moduleId} активирован`);
        } catch (error) {
            console.error(`❌ Ошибка активации модуля ${moduleId}:`, error);
        }
    }

    async deactivateModule(moduleId) {
        if (!this.activeModules.has(moduleId)) return;

        const moduleData = this.activeModules.get(moduleId);
        
        try {
            if (moduleData.instance.destroy) {
                await moduleData.instance.destroy();
            }
            this.activeModules.delete(moduleId);
            console.log(`🗑️ Модуль ${moduleId} деактивирован`);
        } catch (error) {
            console.error(`Ошибка деактивации модуля ${moduleId}:`, error);
        }
    }

    update(deltaTime) {
        this.activeModules.forEach((moduleData, moduleId) => {
            if (moduleData.instance.update) {
                try {
                    moduleData.instance.update(deltaTime);
                } catch (error) {
                    console.error(`Ошибка update в модуле ${moduleId}:`, error);
                }
            }
        });
    }
}