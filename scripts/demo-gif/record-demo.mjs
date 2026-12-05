// Graba el flujo demo de Mi Agenda (login → crear cita → vistas) y lo guarda como GIF.
// Uso: APP_URL=http://localhost:5199/ OUT=../../docs/media/demo-mi-agenda.gif node record-demo.mjs
// Requiere el frontend corriendo en modo demo (sin VITE_API_URL). Ver `just demo-gif`.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { chromium, devices } from 'playwright';
import { PNG } from 'pngjs';
import gifenc from 'gifenc';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const APP_URL = process.env.APP_URL ?? 'http://localhost:5199/';
const OUT = resolve(process.env.OUT ?? '../../docs/media/demo-mi-agenda.gif');
const FPS = 10;
const FINAL_HOLD_MS = 1500;

// Círculo Ciruela en cada toque para que se vea dónde se presiona.
const TAP_INDICATOR = `
  window.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '.__tap{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;' +
      'background:rgba(91,50,114,.35);border:2px solid rgba(91,50,114,.8);pointer-events:none;z-index:2147483647;' +
      'animation:__tap .55s ease-out forwards}@keyframes __tap{from{transform:scale(.4);opacity:1}to{transform:scale(1.3);opacity:0}}';
    document.head.appendChild(style);
  });
  window.addEventListener('pointerdown', (e) => {
    const dot = document.createElement('div');
    dot.className = '__tap';
    dot.style.left = e.clientX + 'px';
    dot.style.top = e.clientY + 'px';
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 600);
  }, true);
`;

async function runScenario(page) {
  const wait = (ms) => page.waitForTimeout(ms);
  const tap = async (locator, pause = 700) => {
    await locator.scrollIntoViewIfNeeded();
    await wait(250);
    await locator.tap();
    await wait(pause);
  };
  const type = async (locator, text, delay = 90) => {
    await tap(locator, 200);
    await locator.pressSequentially(text, { delay });
  };

  // 1. Entrar con la cuenta demo
  await wait(900);
  await type(page.locator('#auth-username'), 'demo', 110);
  await type(page.locator('#auth-pin'), '1234', 130);
  await wait(300);
  await tap(page.getByRole('button', { name: 'Entrar a mi agenda' }), 3400);

  // 2. Crear una cita nueva para hoy a las 11:30 a. m.
  await tap(page.getByRole('button', { name: 'Nueva cita' }).last(), 1000);
  await type(page.getByPlaceholder('Ej. Carla Ramírez'), 'Valentina Ríos', 85);
  await wait(600);
  await tap(page.getByRole('button', { name: /^Hoy/ }).first(), 900);
  await tap(page.getByRole('button', { name: '11:30 a. m.' }), 1000);
  const serviceChips = page.locator('button[aria-pressed]');
  await tap(serviceChips.nth(0), 600);
  await tap(serviceChips.nth(1), 900);
  await tap(page.getByRole('button', { name: 'Teléfono, duración y notas' }), 700);
  await type(page.getByPlaceholder('Ej. 300 456 7890'), '300 456 7890', 70);
  await wait(600);
  await tap(page.getByRole('button', { name: 'Guardar cita' }), 4800);

  // 3. Recorrer las vistas de la agenda y la lista de clientes
  await tap(page.getByRole('tab', { name: 'Semana' }), 2400);
  await tap(page.getByRole('tab', { name: 'Mes' }), 2400);
  await tap(page.getByRole('tab', { name: 'Día' }), 1500);
  await tap(page.getByRole('button', { name: 'Clientes' }).last(), 2500);
  await tap(page.getByRole('button', { name: 'Agenda' }).last(), 1500);
}

async function recordFrames() {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      ...devices['iPhone 13'],
      deviceScaleFactor: 1,
      locale: 'es-CO',
      timezoneId: 'America/Bogota',
    });
    await context.addInitScript(TAP_INDICATOR);
    const page = await context.newPage();

    // Datos demo limpios en cada grabación
    await page.goto(APP_URL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector('#auth-username');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200); // termina la animación de entrada

    const cdp = await context.newCDPSession(page);
    const frames = [];
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      frames.push({ t: metadata.timestamp, data });
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
    await runScenario(page);
    await cdp.send('Page.stopScreencast');
    return frames;
  } finally {
    await browser.close();
  }
}

// El screencast solo emite cuadros cuando cambia la pantalla: se remuestrea a FPS fijos.
function sampleAtFixedRate(frames) {
  const picks = [];
  let j = 0;
  const end = frames[frames.length - 1].t;
  for (let t = frames[0].t; t <= end; t += 1 / FPS) {
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    const last = picks[picks.length - 1];
    if (last && last.index === j) last.ticks++;
    else picks.push({ index: j, ticks: 1 });
  }
  return picks;
}

function encodeGif(frames) {
  const picks = sampleAtFixedRate(frames);
  const decode = ({ index }) => PNG.sync.read(Buffer.from(frames[index].data, 'base64'));
  const { width, height } = decode(picks[0]);

  // Paleta global (la app usa pocos colores) para evitar parpadeo y reducir peso.
  const step = Math.max(1, Math.ceil(picks.length / 24));
  const samples = picks.filter((_, i) => i % step === 0).map((pick) => decode(pick).data);
  const palette = quantize(new Uint8Array(Buffer.concat(samples)), 256, { format: 'rgb565' });

  const gif = GIFEncoder();
  const tickMs = Math.round(1000 / FPS);
  picks.forEach((pick, i) => {
    const png = decode(pick);
    const isLast = i === picks.length - 1;
    gif.writeFrame(applyPalette(png.data, palette, 'rgb565'), width, height, {
      palette,
      delay: picks[i].ticks * tickMs + (isLast ? FINAL_HOLD_MS : 0),
    });
  });
  gif.finish();
  return { bytes: gif.bytes(), width, height };
}

const frames = await recordFrames();
if (frames.length === 0) throw new Error('No se capturó ningún cuadro de la pantalla');
const { bytes, width, height } = encodeGif(frames);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, bytes);
process.stdout.write(`GIF guardado en ${OUT} (${width}x${height}, ${(bytes.length / 1048576).toFixed(2)} MB)\n`);
