"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/** How far the card turns toward the pointer, in degrees. */
const MAX_TILT = 9;

/**
 * Tilts its children in 3D toward the pointer, with a soft light glare.
 * Children marked `data-depth` (e.g. a badge or button) float above the
 * surface. Does nothing on touch screens or with reduced motion (globals.css).
 */
export function Tilt3D({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const element = ref.current;
    if (!element) return;
    const { clientX, clientY } = event;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const box = element.getBoundingClientRect();
      const x = (clientX - box.left) / box.width; // 0..1
      const y = (clientY - box.top) / box.height;
      element.style.setProperty("--tilt-x", `${(0.5 - y) * MAX_TILT * 2}deg`);
      element.style.setProperty("--tilt-y", `${(x - 0.5) * MAX_TILT * 2}deg`);
      element.style.setProperty("--glare-x", `${x * 100}%`);
      element.style.setProperty("--glare-y", `${y * 100}%`);
      element.dataset.tilting = "true";
    });
  }

  function onPointerLeave() {
    cancelAnimationFrame(frame.current);
    const element = ref.current;
    if (!element) return;
    element.style.setProperty("--tilt-x", "0deg");
    element.style.setProperty("--tilt-y", "0deg");
    delete element.dataset.tilting;
  }

  return (
    <div className={cn("tilt-3d-stage", className)}>
      <div
        className="tilt-3d"
        onPointerLeave={onPointerLeave}
        onPointerMove={onPointerMove}
        ref={ref}
      >
        {children}
        <span aria-hidden="true" className="tilt-3d-glare" />
      </div>
    </div>
  );
}
