import { paintCup } from './cups.mjs';

const serif = '"Songti SC", "Noto Serif CJK SC", SimSun, serif';

function wrap(ctx, value, width) {
  const lines = [''];
  for (const char of value) {
    const last = lines.length - 1;
    const next = lines[last] + char;
    if (lines[last] && ctx.measureText(next).width > width) lines.push(char);
    else lines[last] = next;
  }
  return lines;
}

export function makePoster({ title, question, date, faces, streak, description }) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(450, 475, 5, 450, 510, 710);
  light.addColorStop(0, '#72291e');
  light.addColorStop(1, '#27100f');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 900, 1200);
  ctx.strokeStyle = '#b9855c';
  ctx.lineWidth = 2;
  ctx.strokeRect(34, 34, 832, 1132);
  ctx.strokeStyle = '#9c604754';
  ctx.strokeRect(45, 45, 810, 1110);
  ctx.textAlign = 'center';

  function line(text, y, size, color = '#f4dab0', weight = 600) {
    ctx.font = weight + ' ' + size + 'px ' + serif;
    ctx.fillStyle = color;
    ctx.fillText(text, 450, y);
  }

  line('云 上 问 杯', 137, 36);
  for (const radius of [176, 188, 211]) {
    ctx.beginPath();
    ctx.arc(450, 387, radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const angle = i * 2.4;
    const r = 151 + (i * 15 % 97);
    ctx.fillStyle = '#e3a36a80';
    ctx.fillRect(450 + Math.cos(angle) * r, 387 + Math.sin(angle) * r, 3, 3);
  }
  faces.forEach((flat, i) => paintCup(ctx, i ? 563 : 338, i ? 411 : 359, 107, {
    turn: i ? .37 : -.37, tilt: .2, flip: flat ? 0 : Math.PI
  }));
  line(title, 673, 108, '#ffd8a2', 800);
  line(description, 733, 26);
  if (streak >= 3) line('达成三连圣筊' + (streak > 3 ? ' · 连续 ' + streak + ' 次' : ''), 788, 26, '#ffbd89');
  ctx.font = '500 32px ' + serif;
  wrap(ctx, question || '心中所问', 680).forEach((part, i) => line(part, 875 + i * 47, 32, '#f5e6cb', 500));
  line(date, 1037, 26);
  line('赛博掷筊 · 民俗文化互动', 1117, 24);
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
