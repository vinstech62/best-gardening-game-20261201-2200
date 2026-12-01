// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Every plant is drawn from canvas shapes (no external
// art), each crop recognisable at every growth stage, and the watering can the
// player holds follows the mouse. Text that holds a number is rebuilt only when
// the number changes, so a frame allocates nothing.
import {
  BEDS, CROPS, DAY_SECONDS, DAYS_PER_SEASON, FIELD, FONT, PALETTE,
  PLOT_GAP, PLOT_PAD, SEASONS, TOTAL_DAYS,
} from './config.js';
import { stageOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TOP_BAR = { x: 0, y: 0, w: 1280, h: 68 };
const END_DAY_RECT = { x: 1096, y: 12, w: 118, h: 44 };
const MUTE_RECT = { x: 1224, y: 12, w: 32, h: 44 };
const SEED_BAR_Y = 608;
const SEED_CARD = { w: 290, h: 96, gap: 12, x0: 28 };
const STAGE_SCALE = [0, 0.3, 0.5, 0.72, 0.9, 1];

/** Festival grade for the final harvest, by coins earned over the year. */
function gradeFor(earned) {
  if (earned >= 2500) return 'S';
  if (earned >= 1800) return 'A';
  if (earned >= 1200) return 'B';
  if (earned >= 600) return 'C';
  return 'D';
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function seedCardRect(index) {
  return {
    x: SEED_CARD.x0 + index * (SEED_CARD.w + SEED_CARD.gap),
    y: SEED_BAR_Y,
    w: SEED_CARD.w,
    h: SEED_CARD.h,
  };
}

/** What a click at logical (x, y) hits: a plot, a seed card, the End Day or mute button. */
export function hitTest(state, x, y) {
  if (x >= END_DAY_RECT.x && x < END_DAY_RECT.x + END_DAY_RECT.w && y >= END_DAY_RECT.y && y < END_DAY_RECT.y + END_DAY_RECT.h) {
    return { kind: 'endDay', index: -1 };
  }
  if (x >= MUTE_RECT.x && x < MUTE_RECT.x + MUTE_RECT.w && y >= MUTE_RECT.y && y < MUTE_RECT.y + MUTE_RECT.h) {
    return { kind: 'mute', index: -1 };
  }
  for (let i = 0; i < CROPS.length; i += 1) {
    const r = seedCardRect(i);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return { kind: 'seed', index: i };
  }
  for (let i = 0; i < state.plots.length; i += 1) {
    const r = state.plots[i].rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return { kind: 'plot', index: i };
  }
  return { kind: 'none', index: -1 };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let time = 0;
  let pourAge = 99;
  const coinsLabel = cachedLabel('');
  const dayLabel = cachedLabel('Day ');
  const bestLabel = cachedLabel('Best harvest ');
  const finalLabel = cachedLabel('Coins earned ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function leaf(x, y, len, angle, color) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(0, -len / 2, len * 0.32, len / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  /** One crop, drawn at (cx, baseY) with a size scale for its growth stage. */
  function drawCrop(type, stage, cx, baseY, s) {
    const crop = CROPS[type];
    if (stage === 1) {
      circle(cx - 6, baseY - 3, 2.5, '#e8d8a0');
      circle(cx + 5, baseY - 4, 2.5, '#e8d8a0');
      circle(cx, baseY - 2, 2.5, '#d8c080');
      return;
    }
    const size = 34 * s;
    if (type === 0) {
      // Lettuce: a leafy ball that fattens as it grows.
      circle(cx, baseY - size * 0.55, size * 0.62, crop.dark);
      circle(cx - size * 0.3, baseY - size * 0.4, size * 0.45, crop.leaf);
      circle(cx + size * 0.3, baseY - size * 0.4, size * 0.45, crop.leaf);
      circle(cx, baseY - size * 0.62, size * 0.5, crop.fruit);
      leaf(cx - size * 0.4, baseY - size * 0.7, size * 0.5, -0.7, crop.leaf);
      leaf(cx + size * 0.4, baseY - size * 0.7, size * 0.5, 0.7, crop.leaf);
    } else if (type === 1) {
      // Tomato: a vine with red fruit that multiplies as it matures.
      context.strokeStyle = crop.dark;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(cx, baseY);
      context.quadraticCurveTo(cx - size * 0.3, baseY - size * 0.7, cx - size * 0.15, baseY - size * 1.05);
      context.moveTo(cx, baseY);
      context.quadraticCurveTo(cx + size * 0.35, baseY - size * 0.6, cx + size * 0.2, baseY - size * 1.0);
      context.stroke();
      leaf(cx - size * 0.2, baseY - size * 0.6, size * 0.55, -0.6, crop.leaf);
      leaf(cx + size * 0.25, baseY - size * 0.55, size * 0.55, 0.6, crop.leaf);
      const fruits = stage >= 5 ? 4 : stage >= 4 ? 3 : stage >= 3 ? 1 : 0;
      const spots = [[-0.28, -0.85], [0.3, -0.8], [0.05, -0.55], [-0.05, -1.0]];
      for (let i = 0; i < fruits; i += 1) {
        circle(cx + spots[i][0] * size, baseY + spots[i][1] * size, size * (stage >= 5 ? 0.26 : 0.18), crop.fruit);
      }
    } else if (type === 2) {
      // Pumpkin: one big ribbed orange fruit, swelling with the stage.
      leaf(cx - size * 0.5, baseY - size * 0.5, size * 0.6, -0.9, crop.leaf);
      leaf(cx + size * 0.5, baseY - size * 0.45, size * 0.6, 0.9, crop.leaf);
      context.fillStyle = crop.fruit;
      context.beginPath();
      context.ellipse(cx, baseY - size * 0.32, size * 0.62, size * (stage >= 5 ? 0.5 : 0.38), 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = crop.dark;
      context.lineWidth = 2;
      for (const off of [-0.3, 0, 0.3]) {
        context.beginPath();
        context.ellipse(cx + off * size, baseY - size * 0.32, size * 0.14, size * (stage >= 5 ? 0.48 : 0.36), 0, 0, Math.PI * 2);
        context.stroke();
      }
      context.strokeStyle = crop.dark;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(cx, baseY - size * 0.8);
      context.quadraticCurveTo(cx + 4, baseY - size * 1.0, cx + 10, baseY - size * 1.02);
      context.stroke();
    } else {
      // Frost Berry: a frosty blue bush dotted with purple berries.
      circle(cx - size * 0.3, baseY - size * 0.35, size * 0.5, crop.leaf);
      circle(cx + size * 0.3, baseY - size * 0.35, size * 0.5, crop.leaf);
      circle(cx, baseY - size * 0.55, size * 0.55, crop.dark);
      circle(cx - size * 0.15, baseY - size * 0.75, size * 0.3, '#cfe4ff');
      const berries = stage >= 5 ? 5 : stage >= 4 ? 3 : stage >= 3 ? 2 : 0;
      const spots = [[-0.35, -0.5], [0.35, -0.45], [0, -0.3], [-0.15, -0.7], [0.2, -0.68]];
      for (let i = 0; i < berries; i += 1) {
        circle(cx + spots[i][0] * size, baseY + spots[i][1] * size, size * 0.2, crop.fruit);
      }
    }
  }

  function drawPlot(plot, hover) {
    const r = plot.rect;
    const wet = plot.moisture / 100;
    const soil = wet > 0.55 ? PALETTE.soilWet : PALETTE.soilDry;
    context.fillStyle = soil;
    roundRect(context, r.x, r.y, r.w, r.h, 10);
    context.fill();
    context.strokeStyle = PALETTE.soilLine;
    context.lineWidth = 2;
    for (let i = 1; i <= 3; i += 1) {
      const y = r.y + (r.h * i) / 4;
      context.beginPath();
      context.moveTo(r.x + 10, y);
      context.lineTo(r.x + r.w - 10, y);
      context.stroke();
    }
    if (plot.moisture > 80) {
      context.fillStyle = 'rgba(74, 168, 224, 0.55)';
      for (const [dx, dy] of [[0.2, 0.25], [0.5, 0.2], [0.78, 0.28]]) {
        context.beginPath();
        context.ellipse(r.x + r.w * dx, r.y + r.h * dy, 4, 6, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (plot.crop) {
      const stage = stageOf(plot);
      const cx = r.x + r.w / 2;
      const baseY = r.y + r.h * 0.86;
      drawCrop(plot.crop.type, stage, cx, baseY, STAGE_SCALE[stage]);
      if (stage >= 1 && stage < 5) {
        const bw = 64;
        const bx = cx - bw / 2;
        const by = r.y + r.h - 12;
        context.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(context, bx, by, bw, 6, 3);
        context.fill();
        context.fillStyle = '#8fe36a';
        roundRect(context, bx, by, bw * plot.crop.progress, 6, 3);
        context.fill();
      }
      if (stage === 5) {
        const tw = Math.sin(time * 5) * 0.3;
        context.save();
        context.translate(cx + 34, r.y + 16);
        context.rotate(tw);
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i * Math.PI) / 4;
          const rad = i % 2 === 0 ? 11 : 5;
          context.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        context.closePath();
        context.fill();
        context.restore();
        circle(cx + 40, r.y + 30, 11, '#fff8e7');
        text('!', cx + 40, r.y + 38, 18, '#e23b2e', 'center', true);
      }
    }
    if (plot.weed) {
      context.strokeStyle = '#5a7a3a';
      context.lineWidth = 3;
      const wx = r.x + 26;
      const wy = r.y + r.h - 14;
      for (const [dx, h] of [[-8, 26], [0, 34], [8, 26], [14, 20]]) {
        context.beginPath();
        context.moveTo(wx + dx, wy);
        context.quadraticCurveTo(wx + dx + 3, wy - h, wx + dx + 8, wy - h - 4);
        context.stroke();
      }
      text('weed!', r.x + 10, r.y + 20, 13, '#d8e8c8', 'left', true);
    }
    if (hover) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      roundRect(context, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 12);
      context.stroke();
    }
  }

  function drawSeasonCalendar(state) {
    const x0 = 782;
    const y0 = 10;
    const w = 72;
    const gap = 6;
    for (let s = 0; s < 4; s += 1) {
      const x = x0 + s * (w + gap);
      const current = s === state.season;
      context.fillStyle = current ? SEASONS[s].accent : 'rgba(255,248,231,0.16)';
      roundRect(context, x, y0, w, 48, 8);
      context.fill();
      if (current) {
        context.strokeStyle = '#fff8e7';
        context.lineWidth = 2;
        roundRect(context, x, y0, w, 48, 8);
        context.stroke();
      }
      text(SEASONS[s].short, x + w / 2, y0 + 20, 15, current ? '#2e2118' : '#fff8e7', 'center', true);
      const daysDone = s < state.season ? DAYS_PER_SEASON : s === state.season ? state.day - state.season * DAYS_PER_SEASON : 0;
      for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
        circle(x + 11 + d * 9, y0 + 36, 3, d < daysDone ? '#fff8e7' : 'rgba(255,248,231,0.35)');
      }
    }
  }

  function drawTopBar(state, muted) {
    context.fillStyle = PALETTE.panelDark;
    context.fillRect(TOP_BAR.x, TOP_BAR.y, TOP_BAR.w, TOP_BAR.h);
    leaf(46, 44, 22, -0.5, '#8fe36a');
    leaf(58, 44, 22, 0.5, '#5fbf3f');
    text('Sunnypatch Garden', 72, 41, 24, PALETTE.textLight, 'left', true);
    circle(398, 34, 13, PALETTE.gold);
    text('C', 398, 39, 16, '#7a5a00', 'center', true);
    text(coinsLabel(state.coins), 418, 42, 24, PALETTE.textLight, 'left', true);
    text('coins', 418 + context.measureText(coinsLabel(state.coins)).width + 8, 42, 16, '#cbb89a', 'left');
    text(dayLabel(state.day), 640, 34, 22, PALETTE.textLight, 'center', true);
    text(`/ ${TOTAL_DAYS}`, 640 + context.measureText(dayLabel(state.day)).width / 2 + 34, 34, 16, '#cbb89a', 'center');
    const barW = 150;
    context.fillStyle = 'rgba(255,248,231,0.25)';
    roundRect(context, 640 - barW / 2, 44, barW, 6, 3);
    context.fill();
    context.fillStyle = SEASONS[state.season].accent;
    roundRect(context, 640 - barW / 2, 44, barW * (state.dayTime / DAY_SECONDS), 6, 3);
    context.fill();
    drawSeasonCalendar(state);
    context.fillStyle = '#5fbf3f';
    roundRect(context, END_DAY_RECT.x, END_DAY_RECT.y, END_DAY_RECT.w, END_DAY_RECT.h, 8);
    context.fill();
    text('End Day (N)', END_DAY_RECT.x + END_DAY_RECT.w / 2, END_DAY_RECT.y + 29, 17, '#fff8e7', 'center', true);
    context.fillStyle = 'rgba(255,248,231,0.16)';
    roundRect(context, MUTE_RECT.x, MUTE_RECT.y, MUTE_RECT.w, MUTE_RECT.h, 8);
    context.fill();
    text(muted ? '✕' : '♪', MUTE_RECT.x + MUTE_RECT.w / 2, MUTE_RECT.y + 30, 20, PALETTE.textLight, 'center');
  }

  function drawSeedBar(state) {
    for (let i = 0; i < CROPS.length; i += 1) {
      const crop = CROPS[i];
      const r = seedCardRect(i);
      const selected = state.selected === i;
      const plantable = crop.plantSeasons.includes(state.season);
      context.fillStyle = selected ? '#fff3c4' : PALETTE.panel;
      roundRect(context, r.x, r.y, r.w, r.h, 12);
      context.fill();
      context.strokeStyle = selected ? PALETTE.gold : '#d8c8a8';
      context.lineWidth = selected ? 4 : 2;
      roundRect(context, r.x, r.y, r.w, r.h, 12);
      context.stroke();
      drawCrop(i, 4, r.x + 44, r.y + 78, 0.62);
      text(`${i + 1}  ${crop.name}`, r.x + 82, r.y + 30, 20, PALETTE.text, 'left', true);
      if (state.seeds[i] === 0) text('B: buy', r.x + r.w - 14, r.y + 30, 15, '#b07d10', 'right', true);
      text(`Seeds: ${state.seeds[i]}   Cost: ${crop.seedCost} coins`, r.x + 82, r.y + 54, 15, PALETTE.muted, 'left');
      const best = SEASONS[crop.bestSeason].name;
      if (plantable) text(`Ready in ${crop.growDays}d  •  loves ${best}`, r.x + 82, r.y + 78, 14, PALETTE.muted, 'left');
      else text('Not this season', r.x + 82, r.y + 78, 14, '#c0392b', 'left', true);
    }
  }

  function drawToasts(state) {
    state.toasts.forEach((toast, i) => {
      const alpha = Math.max(0, 1 - Math.max(0, toast.age - 2.5));
      context.globalAlpha = alpha;
      const y = 600 - i * 28;
      const w = context.measureText(toast.text).width + 28;
      context.fillStyle = PALETTE.toast;
      roundRect(context, 640 - w / 2, y - 20, w, 26, 13);
      context.fill();
      text(toast.text, 640, y, 15, '#fff8e7', 'center');
      context.globalAlpha = 1;
    });
  }

  function drawRain(state) {
    if (state.rainTimer <= 0) return;
    context.strokeStyle = 'rgba(174, 205, 239, 0.7)';
    context.lineWidth = 2;
    for (let i = 0; i < 42; i += 1) {
      const x = ((i * 173 + time * 260) % 1340) - 30;
      const y = (i * 97 + time * 480) % 760 - 20;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 8, y + 22);
      context.stroke();
    }
  }

  /** The watering can in the player's hand, following the mouse; it pours when asked. */
  function drawCan(mouse) {
    if (!mouse.inside) return;
    const x = mouse.x;
    const y = mouse.y;
    context.save();
    context.translate(x, y);
    // Spout.
    context.strokeStyle = '#7a7a7a';
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(-14, -6);
    context.lineTo(-34, -20);
    context.stroke();
    circle(-36, -22, 6, '#9a9a9a');
    // Body.
    context.fillStyle = '#e2574c';
    roundRect(context, -22, -16, 44, 34, 8);
    context.fill();
    context.fillStyle = '#c74338';
    roundRect(context, -22, 6, 44, 12, 6);
    context.fill();
    // Handle.
    context.strokeStyle = '#7a7a7a';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(24, 2, 12, -Math.PI / 2, Math.PI / 2);
    context.stroke();
    if (pourAge < 0.5) {
      context.fillStyle = '#4aa8e0';
      for (let i = 0; i < 5; i += 1) {
        const drop = (pourAge * 220 + i * 26) % 90;
        circle(-36 - i * 3, -18 + drop, 3.2, '#4aa8e0');
      }
    }
    context.restore();
  }

  function drawField(state, mouse, hoverPlot) {
    const season = SEASONS[state.season];
    context.fillStyle = season.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    circle(1150, 60, 34, '#fff3b0');
    context.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[220, 40, 1], [520, 28, 0.8], [900, 34, 0.9]]) {
      circle(cx, cy, 18 * s, 'rgba(255,255,255,0.85)');
      circle(cx + 20 * s, cy + 4, 14 * s, 'rgba(255,255,255,0.85)');
      circle(cx - 20 * s, cy + 4, 14 * s, 'rgba(255,255,255,0.85)');
    }
    context.fillStyle = season.grass;
    context.fillRect(0, TOP_BAR.h, FIELD.width, FIELD.height - TOP_BAR.h);
    context.fillStyle = season.grassDark;
    for (let i = 0; i < 24; i += 1) {
      const gx = (i * 97) % 1280;
      const gy = 700 - ((i * 53) % 40);
      context.beginPath();
      context.moveTo(gx, gy);
      context.lineTo(gx + 4, gy - 9);
      context.lineTo(gx + 8, gy);
      context.fill();
    }
    for (let b = 0; b < 4; b += 1) {
      const bed = BEDS[b];
      context.fillStyle = PALETTE.wood;
      roundRect(context, bed.x - 6, bed.y - 6, bed.w + 12, bed.h + 12, 12);
      context.fill();
      context.fillStyle = PALETTE.woodDark;
      roundRect(context, bed.x - 6, bed.y - 6, bed.w + 12, 10, 6);
      context.fill();
    }
    for (let i = 0; i < state.plots.length; i += 1) {
      drawPlot(state.plots[i], hoverPlot === i);
    }
    drawRain(state);
  }

  function drawPanel(title, lines, prompt, best) {
    const width = 780;
    const height = 150 + lines.length * 34 + 84;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 30, 20, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, width, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 4;
    roundRect(context, x, y, width, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 52, PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 34, 21, PALETTE.muted, 'center');
    }
    if (best !== null) text(bestLabel(best), FIELD.width / 2, y + height - 74, 20, '#b07d10', 'center', true);
    text(prompt, FIELD.width / 2, y + height - 36, 22, '#2f7a2c', 'center', true);
  }

  const TITLE_LINES = [
    'Plant seeds, water the beds, harvest at the perfect moment.',
    'Each crop loves a different season — plant what the season rewards.',
    'Click a plot to plant, water or harvest. Keys 1-4 pick a seed, B buys one,',
    'N ends the day. Rain waters everything; pull weeds before they slow a crop.',
    '28 days, 4 seasons — the Harvest Festival judges your year.',
  ];

  /** Paint one frame: the field, the HUD on every screen, then a panel for the screen the game is on. */
  function draw(state, screen, best, dt, mouse, muted) {
    time += dt;
    pourAge += dt;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    let hoverPlot = -1;
    if (screen === SCREEN_PLAY && mouse.inside) {
      const hit = hitTest(state, mouse.x, mouse.y);
      if (hit.kind === 'plot') hoverPlot = hit.index;
    }
    drawField(state, mouse, hoverPlot);
    if (screen === SCREEN_TITLE) {
      drawPanel('Sunnypatch Garden', TITLE_LINES, 'Press Space or click to start', best);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The garden waits for you.'], 'Press P to keep gardening', null);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `Festival grade: ${gradeFor(state.earned)}   •   Coins earned: ${state.earned}`,
        `Harvested: ${CROPS.map((c, i) => `${c.name} ${state.harvested[i]}`).join('  •  ')}`,
        `Planted ${state.stats.planted}  •  Watered ${state.stats.watered}  •  Weeds pulled ${state.stats.weedsPulled}`,
        `Coins in hand: ${state.coins}`,
      ];
      const height = 150 + lines.length * 34 + 84;
      const width = 780;
      const x = (FIELD.width - width) / 2;
      const y = (FIELD.height - height) / 2;
      context.fillStyle = 'rgba(20, 30, 20, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.fillStyle = PALETTE.panel;
      roundRect(context, x, y, width, height, 18);
      context.fill();
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 4;
      roundRect(context, x, y, width, height, 18);
      context.stroke();
      text('Harvest Festival!', FIELD.width / 2, y + 76, 52, PALETTE.text, 'center', true);
      for (let i = 0; i < lines.length; i += 1) {
        text(lines[i], FIELD.width / 2, y + 128 + i * 34, 21, PALETTE.muted, 'center');
      }
      text(finalLabel(state.earned), FIELD.width / 2, y + height - 74, 20, '#b07d10', 'center', true);
      text('Press Space or click to plant again', FIELD.width / 2, y + height - 36, 22, '#2f7a2c', 'center', true);
    }
    // The HUD stays bright above the panel's dimming: the panels never cover it.
    drawTopBar(state, muted);
    drawSeedBar(state);
    drawToasts(state);
    if (screen !== SCREEN_PAUSED) drawCan(mouse);
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    toLogical,
    pour() {
      pourAge = 0;
    },
  };
}
