/** Puts translated names on Leaflet's zoom buttons (Leaflet only knows English). */
export function labelZoomButtons(
  root: HTMLElement | null,
  t: (key: string) => string,
) {
  for (const [side, key] of [
    ["in", "Zoom in"],
    ["out", "Zoom out"],
  ]) {
    const button = root?.querySelector(`.leaflet-control-zoom-${side}`);
    button?.setAttribute("title", t(key));
    button?.setAttribute("aria-label", t(key));
  }
}
