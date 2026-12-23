# main.js

**Статус**: ✅ Активен (v0.0.3)  
**Связанные модули**: [[ModuleManager]], [[EventBus]], [[WorldState]], [[m_moon]]  
**Конфигурация**: [[c_root_config]]  
**UI**: `proto/style.css`, `proto/index.html`, lil-gui

## Описание
Точка входа приложения LootCrafter Proto. Инициализирует ядро (`EventBus`, `WorldState`, `ModuleManager`), загружает дерево модулей, рендерит UI-панель управления и запускает игровой цикл. Также отвечает за буферизацию настроек модулей, их применение по кнопке **Apply**, сохранение/загрузку настроек в localStorage и экспорт/импорт в JSON-файл.

## Архитектура

### Инициализация
main()
└─ initModuleTree()
├─ ModuleManager.loadModuleTree('/modules')
├─ syncActiveFlags(moduleTree) // module.active = active_by_default
├─ loadFromLocalStorage() // ✅ З3: применяем сохранённое поверх дефолтов
├─ renderModuleList() // строит DOM
└─ autoActivateModules(moduleTree) // активирует по флагу + каскад
└─ setupModulePanelCollapse() // сворачивание панели по клику на "Модули"
└─ навешивает обработчики: Apply, Reset All, Save, Export, Import
└─ gameLoop() → ModuleManager.update(deltaTime)

### Источник истины для состояния модулей
- `module.active` — флаг активности (устанавливается при загрузке из `active_by_default`, обновляется чекбоксом).
- `module.settings` — текущие настройки (мутируются через `Object.assign` при Apply).
- `module.default_settings` — дефолтные настройки (глубокая копия при загрузке, используется для Reset).
- `currentSettingsCopy` — буфер lil-gui для открытого модуля (клон `module.settings`, кроме `m_moon` с флагом `reuseBuffer`).
- `pendingChanges: Map<moduleId, {config, active, settings}>` — накопленные изменения до Apply.

### Буферизация настроек
Изменения в lil-gui **не применяются мгновенно**:
1. `openModuleSettings(module)` создаёт `currentSettingsCopy = structuredClone(module.settings)`.
2. lil-gui биндится к `currentSettingsCopy`.
3. Каждый `onChange` вызывает `updatePendingSettings(moduleId, currentSettingsCopy)` → пишет в `pendingChanges`.
4. **Исключение**: `m_moon` работает в режиме мгновенного применения (вне буфера). Для него `openModuleSettings(module, { reuseBuffer: true })` читает `worldState.get('m_moon.settings')` напрямую.

### Логика Apply
Кнопка **Apply** (общая) и **💾** (на модуль) вызывают `applyChanges()` / `applyModuleSettings(moduleId)`:
1. `Object.assign(originalConfig.settings, change.settings)` — мутация оригинала (не замена ссылки, чтобы модули, читающие `settingsRef` по ссылке, увидели изменения).
2. `syncModuleActivation(module, parentActive, changedSettings)` — рекурсивный обход дерева:
   - Если модуль активен и не был активирован → `activateModule`.
   - Если модуль активен и настройки изменились → `onSettingsChanged` (если есть), иначе `recreate_on_apply` (пересоздание), иначе предупреждение в `console.info`.
   - Если модуль неактивен → `deactivateModule`.
   - Дети наследуют `parentActive` (выключение родителя деактивирует детей каскадом).

### Reset
- **❌ Reset Module** (в GUI модуля): `Object.assign(currentSettingsCopy, module.default_settings)` + перерисовка GUI.
- **❌ Reset All** (глобальная кнопка): рекурсивно сбрасывает `module.settings = structuredClone(module.default_settings)` для всего дерева, очищает `pendingChanges` и `localStorage`.

### UI: сворачиваемая панель
`setupModulePanelCollapse()`:
- Находит/создаёт заголовок "Модули" (`.panel-toggle`).
- Оборачивает `#module-list` и `.controls` в `.panel-body`.
- Клик по заголовку → toggle класса `.collapsed` на `.module-panel`.
- В свёрнутом виде: `width: auto`, `.panel-body` скрыт, стрелка повёрнута на −90°.

### Экспорт для модулей
`javascript`
window.openModuleSettings = openModuleSettings;
Object.defineProperty(window, 'currentModuleForGUI', { get: () => currentModuleForGUI });
	- Используется m_moon.rebuildCurrentGUI() для перерисовки GUI после + Add Moon / ✕ Remove.
## Сохранение настроек

### Функции
serializeSettings() — собирает { version: 'v1', timestamp, modules: [{id, active, settings}] } из moduleTree.
applyImportedSettings(data, applyLive) — применяет настройки из объекта (при applyLive=true вызывает onSettingsChanged у активных модулей).
loadFromLocalStorage() — читает localStorage.getItem('lootcrafter_settings_v1'), парсит, вызывает applyImportedSettings(data, false). Вызывается в initModuleTree() до autoActivateModules, чтобы модули инициализировались уже с сохранёнными настройками.
saveToLocalStorage() — сериализует и пишет в localStorage. Обрабатывает quotaExceeded через try/catch + alert.
exportToFile() — создаёт Blob, скачивает файл lootcrafter_settings_<YYYY-MM-DDTHH-MM-SS>.json.
importFromFile(file) — читает файл через FileReader, парсит JSON, вызывает applyImportedSettings(data, true), перерисовывает GUI.
Ключ localStorage
lootcrafter_settings_v1 — версионирование позволяет при изменении формата не ломать старые сохранения (проверка data.version !== 'v1').
## Порядок кнопок в UI
Визуально (через CSS order): 🗑️ | Apply | 💾 | 📤 | 📥
🗑️ — Reset All (тёмно-красный фон #8b0000)
Apply — применение буфера (синий, растягивается)
💾 — Save to localStorage (зелёный)
📤 — Export to file (тёмный)
📥 — Import from file (тёмный)
	- Обработка m_moon при загрузке
loadFromLocalStorage() вызывает applyImportedSettings(data, false) — без applyLive. Это значит, что m_moon.settings обновится, но меши не пересоздадутся. При следующей активации (или F5) m_moon.init прочитает актуальные настройки из worldState. Для полного применения без F5 нужно либо вызвать onSettingsChanged вручную, либо использовать recreate_on_apply в конфиге m_moon.
### Changelog
v0.0.3 (2026-12-23):
✅ Добавлено сохранение настроек в localStorage (lootcrafter_settings_v1).
✅ Добавлен экспорт настроек в JSON-файл с датой/временем в имени.
✅ Добавлен импорт настроек из JSON-файла (полная замена).
✅ loadFromLocalStorage() вызывается до активации модулей — настройки применяются поверх дефолтов.
✅ Reset All очищает localStorage.
✅ Обработка ошибок: quotaExceeded при сохранении, невалидный JSON при импорте.
✅ Версионирование ключа localStorage (v1) для совместимости при изменении формата.
v0.0.2 (2026-12-23):
✅ Внедрена буферизация настроек: изменения в lil-gui накапливаются в pendingChanges, применяются по кнопке Apply.
✅ Добавлена логика кнопки Apply: массовое применение настроек, вызов onSettingsChanged у модулей.
✅ Добавлены функции сброса: ❌ Reset Module (внутри GUI модуля) и ❌ Reset All (глобально).
✅ module.active как источник истины для чекбоксов (ранее читался active_by_default, что ломало состояние после Apply).
✅ Каскад деактивации: выключение родителя дизейблит детей и деактивирует их.
✅ Object.assign вместо замены ссылки settings (чинит модули без onSettingsChanged, читающие settings по ссылке).
✅ Поддержка recreate_on_apply в конфиге модуля для пересоздания мешей при Apply.
✅ UI: сворачиваемая панель модулей по клику на заголовок "Модули".
✅ Кнопки ❌ Apply 💾 в ряд (CSS flex-direction: row).
✅ Флаг reuseBuffer в openModuleSettings для модулей с мгновенным применением (m_moon).
✅ Экспорт window.openModuleSettings и window.currentModuleForGUI для перерисовки GUI из модулей.
✅ События MOON_ADDED/MOON_REMOVED для синхронизации подмодулей m_moon.

### Интеграция для разработчиков модулей
	- Если ваш модуль использует кастомный buildGUI, передайте ему callback для обновления буфера:
export function buildGUI(gui, settingsCopy, onSettingChange) {
    gui.add(settingsCopy, 'myValue').onChange(onSettingChange);
}
	- Для реакции на применение настроек реализуйте метод:
export function onSettingsChanged(newSettings) {
    // Пересоздание мешей, обновление ссылок и т.д.
}
	- Если модуль не имеет onSettingsChanged/buildGUI/recreate_on_apply, изменения применятся только при следующей активации (деактивация → активация).
### Известные ограничения
- Модули без onSettingsChanged и без recreate_on_apply не реагируют на Apply мгновенно (например, m_player — требует пересоздания мешей).
- Порядок зависимостей: m_moon/m_daynight требуют renderer.scene из worldState. Если включить их раньше m_renderer — меши не создадутся. Это ограничение графа зависимостей, не Apply.
- m_moon работает вне буфера Apply (мгновенное применение через worldState). Это осознанное решение для наглядного превью.
- При загрузке из localStorage m_moon не пересоздаёт меши автоматически (требуется F5 или ручной вызов onSettingsChanged).
