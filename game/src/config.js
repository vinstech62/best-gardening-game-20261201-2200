// Sunnypatch Garden — every tuning number, crop, season and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Real seconds of play in one garden day; a day ends and the garden grows overnight. */
export const DAY_SECONDS = 18;
/** Days in one season; four seasons make one year and the game ends at the harvest festival. */
export const DAYS_PER_SEASON = 7;
export const TOTAL_DAYS = 28;

export const SEASONS = [
  { name: 'Spring', short: 'SPR', sky: '#aee3f5', grass: '#7ec850', grassDark: '#68b23e', accent: '#ff8fb3' },
  { name: 'Summer', short: 'SUM', sky: '#8fd4ff', grass: '#69b844', grassDark: '#57a137', accent: '#ffb703' },
  { name: 'Autumn', short: 'AUT', sky: '#f7c98b', grass: '#a8a04a', grassDark: '#8f8740', accent: '#e76f51' },
  { name: 'Winter', short: 'WIN', sky: '#cdd8ea', grass: '#9db98a', grassDark: '#87a678', accent: '#7fb3e8' },
];

/**
 * Crops. `growDays` is how many watered days a crop needs from seed to ready.
 * `plantSeasons` lists the seasons (0 Spring, 1 Summer, 2 Autumn, 3 Winter) a crop
 * may be planted in; `bestSeason` grows half again as fast. `value` is the coins
 * a harvest pays; `seedCost` is what one seed costs in the shop.
 */
export const CROPS = [
  {
    key: 'lettuce', name: 'Lettuce', seedCost: 5, value: 12, growDays: 2,
    plantSeasons: [0, 1, 2], bestSeason: 0,
    leaf: '#5fbf3f', fruit: '#8fe36a', dark: '#3f8f2a',
  },
  {
    key: 'tomato', name: 'Tomato', seedCost: 8, value: 22, growDays: 3,
    plantSeasons: [0, 1], bestSeason: 1,
    leaf: '#3f9e3a', fruit: '#e23b2e', dark: '#2f7a2c',
  },
  {
    key: 'pumpkin', name: 'Pumpkin', seedCost: 12, value: 35, growDays: 4,
    plantSeasons: [1, 2], bestSeason: 2,
    leaf: '#4a8f2f', fruit: '#f08c1e', dark: '#c96a10',
  },
  {
    key: 'berry', name: 'Frost Berry', seedCost: 10, value: 28, growDays: 3,
    plantSeasons: [2, 3, 0], bestSeason: 3,
    leaf: '#5a7fb0', fruit: '#7b5fc7', dark: '#465f8f',
  },
];

export const START_COINS = 40;
export const START_SEEDS = [4, 2, 1, 1];
export const RAIN_CHANCE = 0.22;
export const WEED_CHANCE = 0.16;
export const MAX_WEEDS = 3;

/** Four beds in a 2x2 grid; each bed holds 2x2 plots. */
export const BEDS = [
  { x: 28, y: 84, w: 596, h: 248 },
  { x: 656, y: 84, w: 596, h: 248 },
  { x: 28, y: 348, w: 596, h: 248 },
  { x: 656, y: 348, w: 596, h: 248 },
];
export const PLOT_GAP = 10;
export const PLOT_PAD = 12;

/** Plot rectangles, derived from the beds: 16 plots, bed-major order. */
export function plotRect(bedIndex, col, row) {
  const bed = BEDS[bedIndex];
  const w = (bed.w - PLOT_PAD * 2 - PLOT_GAP) / 2;
  const h = (bed.h - PLOT_PAD * 2 - PLOT_GAP) / 2;
  return {
    x: bed.x + PLOT_PAD + col * (w + PLOT_GAP),
    y: bed.y + PLOT_PAD + row * (h + PLOT_GAP),
    w,
    h,
  };
}

export const PALETTE = {
  backdrop: '#2e4a2f',
  soilDry: '#8a5a33',
  soilWet: '#5e3a1e',
  soilLine: '#6e4525',
  wood: '#8b5e34',
  woodDark: '#6e4a26',
  panel: '#fff8e7',
  panelDark: '#3d2b1f',
  text: '#2e2118',
  textLight: '#fff8e7',
  muted: '#8a7a68',
  gold: '#f2b705',
  water: '#4aa8e0',
  toast: '#2e2118',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best harvest is kept between visits (this browser only). */
export const BEST_KEY = 'sunnypatch-garden.best';
