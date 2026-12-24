import { getTheme, subscribeToTheme } from "../appearance";
import { Ground } from "./mapRenderer";
import { applyMapTheme, initialMapStyle } from "./mapStyle";

// Render the event bounds once as a north-up image. Both moving sheets share it.
export function mountSheetBasemap(container, [west, south, east, north], onImage) {
  let theme = getTheme();
  const { sources, layers, ...style } = initialMapStyle(theme);
  const map = new Ground({
    container,
    style: {
      ...style,
      sources: { ground: sources.ground },
      layers: layers.filter((layer) => layer.type === "background" || layer.source === "ground"),
    },
    bounds: [west, south, east, north],
    fitBoundsOptions: { padding: 8 },
    interactive: false,
    attributionControl: false,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    pixelRatio: 1,
  });

  let groundLoaded = false, needsImage = true;
  map.on("sourcedata", ({ sourceId, tile }) => {
    if (sourceId === "ground" && tile?.state === "loaded") groundLoaded = true;
  });

  map.on("idle", () => {
    if (!groundLoaded || !needsImage) return;
    const nw = map.project([west, north]), se = map.project([east, south]);
    const width = se.x - nw.x, height = se.y - nw.y;
    if (width <= 0 || height <= 0) return;
    const image = document.createElement("canvas");
    image.width = Math.ceil(width);
    image.height = Math.ceil(height);
    image.getContext("2d").drawImage(map.getCanvas(), nw.x, nw.y, width, height, 0, 0, image.width, image.height);
    needsImage = false;
    onImage(image);
  });

  const updateTheme = () => {
    const next = getTheme();
    if (!map.getLayer("land")) return;
    if (theme === next) return;
    theme = next;
    needsImage = true;
    onImage(null);
    applyMapTheme(map, theme);
  };
  map.once("style.load", updateTheme);
  const unsubscribe = subscribeToTheme(updateTheme);

  return () => {
    unsubscribe();
    map.remove();
  };
}
