'use strict';

const el = id => document.getElementById(id);
const field = el('field'), chart = el('history');
const surface = document.createElement('canvas');
const raster = document.createElement('canvas');
const ink = '#112742', blue = '#006dca', amber = '#fa8738';
const limit = 2000;
const unitHint = el('unitInfo').textContent;
let kind = 'moons', model, data, extent, records, running = false;
let cursor = null, unit = null, lastTime = 0, frameId;

function fit(canvas, width, height) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / height);
  return ctx;
}

function line(ctx, x, y, x2, y2) {
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
}

function mark(ctx, x, y, label, held, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  if (label) {
    ctx.rotate(Math.PI / 4);
    ctx.rect(-size * 0.9, -size * 0.9, size * 1.8, size * 1.8);
  } else ctx.arc(0, 0, size, 0, 2 * Math.PI);
  ctx.fillStyle = held ? 'white' : (label ? amber : blue);
  ctx.fill();
  ctx.strokeStyle = held ? (label ? '#c35508' : blue) : ink;
  ctx.lineWidth = held ? 2 : 0.95;
  ctx.stroke();
  ctx.restore();
}

function paint(pixels, i, p) {
  const color = p < 0.5 ? [123,188,242] : [255,183,119];
  const t = Math.abs(2 * p - 1);
  pixels[i] = 247 + (color[0] - 247) * t;
  pixels[i + 1] = 249 + (color[1] - 249) * t;
  pixels[i + 2] = 251 + (color[2] - 251) * t;
  pixels[i + 3] = 255;
}

// Interpolate crossings along cell edges rather than tracing pixel staircases.
function contours(ctx, values, cols, rows, w, h) {
  for (const level of [.02, .1, .25, .5, .75, .9, .98]) {
    ctx.beginPath();
    for (let y = 0; y < rows - 1; y++) {
      for (let x = 0; x < cols - 1; x++) {
        const i = y * cols + x;
        const a = values[i], b = values[i+1], c = values[i+cols+1], d = values[i+cols];
        if (Math.min(a,b,c,d) > level || Math.max(a,b,c,d) < level) continue;
        const points = [];
        if ((a < level) !== (b < level)) points.push([x+(level-a)/(b-a), y]);
        if ((b < level) !== (c < level)) points.push([x+1, y+(level-b)/(c-b)]);
        if ((d < level) !== (c < level)) points.push([x+(level-d)/(c-d), y+1]);
        if ((a < level) !== (d < level)) points.push([x, y+(level-a)/(d-a)]);
        for (let j = 0; j < points.length; j += 2) {
          const [u,v] = points[j], [s,t] = points[j+1];
          line(ctx, u*w/(cols-1), v*h/(rows-1), s*w/(cols-1), t*h/(rows-1));
        }
      }
    }
    ctx.strokeStyle = level === .5 ? ink : '#11274238';
    ctx.lineWidth = level === .5 ? 2.5 : 1;
    ctx.stroke();
  }
}

function coordinates(u, v) {
  return [(2*u-1)*extent, (1-2*v)*extent/1.32];
}

function drawField() {
  const w = field.clientWidth, h = field.clientHeight;
  const ctx = fit(surface, w, h);
  const cols = raster.width = 151, rows = raster.height = 115;
  const low = raster.getContext('2d');
  const image = low.createImageData(cols, rows);
  const values = new Float64Array(cols * rows);
  for (let i = 0; i < values.length; i++) {
    const [x,y] = coordinates((i % cols)/(cols-1), Math.floor(i/cols)/(rows-1));
    values[i] = model.predict(x,y);
    paint(image.data, i * 4, values[i]);
  }
  low.putImageData(image, 0, 0);
  ctx.drawImage(raster, .5, .5, cols-1, rows-1, 0, 0, w, h);
  const xPx = x => w * (1 + x / extent) / 2;
  const yPx = y => h * (1 - y * 1.32 / extent) / 2;
  ctx.font = '11px Consolas, monospace';
  ctx.fillStyle = '#112742aa';
  for (let v = -Math.floor(extent); v <= extent; v += 0.5) {
    ctx.beginPath();
    line(ctx, xPx(v), 0, xPx(v), h);
    line(ctx, 0, yPx(v), w, yPx(v));
    ctx.strokeStyle = v === 0 ? '#11274245' : '#11274218';
    ctx.stroke();
    if (Number.isInteger(v)) {
      if (xPx(v) > 15 && xPx(v) < w-20) ctx.fillText(v, xPx(v)+3, h-8);
      if (yPx(v) > 14 && yPx(v) < h-18) ctx.fillText(v, 7, yPx(v)-4);
    }
  }
  contours(ctx, values, cols, rows, w, h);
  for (const split of el('test').checked ? ['train','test'] : ['train']) {
    for (const p of data[split]) mark(ctx, xPx(p.x), yPx(p.y), p.label, split === 'test', Math.min(5, w / 85));
  }
  field.width = surface.width;
  field.height = surface.height;
  probe();
}

function probe() {
  const ctx = field.getContext('2d');
  ctx.drawImage(surface, 0, 0);
  el('probe').hidden = !cursor;
  if (!cursor) return;
  const [u,v] = cursor, [x,y] = coordinates(u,v);
  const w = field.width, h = field.height;
  ctx.beginPath();
  line(ctx, u*w, 0, u*w, h);
  line(ctx, 0, v*h, w, v*h);
  ctx.strokeStyle = ink;
  ctx.setLineDash([6,5]);
  ctx.stroke();
  el('probe').textContent = `(${x.toFixed(2)}, ${y.toFixed(2)})  P(1) = ${(100*model.predict(x,y)).toFixed(1)}%`;
  el('probe').style.top = v < .25 ? 'auto' : '8px';
  el('probe').style.bottom = v < .25 ? '8px' : 'auto';
}

function drawChart() {
  const w = chart.clientWidth, h = chart.clientHeight;
  const ctx = fit(chart, w, h);
  const peak = Math.ceil(records.reduce((m,r) => Math.max(m,r.train.loss,r.test.loss),0) * 10) / 10;
  const right = Math.max(10, model.epoch);
  const X = n => 33 + (w - 50) * n / right;
  const Y = loss => 10 + (h - 33) * (1 - loss / peak);
  ctx.font = '11px Consolas, monospace';
  ctx.fillStyle = '#52677d';
  ctx.strokeStyle = '#d7e1ec';
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    const y = peak * i / 4;
    line(ctx, X(0), Y(y), X(right), Y(y));
    ctx.fillText(y.toFixed(2), 0, Y(y)+4);
  }
  ctx.stroke();
  ctx.textAlign = 'center';
  for (const n of [0, Math.round(right/2), right]) ctx.fillText(n, X(n), h-4);
  for (const split of ['train','test']) {
    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = split === 'train' ? ink : blue;
    if (split === 'test') ctx.setLineDash([5,3]);
    records.forEach((r,i) => ctx.lineTo(X(i),Y(r[split].loss)));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(model.epoch),Y(records[model.epoch][split].loss),3,0,2*Math.PI);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  }
}

function drawUnits() {
  [...el('units').children].forEach((tile,i) => {
    const ctx = tile.getContext('2d'), img = ctx.createImageData(48,48);
    for (let j = 0; j < 48*48; j++) {
      const [x,y] = coordinates((j%48)/47, Math.floor(j/48)/47);
      paint(img.data, 4*j, (1 + model.activation(x,y,i))/2);
    }
    ctx.putImageData(img,0,0);
  });
  el('unitInfo').textContent = unit === null ? unitHint : `Unit ${unit+1} · Output weight ${model.weights[4*unit+3].toFixed(3)}. Blue is negative activation; orange is positive.`;
}

function render() {
  el('epoch').textContent = model.epoch;
  for (const split of ['train','test']) {
    const score = records[model.epoch][split];
    el(split+'Loss').textContent = score.loss.toFixed(4);
    el(split+'Acc').textContent = (100 * score.accuracy).toFixed(1)+'%';
  }
  drawField();
  drawChart();
  drawUnits();
}

function record() {
  records.push({ train:model.evaluate(data.train), test:model.evaluate(data.test) });
}

function advance() {
  model.step(data.train, Number(el('rate').value));
  record();
}

function playback(on) {
  running = on && model.epoch < limit;
  cancelAnimationFrame(frameId);
  if (running) frameId = requestAnimationFrame(frame);
  el('state').textContent = running ? 'Training' : model.epoch === limit ? 'Complete' : 'Paused';
  el('play').querySelector('span').textContent = running ? 'Pause' : 'Play';
  for (const id of ['state','play']) el(id).classList.toggle('running',running);
  el('play').disabled = el('step').disabled = model.epoch === limit;
  el('hint').textContent = model.epoch === limit ? 'Reached 2,000 epochs. Reset to repeat this run.' : 'Move over the map or tap to inspect a prediction. Hollow points are held out of training.';
}

function reset(warm = false) {
  const seed = Number(el('seed').value);
  data = Neural.dataset(kind, seed, Number(el('noise').value), Number(el('split').value)/100);
  model = new Neural.Network(Number(el('width').value), seed);
  unit = cursor = null;
  extent = Math.max(1.92, ...[...data.train,...data.test].map(p => Math.max(Math.abs(p.x),1.32*Math.abs(p.y))+.18));
  records = [];
  record();
  const intro = el('hint').textContent;
  if (warm) for (let i=0; i<160; i++) advance();
  playback(false);
  if (warm) el('hint').textContent = intro;
  for (const split of ['train','test']) el(split+'Count').textContent = 'n='+data[split].length;
  el('params').textContent = model.weights.length+' params';
  el('units').replaceChildren();
  for (let i=0; i<model.width; i++) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 48;
    tile.tabIndex = 0;
    tile.setAttribute('aria-label',`Hidden unit ${i+1}`);
    tile.onpointerenter = tile.onfocus = () => { unit = i; drawUnits(); };
    tile.onpointerleave = tile.onblur = () => { unit = null; drawUnits(); };
    el('units').append(tile);
  }
  render();
}

for (const button of document.querySelectorAll('[data-kind]')) {
  const ctx = button.querySelector('canvas').getContext('2d');
  const preview = Neural.dataset(button.dataset.kind,42,.025,.25);
  for (const p of preview.test) mark(ctx,60+p.x*29,42-p.y*29,p.label,false,3);
  button.onclick = () => {
    document.querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');
    kind = button.dataset.kind;
    reset();
  };
}

for (const input of document.querySelectorAll('[type=range]')) {
  function display() {
    const val = Number(input.value);
    document.querySelector(`output[for=${input.id}]`).value = ({noise:val.toFixed(2), rate:val.toFixed(3), split:val+'%', width:val})[input.id];
  }
  display();
  input.oninput = () => { display(); if (input.id !== 'rate') reset(); };
}
el('seed').onchange = () => {
  el('seed').value = Math.max(0, Math.min(999999, Math.round(Number(el('seed').value))));
  reset();
};
el('shuffle').onclick = () => { el('seed').value = Math.floor(Math.random()*1000000); reset(); };
el('guide').onclick = () => { if (running) playback(false); el('help').showModal(); };
el('test').onchange = drawField;
el('play').onclick = () => playback(!running);
el('step').onclick = () => { advance(); playback(false); render(); };
el('reset').onclick = () => reset();
field.onpointermove = field.onpointerdown = e => {
  cursor = [e.offsetX / field.clientWidth, e.offsetY / field.clientHeight];
  probe();
};
field.onpointerleave = e => { if (e.pointerType !== 'touch') { cursor = null; probe(); } };
field.onblur = () => { cursor = null; probe(); };
field.onkeydown = e => {
  if (e.key === 'Escape') cursor = null;
  else {
    const delta = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if (!delta) return;
    e.preventDefault();
    cursor = (cursor || [.5,.5]).map((v,i) => Math.min(1, Math.max(0,v+.025*delta[i])));
  }
  probe();
};

function frame(now) {
  if (running && now - lastTime >= 50) {
    lastTime = now;
    advance();
    if (model.epoch === limit) playback(false);
    render();
  }
  if (running) frameId = requestAnimationFrame(frame);
}
reset(true);
window.addEventListener('resize',render);
