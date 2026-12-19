let eventUnsubscribers = [];

export function init(worldState, eventBus, settings) {
    console.log('Cycler manager initialized');
    
    // Пока просто менеджер-заглушка. В будущем будет публиковать TIME_TICK
}

export function update(deltaTime) {}

export function destroy() {
    console.log('Cycler manager destroyed');
    eventUnsubscribers.forEach(u => u());
}