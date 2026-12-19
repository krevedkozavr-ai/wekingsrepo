export class WorldState {
    constructor() {
        this.data = {
            time: { hour: 12, minute: 0, day: 1, season: 'summer' },
            entities: new Map(),
            terrain: { chunks: new Map() },
            player: { position: { x: 0, y: 0, z: 0 }, inventory: [] }
        };
    }

    get(path) {
        return path.split('.').reduce((obj, key) => obj?.[key], this.data);
    }

    set(path, value) {
        const keys = path.split('.');
        const lastKey = keys.pop();
        const obj = keys.reduce((o, k) => {
            if (!o[k]) o[k] = {};
            return o[k];
        }, this.data);
        obj[lastKey] = value;
    }

    getAll() { return this.data; }
}