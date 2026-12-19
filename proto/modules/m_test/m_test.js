let eventUnsubscribers = [];
let intervalId = null;
let currentSettings = null;

export function init(worldState, eventBus, settings) {
    console.log(`🎯 m_test инициализирован:`, settings);
    currentSettings = settings;

    const unsub = eventBus.subscribe('TIME_TICK', (data) => {
        if (settings.debug_mode) console.log(`🕐 Тик:`, data);
    });
    eventUnsubscribers.push(unsub);

    intervalId = setInterval(() => {
        if (settings.debug_mode) console.log(settings.message);
        eventBus.publish('TEST_EVENT', { value: Math.random() });
    }, settings.tick_rate * 1000);
}

export function onSettingsChanged(newSettings) {
    currentSettings = newSettings;
    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(() => {
        if (newSettings.debug_mode) console.log(newSettings.message);
    }, newSettings.tick_rate * 1000);
}

export function update(dt) {}

export function destroy() {
    console.log('🗑️ m_test уничтожен');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
}