// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (plant the best crop for the season in every empty bed,
// water everything, end the day, harvest what is ready), so the frame is what
// a short game really looks like and the same seed always gives the same frame.
import { CROPS, DAY_SECONDS, STEP } from './config.js';
import { canPlant, stageOf } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_DAYS = 11;
const SAMPLE = STEP;

/** The best crop to plant now: the plantable crop with the best coins per day, preferring the season's favourite. */
function bestCrop(state) {
  let best = -1;
  let bestValue = -1;
  for (let i = 0; i < CROPS.length; i += 1) {
    if (!canPlant(i, state.season)) continue;
    const value = CROPS[i].value / CROPS[i].growDays;
    const scored = CROPS[i].bestSeason === state.season ? value * 1.5 : value;
    if (scored > bestValue) {
      bestValue = scored;
      best = i;
    }
  }
  return best;
}

/** One day of autopilot: harvest the ready, plant the empty, water it all, then wait the day out. */
function autopilotDay(world) {
  const state = world.state;
  for (let i = 0; i < state.plots.length; i += 1) {
    const plot = state.plots[i];
    if (plot.weed) world.pullWeed(i);
    if (plot.crop && stageOf(plot) >= 5) world.harvest(i);
  }
  // Stock up on the season's best seed before planting, so the beds never
  // stand empty for want of a seed the harvests already paid for.
  const crop = bestCrop(state);
  if (crop >= 0) {
    while (state.seeds[crop] < 6 && state.coins >= CROPS[crop].seedCost) world.buySeed(crop);
  }
  for (let i = 0; i < state.plots.length; i += 1) {
    const plot = state.plots[i];
    if (!plot.crop && !plot.weed && crop >= 0 && state.seeds[crop] > 0) {
      state.selected = crop;
      world.plant(i);
    }
  }
  for (let i = 0; i < state.plots.length; i += 1) world.water(i);
  // Step until the day rolls over.
  const day = state.day;
  let guard = 0;
  while (state.day === day && !state.gameOver && guard < DAY_SECONDS / SAMPLE + 10) {
    world.step(SAMPLE);
    guard += 1;
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    world.demoGarden();
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const days = name === 'end' ? 40 : PLAY_DAYS;
  for (let d = 0; d < days; d += 1) {
    if (world.state.gameOver) break;
    autopilotDay(world);
  }
  if (name === 'end') {
    // A last harvest sweep before the festival, so the final frame shows the year's work.
    for (let i = 0; i < world.state.plots.length; i += 1) {
      if (world.state.plots[i].crop && stageOf(world.state.plots[i]) >= 5) world.harvest(i);
    }
    return { screen: SCREEN_OVER, best: world.state.earned };
  }
  // Mid-day in the play scene: water the beds once more so the can's work shows.
  for (let i = 0; i < world.state.plots.length; i += 1) world.water(i);
  for (let i = 0; i < (DAY_SECONDS * 0.4) / STEP; i += 1) world.step(STEP);
  return { screen: SCREEN_PLAY, best: world.state.earned };
}
