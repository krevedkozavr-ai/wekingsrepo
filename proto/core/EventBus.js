export class EventBus {
    constructor() {
        this.listeners = new Map();
    }

    subscribe(event, callback) {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, new Set());
        }
        this.listeners.get(event).add(callback);
        return () => { this.listeners.get(event).delete(callback); };
    }

    publish(event, data) {
        if (this.listeners.has(event)) {
            this.listeners.get(event).forEach(callback => {
                try { callback(data); } catch (error) { console.error(error); }
            });
        }
    }

    clear() { this.listeners.clear(); }
}