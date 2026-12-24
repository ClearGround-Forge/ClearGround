import { useEffect, useRef, useState } from "react";
import { mountSwaths } from "../lib/swaths";
import { cx } from "../../theme";

// Sentinel-2 swaths behind the hero, drawn as sensor grain
export default function Backdrop({ copyRef, sceneRef }) {
  const box = useRef(null), layer = useRef(null), canvas = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => mountSwaths({
    box: box.current, layer: layer.current, canvas: canvas.current,
    scene: sceneRef.current, copy: copyRef.current,
    onReady: () => setReady(true),
  }), [copyRef, sceneRef]);

  return (
    // content-visibility rests the endless animations once the hero has scrolled away
    <div ref={box} aria-hidden="true" className="[content-visibility:auto] backdrop-mask pointer-events-none absolute inset-x-0 top-0 z-0 h-screen overflow-hidden">
      {/* rotated to Sentinel-2's descending ground track */}
      <div
        ref={layer}
        className={cx("hero-swath absolute rotate-12 bg-bg transition-opacity duration-1600", ready ? "opacity-100" : "opacity-0")}
      >
        <canvas ref={canvas} className="block animate-stream motion-reduce:animate-none" />
        {/* The scan passes through the grain */}
        <div className="absolute inset-x-0 top-0 h-[34%] [transform:translateY(-100%)] animate-sweep bg-[linear-gradient(to_bottom,transparent,rgb(var(--theme-ink)/0.6)_55%,transparent)] mix-blend-overlay motion-reduce:hidden" />
      </div>
    </div>
  );
}
