let eventUnsubscribers = [];
let worldStateRef = null;
let eventBusRef = null;
let settingsRef = null;

let accumulatedMinutes = 720; // Начинаем с 12:00 (12 * 60 минут)
let lastMinute = -1;
let lastDay = 0;
let lastSeason = '';

export function init(worldState, eventBus, settings) {
    console.log('Cycler manager initialized');
    worldStateRef = worldState;
    eventBusRef = eventBus;
    settingsRef = settings;
    
    // Сброс накопителей при новой инициализации
    accumulatedMinutes = 12 * 60;
    lastMinute = -1;
    lastDay = 0;
    lastSeason = '';

    const initialSeason = settingsRef.season_string[0] || 'w';
    const daylightHours = settingsRef.season_day_lengths[initialSeason] !== undefined 
        ? settingsRef.season_day_lengths[initialSeason] 
        : 12;
    
    const initialTime = {
        minute: 0,
        hour: 12,
        day: 1,
        season: initialSeason,
        season_index: 0,
        year: 1,
        day_progress: 0.5,
        season_progress: 0.0,
        daylight_hours: daylightHours,
        night_hours: 24 - daylightHours
    };
    
    worldStateRef.set('time', initialTime);
    lastDay = 1;
    lastSeason = initialSeason;
}

export function update(deltaTime) {
    if (!settingsRef || settingsRef.pause) return;

    // Конвертация: сколько игровых минут проходит за одну реальную секунду
    const minutesPerRealSecond = (24 * 60) / settingsRef.day_duration_seconds;
    accumulatedMinutes += deltaTime * minutesPerRealSecond;

    const totalMinutes = Math.floor(accumulatedMinutes);
    const minute = totalMinutes % 60;
    const hour = Math.floor(totalMinutes / 60) % 24;
    
    const day = Math.floor(totalMinutes / (24 * 60)) + 1;
    const dayProgress = (accumulatedMinutes % (24 * 60)) / (24 * 60);

    const seasonDurationMinutes = settingsRef.season_duration_days * 24 * 60;
    const totalSeasonsPassed = Math.floor(accumulatedMinutes / seasonDurationMinutes);
    
    const seasonCount = settingsRef.season_string.length;
    const year = Math.floor(totalSeasonsPassed / seasonCount) + 1;
    const seasonIndex = totalSeasonsPassed % seasonCount;
    const season = settingsRef.season_string[seasonIndex];
    const seasonProgress = (accumulatedMinutes % seasonDurationMinutes) / seasonDurationMinutes;

    const daylightHours = settingsRef.season_day_lengths[season] !== undefined 
        ? settingsRef.season_day_lengths[season] 
        : 12;
    const nightHours = 24 - daylightHours;

    const currentTime = {
        minute,
        hour,
        day,
        season,
        season_index: seasonIndex,
        year,
        day_progress: dayProgress,
        season_progress: seasonProgress,
        daylight_hours: daylightHours,
        night_hours: nightHours
    };

    worldStateRef.set('time', currentTime);

    // Публикация событий только при фактическом изменении значения
    if (minute !== lastMinute) {
        eventBusRef.publish('TIME_TICK', currentTime);
        if (settingsRef.debug_mode) {
            const h = String(hour).padStart(2, '0');
            const m = String(minute).padStart(2, '0');
            console.log(`[TIME_TICK] Year: ${year}, Season: ${season} (idx: ${seasonIndex}), Day: ${day}, ${h}:${m}`);
        }
        lastMinute = minute;
    }

    if (day !== lastDay) {
        eventBusRef.publish('DAY_CHANGED', currentTime);
        lastDay = day;
    }

    if (season !== lastSeason) {
        eventBusRef.publish('SEASON_CHANGED', currentTime);
        lastSeason = season;
    }
}

export function destroy() {
    console.log('Cycler manager destroyed');
    eventUnsubscribers.forEach(u => u());
    eventUnsubscribers = [];
    worldStateRef = null;
    eventBusRef = null;
    settingsRef = null;
}