import './style.css';
import { World } from './core/world';
import { FixedClock } from './core/clock';
import { FIXTURE_SEED, scriptedCommand } from './core/fixture';
import { Battlefield } from './render/battlefield';
import type { Tier } from './render/quality';
import { Input } from './input/actions';
import { Benchmark } from './app/benchmark';

function el<T extends HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing element ' + id);
  return node as T;
}
const canvas = el<HTMLCanvasElement>('battle'),
  viewport = el('viewport'),
  overlay = el('overlay'),
  overlayTitle = el('overlay-title'),
  overlayText = el('overlay-text'),
  resume = el<HTMLButtonElement>('resume'),
  pause = el<HTMLButtonElement>('pause'),
  restart = el<HTMLButtonElement>('restart'),
  quality = el<HTMLSelectElement>('quality'),
  shots = el('shots'),
  hits = el('hits'),
  stats = el('stats');
const lab = el('lab'),
  labStatus = el('lab-status'),
  fixture = el<HTMLSelectElement>('fixture'),
  labQuality = el<HTMLSelectElement>('lab-quality'),
  startBench = el<HTMLButtonElement>('start-bench'),
  saveBench = el<HTMLButtonElement>('save-bench'),
  report = el('report');
const params = new URLSearchParams(location.search);
const isTier = (x: string | null): x is Tier => x === 'high' || x === 'balanced' || x === 'low';
const requested = params.get('quality');
if (isTier(requested)) quality.value = requested;
if (params.has('benchmark')) lab.hidden = false;
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const initialTier: Tier = mobile ? 'balanced' : 'high';
const tiers: Tier[] = ['low', 'balanced', 'high'];
let actualTier: Tier = isTier(requested) ? requested : initialTier;
let preLabTier: Tier | undefined;
let world = new World(FIXTURE_SEED, 6),
  clock = new FixedClock(),
  input: Input | undefined,
  scene: Battlefield | undefined,
  benchmark: Benchmark | undefined;
let paused = false,
  lost = false,
  disposed = false,
  raf = 0,
  last = 0,
  lastHud = 0,
  slowTime = 0,
  fastTime = 0;
let statusCache = '';
function status(message: string) {
  if (message !== statusCache) {
    statusCache = message;
    labStatus.textContent = message;
  }
}
function syncHUD(now = performance.now()) {
  if (now - lastHud < 180) return;
  lastHud = now;
  shots.textContent = String(world.playerShots).padStart(3, '0');
  hits.textContent = String(world.brickHits).padStart(3, '0');
  canvas.dataset.tick = String(world.tick);
  canvas.dataset.playerX = world.player.x.toFixed(3);
  canvas.dataset.playerZ = world.player.z.toFixed(3);
  if (scene)
    stats.textContent = actualTier.toUpperCase() + ' · ' + scene.renderer.info.render.calls + ' DC';
}
function reset(proxies = 6) {
  world = new World(FIXTURE_SEED, proxies);
  clock.reset();
  scene?.reset();
  input?.clear();
  last = 0;
  lastHud = -1000;
  slowTime = fastTime = 0;
  syncHUD();
}
function setTier(tier: Tier) {
  actualTier = tier;
  slowTime = fastTime = 0;
  scene?.setQuality(tier);
}
function setPaused(value: boolean) {
  paused = value;
  clock.reset();
  last = 0;
  input?.clear();
  pause.textContent = value ? 'Resume' : 'Pause';
  pause.setAttribute('aria-pressed', String(value));
  overlay.hidden = !value;
  overlayTitle.textContent = 'Paused';
  overlayText.textContent = 'The battlefield is resting.';
  resume.textContent = 'Resume';
  if (value) resume.focus();
  else canvas.focus({ preventScroll: true });
}
function controlsDisabled(value: boolean) {
  for (const c of [
    pause,
    restart,
    quality,
    fixture,
    labQuality,
    startBench,
    ...document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire'),
  ])
    c.disabled = value;
}
function stopLab() {
  const previous = preLabTier;
  preLabTier = undefined;
  controlsDisabled(false);
  saveBench.disabled = !(benchmark?.results.length === 3);
  report.textContent = benchmark?.results.length ? JSON.stringify(benchmark.report(), null, 2) : '';
  if (!lost) {
    if (previous !== undefined) setTier(previous);
    lastHud = -1000;
    syncHUD();
    setPaused(true);
  }
}
function fail(title: string, message: string) {
  lost = true;
  cancelAnimationFrame(raf);
  benchmark?.abort(message);
  input?.clear();
  controlsDisabled(true);
  overlay.hidden = false;
  overlayTitle.textContent = title;
  overlayText.textContent = message;
  resume.textContent = 'Reload';
  resume.focus();
}
function resize() {
  if (!scene || disposed || lost) return;
  const b = viewport.getBoundingClientRect();
  scene.resize(Math.round(b.width), Math.round(b.height));
}
function adapt(ms: number) {
  if (quality.value !== 'auto' || benchmark?.active) return;
  const target = actualTier === 'high' ? 16.7 : 33.3;
  slowTime = ms > target * 1.18 ? slowTime + ms : Math.max(0, slowTime - ms * 2);
  fastTime = ms < target * 0.78 ? fastTime + ms : 0;
  if (slowTime > 2200 && actualTier !== 'low') setTier(tiers[tiers.indexOf(actualTier) - 1]);
  else if (fastTime > 12000 && tiers.indexOf(actualTier) < tiers.indexOf(initialTier))
    setTier(tiers[tiers.indexOf(actualTier) + 1]);
}
function frame(now: number) {
  if (disposed || lost || !scene || !input) return;
  try {
    const elapsed = last ? now - last : 0;
    last = now;
    if (!paused && !document.hidden) {
      const alpha = clock.advance(elapsed / 1000, () => {
        scene!.beforeTick(world);
        world.step(benchmark?.active ? scriptedCommand(world.tick, FIXTURE_SEED) : input!.read());
        scene!.onEvents(world.events);
      });
      scene.render(world, alpha, Math.min(elapsed / 1000, 0.08));
      benchmark?.frame(now, elapsed, world, scene);
      if (!paused) adapt(elapsed);
      syncHUD(now);
    } else if (!document.hidden) {
      scene.render(world, 1, 0);
    }
    raf = requestAnimationFrame(frame);
  } catch (error) {
    console.error(error);
    fail('Rendering stopped', 'The 3D renderer could not continue. Reload to try again.');
  }
}
try {
  canvas.tabIndex = 0;
  scene = new Battlefield(canvas, world.map);
  input = new Input();
  setTier(actualTier);
  resize();
  reset();
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  const lifecycle = new AbortController(),
    signal = lifecycle.signal;
  window.addEventListener('resize', resize, { signal });
  window.addEventListener(
    'blur',
    () => {
      if (benchmark?.active) benchmark.abort('window lost focus');
      else if (!lost) setPaused(true);
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        if (benchmark?.active) benchmark.abort('tab hidden');
        else if (!lost) setPaused(true);
      } else last = 0;
    },
    { signal },
  );
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      fail('Graphics context lost', 'Reload to recreate the battlefield and GPU resources.');
    },
    { signal },
  );
  pause.addEventListener('click', () => setPaused(!paused), { signal });
  resume.addEventListener(
    'click',
    () => {
      if (lost) location.reload();
      else setPaused(false);
    },
    { signal },
  );
  restart.addEventListener(
    'click',
    () => {
      reset();
      setPaused(false);
    },
    { signal },
  );
  quality.addEventListener(
    'change',
    () => setTier(isTier(quality.value) ? quality.value : initialTier),
    { signal },
  );
  startBench.addEventListener(
    'click',
    () => {
      if (!scene || lost || benchmark?.active) return;
      const tier = isTier(labQuality.value) ? labQuality.value : 'balanced';
      const proxies = [6, 19, 49].includes(Number(fixture.value)) ? Number(fixture.value) : 6;
      preLabTier = actualTier;
      controlsDisabled(true);
      saveBench.disabled = true;
      report.textContent = '';
      setTier(tier);
      setPaused(false);
      benchmark = new Benchmark(tier, proxies, status, () => reset(proxies), stopLab);
      benchmark.start(scene);
    },
    { signal },
  );
  saveBench.addEventListener(
    'click',
    () => {
      if (!benchmark || benchmark.results.length !== 3) return;
      const blob = new Blob([JSON.stringify(benchmark.report(), null, 2) + '\n'], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        'pocket-battlefield-' + benchmark.tier + '-' + benchmark.proxies + '-benchmark.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    { signal },
  );
  window.addEventListener(
    'pagehide',
    (e) => {
      if (e.persisted) {
        if (benchmark?.active) benchmark.abort('page cached');
        return;
      }
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      lifecycle.abort();
      input?.dispose();
      scene?.dispose();
    },
    { signal },
  );
  canvas.dataset.ready = 'true';
  raf = requestAnimationFrame(frame);
} catch (error) {
  console.error(error);
  fail(
    'WebGL 2 unavailable',
    'This prototype needs WebGL 2. Enable hardware acceleration or try another current browser.',
  );
  resume.onclick = () => location.reload();
}
