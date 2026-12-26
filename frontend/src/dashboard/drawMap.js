/* The Map page's map. Every tile that was hit is a square, sized by how much of it was hit
   and coloured by land type; the more urgent the land, the more
   solid the square. Tiles hidden by cloud are striped: nobody has checked them. */
import { Ground, LngLatBounds } from "./mapRenderer";
import { LAYER_OF, colorOf, groupOf } from "./land";
import { applyMapTheme, initialMapStyle } from "./mapStyle";

const SCAN_MS = 1500, SOFT = 4;   // SOFT: how many rows behind the scan line are still fading in
const SOLID = { high: 0.95, medium: 0.66, low: 0.5, info: 0.6 };
const CLOUD = "cloud";

const collection = (features = []) => ({ type: "FeatureCollection", features });
const feature = (type, coordinates, properties = {}) => ({ type: "Feature", properties, geometry: { type, coordinates } });
const box = ([w, s, e, n]) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
const boundsOf = (features) => features.reduce(
  (b, f) => f.geometry.coordinates[0].reduce((all, at) => all.extend(at), b), new LngLatBounds(),
);
const clamp = (v) => Math.max(0, Math.min(1, v));

// Shrink a tile around its middle until its area is the share that was hit
function square(tile) {
  const ring = tile.geometry.coordinates[0], corners = ring.slice(0, 4), p = tile.properties;
  const mid = [0, 1].map((k) => corners.reduce((sum, at) => sum + at[k], 0) / 4);
  const side = Math.sqrt(p.hazard_fraction) * 0.94;
  const group = groupOf(p);
  return feature("Polygon", [ring.map((at) => at.map((v, k) => mid[k] + (v - mid[k]) * side))], { row: p.row, group, color: colorOf(group), solid: SOLID[p.uncertain ? "low" : p.priority] });
}

function stripes(theme) {
  const n = 12, data = new Uint8Array(n * n * 4);
  const ink = theme === "light" ? 0 : 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.set([ink, ink, ink, (x + y) % n < 2 ? 130 : 14], (y * n + x) * 4);
  return { width: n, height: n, data };
}

export function mountMap(el, { bbox, padding, still, initialTheme, onTile, onGround, onPhotoFailed }) {
  let area = bbox, result = null, startedAt = 0, frame = 0, last = 0, ready = false, stopped = false;
  let hovered = null, picked = null;
  let theme = initialTheme, groundLoaded = false;
  let props = { layers: {}, focus: null };
  let photo = null, photoUrl = null;   // the photo to show, and the one the map holds
  let scanning = false;   // whether the scan line is on the map
  const now = {};   // how visible each land type is, 0-1

  const map = new Ground({
    container: el, style: initialMapStyle(theme), attributionControl: false,
    bounds: area, fitBoundsOptions: { padding: padding() },
    minZoom: 2, maxZoom: 16, dragRotate: false, pitchWithRotate: false, touchPitch: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  const put = (id, features) => map.getSource(id).setData(collection(features));

  function drawArea() {
    const world = box([-180, -85, 180, 85]), edge = box(area);
    put("area", [
      feature("Polygon", [world, [...edge].reverse()], { part: "outside" }),
      feature("LineString", edge, { part: "edge" }),
    ]);
  }

  function drawResult() {
    const tiles = result?.geojson.features ?? [];
    put("tiles", tiles);
    put("hits", tiles.filter((f) => f.properties.status === "affected").map(square));
    if (!result) { put("scan", []); scanning = false; }
  }

  // The photo lies on the ground, under everything the analysis draws. It loads on first use.
  function drawPhoto() {
    if (!ready) return;
    if (photo && !photoUrl) {
      map.addSource("photo", { type: "image", url: photo.url, coordinates: photo.corners });
      map.addLayer({ id: "photo", type: "raster", source: "photo", paint: {
        "raster-opacity": 0, "raster-opacity-transition": { duration: still ? 0 : 300 }, "raster-fade-duration": 0,
        "raster-brightness-max": 0.75, "raster-saturation": -0.25,   // held back, so the land colours still lead
      } }, "clouds");
    } else if (photo && photo.url !== photoUrl) {
      map.getSource("photo").updateImage({ url: photo.url, coordinates: photo.corners });
    }
    if (photo) photoUrl = photo.url;
    if (photoUrl) map.setPaintProperty("photo", "raster-opacity", photo ? 1 : 0);
  }

  function draw(t) {
    frame = 0;
    if (stopped) return;
    const dt = Math.min(50, t - (last || t)); last = t;
    let busy = false;
    for (const g in now) {
      const to = props.layers[LAYER_OF[g]] === false ? 0 : props.focus && props.focus !== g ? 0.1 : 1;
      if (still || Math.abs(to - now[g]) < 0.01) now[g] = to;
      else { busy = true; now[g] += (to - now[g]) * (1 - Math.exp((-dt * 10) / 1000)); }
    }
    const rows = result?.grid.rows ?? 1;
    const sweep = !result ? 0 : still ? 1 : clamp((t - startedAt) / SCAN_MS);
    if (result && sweep < 1) busy = true;
    const arrived = ["max", 0, ["min", 1, ["/", ["-", sweep * (rows + SOFT), ["get", "row"]], SOFT]]];
    const shown = Object.entries(now).filter(([g]) => g !== CLOUD).flat();
    map.setPaintProperty("hits", "fill-opacity", ["*", ["get", "solid"], shown.length ? ["match", ["get", "group"], ...shown, 1] : 1, arrived]);
    map.setPaintProperty("clouds", "fill-opacity", ["*", now[CLOUD] ?? 1, arrived]);
    const sweeping = sweep > 0 && sweep < 1;
    if (sweeping || scanning) {              // once it has been cleared, leave the map's worker alone
      const [w, s, e, n] = area, y = n - (n - s) * sweep;
      put("scan", sweeping ? [feature("LineString", [[w, y], [e, y]])] : []);
      scanning = sweeping;
    }
    if (busy) wake(); else last = 0;
  }
  const wake = () => { if (ready && !frame) frame = requestAnimationFrame(draw); };

  /* ----- the marked tile: the one that was pressed, or else the one under the pointer.
     A pressed tile keeps its label, so the link in it can be reached. ----- */
  function report() {
    const tile = picked ?? hovered;
    if (!tile) return onTile(null);
    const b = boundsOf([tile]), top = map.project([b.getCenter().lng, b.getNorth()]);
    onTile({ properties: tile.properties, at: b.getCenter(), x: top.x, y: top.y, picked: tile === picked });
  }
  function mark() {
    put("mark", [...new Set([hovered, picked])].filter(Boolean).map((f) => feature("LineString", f.geometry.coordinates[0])));
    report();
  }
  const under = (point) => {
    const id = ready && result && map.queryRenderedFeatures(point, { layers: ["tiles"] })[0]?.properties.tile_id;
    return id ? result.geojson.features.find((f) => f.properties.tile_id === id) : null;
  };
  const hover = (tile) => {
    if (tile === hovered) return;
    hovered = tile;
    map.getCanvas().style.cursor = tile ? "pointer" : "";
    mark();
  };
  const fit = (bounds, maxZoom = 16) => map.fitBounds(bounds, { padding: padding(), maxZoom, duration: still ? 0 : 900 });

  map.on("mousemove", (e) => hover(under(e.point)));
  map.on("mouseout", () => ready && hover(null));
  map.on("click", (e) => {
    if (!ready) return;
    const tile = under(e.point);
    picked = tile === picked ? null : tile;
    hovered = null;
    mark();
    if (picked) fit(boundsOf([picked]), 13.5);
  });
  map.on("move", () => { if (hovered || picked) report(); });
  map.on("error", (e) => {
    if (e.sourceId === "photo") {            // take it off, so the next try starts afresh
      map.removeLayer("photo");
      map.removeSource("photo");
      photo = photoUrl = null;
      return onPhotoFailed();
    }
    if (!groundLoaded && (e.sourceId === "ground" || !ready)) onGround("failed");
  });
  map.on("sourcedata", (e) => {
    if (groundLoaded || e.sourceId !== "ground" || !e.tile) return;
    if (e.tile.state === "errored") {
      if (e.isSourceLoaded) onGround("failed");
      return;
    }
    groundLoaded = true;
    onGround("ready");
  });
  map.once("style.load", () => {
    map.addImage("stripes", stripes(theme), { pixelRatio: 2 });
    if (theme !== initialTheme) applyMapTheme(map, theme);
    ready = true;
    drawArea();
    drawResult();
    drawPhoto();
    wake();
  });

  return {
    set(next) { props = { ...props, ...next }; wake(); },
    setPhoto(next) { photo = next; drawPhoto(); },
    setTheme(next) {
      if (theme === next) return;
      theme = next;
      if (!ready) return;
      applyMapTheme(map, theme);
      map.updateImage("stripes", stripes(theme));
    },
    // A result that was already there when the page opened is simply shown, without the scan
    show(next, scan) {
      result = next; hovered = picked = null;
      for (const g in now) delete now[g];
      for (const f of next?.geojson.features ?? []) {
        if (f.properties.status !== "clear") now[f.properties.status === "affected" ? groupOf(f.properties) : CLOUD] = 1;
      }
      startedAt = scan ? performance.now() : -SCAN_MS;
      if (ready) { drawResult(); mark(); }
      wake();
    },
    goTo(next) {
      area = next; hovered = picked = null;
      if (ready) { drawArea(); mark(); }
      map.fitBounds(area, { padding: padding(), ...(still ? { duration: 0 } : { maxDuration: 3200 }) });
    },
    // The whole area, or only the tiles of one land type
    frame(group) {
      const tiles = group ? result.geojson.features.filter((f) => f.properties.status === "affected" && groupOf(f.properties) === group) : [];
      if (picked) { picked = null; mark(); }
      fit(tiles.length ? boundsOf(tiles) : area, 13.5);
    },
    zoom(by) { map.zoomTo(map.getZoom() + by, { duration: still ? 0 : 260 }); },
    stop() { stopped = true; cancelAnimationFrame(frame); map.remove(); },
  };
}
