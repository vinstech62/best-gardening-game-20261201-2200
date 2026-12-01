// Sunnypatch Garden's rules and state, with no drawing and no browser in it:
// sixteen plots in four beds, four crops on different schedules, water that
// carries between days, four seasons that change what grows best, weeds, rain,
// a seed shop and the harvest festival at the end of the year. step() advances
// one fixed step and returns what happened as bit flags, so the caller can
// react (and play sounds) without the world knowing about screens or sound.
import {
  CROPS, DAY_SECONDS, DAYS_PER_SEASON, MAX_WEEDS, PLOT_GAP, PLOT_PAD,
  RAIN_CHANCE, SEASONS, START_COINS, START_SEEDS, TOTAL_DAYS, WEED_CHANCE,
  plotRect,
} from './config.js';

export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_DAY = 8;
export const EVENT_SEASON = 16;
export const EVENT_OVER = 32;
export const EVENT_WEED = 64;
export const EVENT_RAIN = 128;
export const EVENT_BUY = 256;
export const EVENT_ERROR = 512;

/** Visible growth stage of a plot: 0 empty, 1 seed, 2 sprout, 3 growing, 4 mature, 5 ready. */
export function stageOf(plot) {
  if (!plot.crop) return 0;
  const p = plot.crop.progress;
  if (p < 0.12) return 1;
  if (p < 0.38) return 2;
  if (p < 0.68) return 3;
  if (p < 1) return 4;
  return 5;
}

/** Season index (0-3) for a day number (1-based). */
export function seasonOf(day) {
  return Math.min(SEASONS.length - 1, Math.floor((day - 1) / DAYS_PER_SEASON));
}

export function canPlant(cropIndex, season) {
  return CROPS[cropIndex].plantSeasons.includes(season);
}

function seasonMultiplier(cropIndex, season) {
  const crop = CROPS[cropIndex];
  if (crop.bestSeason === season) return 1.5;
  if (crop.plantSeasons.includes(season)) return 1;
  return 0.6;
}

export function createWorld(random) {
  const plots = [];
  for (let bed = 0; bed < 4; bed += 1) {
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        plots.push({ bed, col, row, rect: plotRect(bed, col, row), crop: null, moisture: 40, weed: false });
      }
    }
  }
  const state = {
    plots,
    coins: START_COINS,
    seeds: [...START_SEEDS],
    harvested: [0, 0, 0, 0],
    earned: 0,
    day: 1,
    dayTime: 0,
    season: 0,
    rainToday: false,
    rainTimer: 0,
    gameOver: false,
    selected: 0,
    toasts: [],
    stats: { planted: 0, watered: 0, harvested: 0, weedsPulled: 0, bought: 0 },
  };

  function toast(text) {
    state.toasts.push({ text, age: 0 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function reset() {
    for (const plot of plots) {
      plot.crop = null;
      plot.moisture = 40;
      plot.weed = false;
    }
    state.coins = START_COINS;
    state.seeds = [...START_SEEDS];
    state.harvested = [0, 0, 0, 0];
    state.earned = 0;
    state.day = 1;
    state.dayTime = 0;
    state.season = 0;
    state.rainToday = false;
    state.rainTimer = 0;
    state.gameOver = false;
    state.selected = 0;
    state.toasts = [];
    state.stats = { planted: 0, watered: 0, harvested: 0, weedsPulled: 0, bought: 0 };
  }

  /**
   * A garden mid-season for the title screen's backdrop: every bed shows crops
   * at a different stage, one plot is ready to pick and one has a weed.
   */
  function demoGarden() {
    reset();
    const demo = [
      [0, 1.0, 80], [1, 0.55, 70], [2, 0.2, 60], [3, 0.05, 50],
      [1, 0.85, 75], [0, 0.45, 65], [3, 1.0, 85], [2, 0.3, 55],
      [2, 0.95, 80], [3, 0.6, 70], [0, 0.15, 45], [1, 0.25, 60],
      [3, 0.4, 65], [0, 1.0, 90], [1, 0.7, 75], [2, 0.08, 50],
    ];
    demo.forEach(([type, progress, moisture], index) => {
      plots[index].crop = { type, progress };
      plots[index].moisture = moisture;
    });
    plots[13].weed = true;
    state.day = 9;
    state.dayTime = 6;
    state.season = 1;
    state.coins = 86;
    state.seeds = [3, 2, 1, 2];
    state.harvested = [5, 3, 1, 2];
    state.earned = 124;
  }

  function plant(index) {
    if (state.gameOver) return EVENT_ERROR;
    const plot = plots[index];
    if (!plot || plot.crop) return EVENT_ERROR;
    if (plot.weed) {
      toast('Pull the weed first!');
      return EVENT_ERROR;
    }
    const type = state.selected;
    if (state.seeds[type] <= 0) {
      toast(`No ${CROPS[type].name} seeds — press B to buy one.`);
      return EVENT_ERROR;
    }
    if (!canPlant(type, state.season)) {
      toast(`${CROPS[type].name} cannot be planted in ${SEASONS[state.season].name}.`);
      return EVENT_ERROR;
    }
    state.seeds[type] -= 1;
    plot.crop = { type, progress: 0 };
    state.stats.planted += 1;
    toast(`Planted ${CROPS[type].name}!`);
    return EVENT_PLANT;
  }

  function water(index) {
    if (state.gameOver) return EVENT_ERROR;
    const plot = plots[index];
    if (!plot) return EVENT_ERROR;
    plot.moisture = 100;
    state.stats.watered += 1;
    return EVENT_WATER;
  }

  function harvest(index) {
    if (state.gameOver) return EVENT_ERROR;
    const plot = plots[index];
    if (!plot || !plot.crop || stageOf(plot) < 5) return EVENT_ERROR;
    const type = plot.crop.type;
    const value = CROPS[type].value;
    state.coins += value;
    state.earned += value;
    state.harvested[type] += 1;
    state.stats.harvested += 1;
    plot.crop = null;
    plot.moisture = Math.max(plot.moisture, 30);
    toast(`+${value} coins — ${CROPS[type].name} harvested!`);
    return EVENT_HARVEST;
  }

  function pullWeed(index) {
    const plot = plots[index];
    if (!plot || !plot.weed) return EVENT_ERROR;
    plot.weed = false;
    state.stats.weedsPulled += 1;
    toast('Weed pulled!');
    return EVENT_WEED;
  }

  function buySeed(type) {
    if (state.gameOver) return EVENT_ERROR;
    const crop = CROPS[type];
    if (state.coins < crop.seedCost) {
      toast(`Not enough coins for ${crop.name} seeds (${crop.seedCost}).`);
      return EVENT_ERROR;
    }
    state.coins -= crop.seedCost;
    state.seeds[type] += 1;
    state.stats.bought += 1;
    toast(`Bought 1 ${crop.name} seed.`);
    return EVENT_BUY;
  }

  function endDay() {
    if (state.gameOver) return 0;
    let events = EVENT_DAY;
    state.dayTime = 0;
    state.day += 1;
    state.rainToday = false;
    for (const plot of plots) plot.moisture = Math.max(0, plot.moisture * 0.5);
    if (state.day > TOTAL_DAYS) {
      state.day = TOTAL_DAYS;
      state.gameOver = true;
      return events | EVENT_OVER;
    }
    const nextSeason = seasonOf(state.day);
    if (nextSeason !== state.season) {
      state.season = nextSeason;
      events |= EVENT_SEASON;
      toast(`${SEASONS[nextSeason].name} has arrived!`);
    }
    if (random() < RAIN_CHANCE) {
      for (const plot of plots) plot.moisture = 100;
      state.rainToday = true;
      state.rainTimer = 4;
      events |= EVENT_RAIN;
      toast('Rain! Every bed is watered.');
    }
    if (random() < WEED_CHANCE) {
      const weeds = plots.filter((p) => p.crop && !p.weed).length;
      const planted = plots.filter((p) => p.crop && !p.weed);
      if (weeds > 0 && plots.filter((p) => p.weed).length < MAX_WEEDS) {
        const pick = planted[Math.floor(random() * planted.length)];
        pick.weed = true;
        events |= EVENT_WEED;
        toast('A weed sprouted in a bed!');
      }
    }
    return events;
  }

  /** One fixed step: crops grow while the soil is moist; the day rolls over. */
  function step(dt) {
    if (state.gameOver) return 0;
    let events = 0;
    state.dayTime += dt;
    if (state.rainTimer > 0) state.rainTimer = Math.max(0, state.rainTimer - dt);
    for (const t of state.toasts) t.age += dt;
    while (state.toasts.length > 0 && state.toasts[0].age > 3.5) state.toasts.shift();
    for (const plot of plots) {
      if (!plot.crop) continue;
      const crop = CROPS[plot.crop.type];
      const moist = plot.moisture > 20 ? 1 : 0.25;
      const weedSlow = plot.weed ? 0.5 : 1;
      const rate = seasonMultiplier(plot.crop.type, state.season) * moist * weedSlow;
      plot.crop.progress = Math.min(1, plot.crop.progress + (dt * rate) / (crop.growDays * DAY_SECONDS));
      plot.moisture = Math.max(0, plot.moisture - dt * (100 / (DAY_SECONDS * 2.2)));
    }
    if (state.dayTime >= DAY_SECONDS) events |= endDay();
    return events;
  }

  /** Festival grade for the final harvest, by coins earned over the year. */
  function grade() {
    if (state.earned >= 2500) return 'S';
    if (state.earned >= 1800) return 'A';
    if (state.earned >= 1200) return 'B';
    if (state.earned >= 600) return 'C';
    return 'D';
  }

  reset();
  return { state, reset, demoGarden, plant, water, harvest, pullWeed, buySeed, endDay, step, grade };
}
