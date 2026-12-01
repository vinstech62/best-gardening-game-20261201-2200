// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and the harvest festival (game over). Clicks do the context action on a plot
// (pull a weed, plant, water, harvest); keys 1-4 pick a seed, B buys one, N ends
// the day, P pauses, M mutes.
//
// ?seed=N fixes the garden's rain and weeds. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUY, EVENT_DAY, EVENT_ERROR, EVENT_HARVEST, EVENT_OVER, EVENT_PLANT, EVENT_RAIN, EVENT_SEASON, EVENT_WATER, EVENT_WEED, stageOf } from './world.js';
import { ACTION_BUY, ACTION_CONFIRM, ACTION_END_DAY, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, hitTest, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best harvest then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    // The can rests over a bed the panel does not cover (over a plot mid-play).
    const overPlot = scene.screen === SCREEN_PLAY;
    renderer.draw(world.state, scene.screen, scene.best, STEP, { x: overPlot ? 700 : 1150, y: overPlot ? 300 : 200, inside: true }, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each harvest.
  function announce(message) {
    status.textContent = message;
  }

  function playEvents(events) {
    if (events & EVENT_PLANT) sound.plant();
    if (events & EVENT_WATER) sound.water();
    if (events & EVENT_HARVEST) {
      sound.harvest();
      sound.coin();
    }
    if (events & EVENT_BUY) sound.buy();
    if (events & EVENT_WEED) sound.weed();
    if (events & EVENT_RAIN) sound.rain();
    if (events & EVENT_SEASON) sound.season();
    if (events & EVENT_DAY) sound.dayEnd();
    if (events & EVENT_ERROR) sound.error();
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    announce('Playing. Plant seeds, water the beds, harvest when ready.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.earned > best) {
      best = world.state.earned;
      saveBest(best);
    }
    sound.season();
    announce(`Harvest Festival! Grade ${world.grade()}. Coins earned ${world.state.earned}. Best ${best}.`);
  }

  /** The context action for a clicked plot: weed, harvest, plant or water. */
  function actOnPlot(index) {
    const plot = world.state.plots[index];
    let events = 0;
    if (plot.weed) {
      events = world.pullWeed(index);
    } else if (plot.crop && stageOf(plot) >= 5) {
      events = world.harvest(index);
    } else if (!plot.crop) {
      events = world.plant(index);
      playEvents(events);
      return;
    } else {
      events = world.water(index);
      renderer.pour();
    }
    playEvents(events);
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      sound.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
        return;
      }
      if (screen !== SCREEN_PLAY) return;
      const hit = hitTest(world.state, click.x, click.y);
      if (hit.kind === 'plot') actOnPlot(hit.index);
      else if (hit.kind === 'seed') {
        world.state.selected = hit.index;
        sound.click();
      } else if (hit.kind === 'endDay') {
        playEvents(world.endDay());
        if (world.state.gameOver) endGame();
      } else if (hit.kind === 'mute') {
        muted = sound.toggleMute();
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const select = input.takeSelect();
    if (select >= 0 && screen === SCREEN_PLAY) {
      world.state.selected = select;
      sound.click();
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_MUTE) muted = sound.toggleMute();
    if (actions & ACTION_BUY) playEvents(world.buySeed(world.state.selected));
    if (actions & ACTION_END_DAY) {
      const events = world.endDay();
      playEvents(events);
      if (events & EVENT_OVER) endGame();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP);
      return;
    }
    const events = world.step(STEP);
    playEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, STEP, input.mouse, muted);
  }

  // Leaving the tab pauses a running game rather than letting a day pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The title screen's backdrop is a garden mid-season, not an empty field.
  world.demoGarden();
  announce('Sunnypatch Garden. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
