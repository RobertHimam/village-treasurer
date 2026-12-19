/**
 * Card placement fallback for an in-progress tour whose target selector
 * becomes hidden after crossing the 1024px breakpoint (ADR 0044). Keeps the
 * card inside the viewport without restarting the tour.
 */

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export function clampCardShift(
  rect: RectLike,
  viewport: ViewportSize,
  margin = 8,
): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  if (rect.left < margin) {
    dx = margin - rect.left;
  } else if (rect.right > viewport.width - margin) {
    dx = viewport.width - margin - rect.right;
  }
  if (rect.top < margin) {
    dy = margin - rect.top;
  } else if (rect.bottom > viewport.height - margin) {
    dy = viewport.height - margin - rect.bottom;
  }
  return { dx, dy };
}
