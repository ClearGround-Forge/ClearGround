/* A dotted globe with Sentinel-2's track across it. The orbit stays fixed in space
   while the Earth turns under it. */
export function mountGlobe(stage, cv, { still }) {
  const ctx = cv.getContext("2d");
  const N = 2200, pts = [];
  for (let k = 0; k < N; k++) {                // even points on a sphere
    const y = 1 - (2 * (k + 0.5)) / N, r = Math.sqrt(1 - y * y), th = k * 2.39996323;
    pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
  }
  const tilt = 0.38, inc = (98.6 * Math.PI) / 180;   // Sentinel-2 orbit is sun-synchronous, 98.6°
  const node = 0.42;                           // where the track crosses the equator, turned toward the viewer
  const nrm = [Math.cos(node) * Math.sin(inc), Math.cos(inc), Math.sin(node) * Math.sin(inc)];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const e1 = unit(cross(nrm, [0, 1, 0])), e2 = cross(nrm, e1);
  let w = 0, h = 0, dpr = 1, spin = 0.6, sat = 1.2, raf = 0, last = 0, visible = false;

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = stage.clientWidth; h = stage.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    draw();
  }
  const turn = (x, y, z) => {                  // the Earth's spin
    const cs = Math.cos(spin), sn = Math.sin(spin);
    return [x * cs + z * sn, y, -x * sn + z * cs];
  };
  const project = (x, y, z) => {               // tilt toward the viewer
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    return [x, y * ct - z * st, y * st + z * ct];
  };
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const R = Math.min(w, h) * 0.44, cx = w / 2, cy = h * 0.54;
    ctx.strokeStyle = "rgba(255,255,255,0.1)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R + 0.5, 0, Math.PI * 2); ctx.stroke();
    for (const p of pts) {
      const [x, y, z] = turn(...p);
      const d = Math.abs(x * nrm[0] + y * nrm[1] + z * nrm[2]);   // distance from the orbit plane
      const [X, Y, Z] = project(x, y, z);
      if (Z < -0.05) continue;
      const swath = d < 0.06;
      const a = swath ? 0.55 + 0.45 * Z : 0.06 + 0.3 * Z;
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, a).toFixed(3)})`;
      const s = swath ? 2.2 : 1.6;
      ctx.fillRect(cx + X * R - s / 2, cy - Y * R - s / 2, s, s);
    }
    // the satellite, riding its orbit
    const u = sat;
    const ox = Math.cos(u) * e1[0] + Math.sin(u) * e2[0], oy = Math.cos(u) * e1[1] + Math.sin(u) * e2[1], oz = Math.cos(u) * e1[2] + Math.sin(u) * e2[2];
    const [X, Y, Z] = project(ox * 1.1, oy * 1.1, oz * 1.1);
    if (Z > -0.1) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(cx + X * R - 3, cy - Y * R - 3, 6, 6);
      ctx.fillRect(cx + X * R - 9, cy - Y * R - 1, 18, 2);
    }
  }
  function tick(t) {
    const dt = Math.min(50, t - (last || t)); last = t;
    spin += dt * 0.00006; sat += dt * 0.00045;
    draw();
    raf = visible ? requestAnimationFrame(tick) : 0;
  }

  const ro = new ResizeObserver(size);
  ro.observe(stage);
  let io;
  if (!still && "IntersectionObserver" in window) {
    io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    });
    io.observe(stage);
  }
  return () => { ro.disconnect(); io?.disconnect(); cancelAnimationFrame(raf); };
}
