// Installed in the page before the app starts; keep all dependencies inside this function.
export function installCaptureClock() {
  const queue = new Map();
  let nextId = 0;
  window.requestAnimationFrame = (cb) => {
    queue.set(++nextId, cb);
    return nextId;
  };
  window.cancelAnimationFrame = (id) => {
    queue.delete(id);
  };
  const gl = { calls: 0, tris: 0 };
  const P = WebGL2RenderingContext.prototype;
  const count = (mode, n, instances = 1) => {
    gl.calls++;
    if (mode === 4) gl.tris += (n / 3) * instances;
  };
  const { drawElements, drawArrays, drawElementsInstanced, drawArraysInstanced } = P;
  P.drawElements = function (m, c, ty, o) {
    count(m, c);
    return drawElements.call(this, m, c, ty, o);
  };
  P.drawArrays = function (m, f, c) {
    count(m, c);
    return drawArrays.call(this, m, f, c);
  };
  P.drawElementsInstanced = function (m, c, ty, o, n) {
    count(m, c, n);
    return drawElementsInstanced.call(this, m, c, ty, o, n);
  };
  P.drawArraysInstanced = function (m, f, c, n) {
    count(m, c, n);
    return drawArraysInstanced.call(this, m, f, c, n);
  };
  const readyTick = () => {
    const canvas = document.getElementById('battle');
    if (canvas?.dataset.ready !== 'true' || document.hidden)
      throw new Error('Capture requires a ready, visible, unpaused battlefield');
    const context = canvas.getContext('webgl2');
    if (!context || context.isContextLost())
      throw new Error('Capture requires a healthy WebGL 2 context');
    return Number(canvas.dataset.tick);
  };
  const healthyTick = () => {
    if (!document.getElementById('overlay')?.hidden)
      throw new Error('Capture requires a ready, visible, unpaused battlefield');
    return readyTick();
  };
  // For menu/terminal/staged art, render one frozen frame and verify its exact tick.
  window.__captureStill = (tick) => {
    if (readyTick() !== tick) throw new Error('Unexpected initial still tick');
    gl.calls = gl.tris = 0;
    const ids = [...queue.keys()];
    if (!ids.length) throw new Error('No pending render for still capture');
    for (const id of ids) {
      const cb = queue.get(id);
      if (!cb) continue;
      queue.delete(id);
      cb(performance.now());
    }
    if (readyTick() !== tick || !gl.calls || !gl.tris || !queue.size)
      throw new Error('Invalid still frame');
    return { tick, glDrawCalls: gl.calls, glTriangles: Math.round(gl.tris) };
  };
  window.__captureTick = (targetTick) => {
    if (!Number.isSafeInteger(targetTick) || targetTick < 1)
      throw new Error('Capture target must be a positive integer tick');
    if (healthyTick() !== 0) throw new Error('Capture must start at simulation tick 0');
    // Initialize after scene startup, on the same clock as Hud.sync(). The first
    // frame advances zero ticks, and every subsequent frame advances exactly one.
    let t = performance.now();
    let completedFrames = 0;
    const context = document.getElementById('battle').getContext('webgl2');
    for (let tick = 0; tick <= targetTick; tick++) {
      gl.calls = gl.tris = 0;
      t += 1000 / 60;
      const ids = [...queue.keys()];
      if (ids.length === 0) throw new Error(`RAF queue exhausted at tick ${tick}`);
      for (const id of ids) {
        const cb = queue.get(id);
        if (!cb) continue;
        queue.delete(id);
        cb(t);
      }
      const actualTick = healthyTick();
      if (actualTick !== tick)
        throw new Error(`Expected simulation tick ${tick}, received ${actualTick}`);
      if (!(gl.calls > 0 && Number.isFinite(gl.tris) && gl.tris > 0))
        throw new Error(`No valid WebGL draw statistics at tick ${tick}`);
      completedFrames++;
      // Bound outstanding GPU work during fast virtual-clock replay, especially on SwiftShader.
      // This is capture-only synchronization: no extra draws or virtual-clock advancement.
      if (completedFrames % 10 === 0 || tick === targetTick) context.finish();
    }
    const canvas = document.getElementById('battle');
    const effectiveTier = canvas.dataset.effectiveTier;
    const rendererDrawCalls = Number(canvas.dataset.rendererDrawCalls);
    if (
      !['high', 'balanced', 'low'].includes(effectiveTier) ||
      !Number.isSafeInteger(rendererDrawCalls) ||
      rendererDrawCalls <= 0
    )
      throw new Error('Missing effective renderer metadata at capture tick');
    return {
      tick: healthyTick(),
      completedFrames,
      glDrawCalls: gl.calls,
      glTriangles: Math.round(gl.tris),
      effectiveTier,
      rendererDrawCalls,
      hud: `${effectiveTier.toUpperCase()} · ${rendererDrawCalls} DC`,
    };
  };
  window.__assertCaptureTick = (tick) => {
    if (healthyTick() !== tick) throw new Error('Simulation changed after capture');
  };
}
