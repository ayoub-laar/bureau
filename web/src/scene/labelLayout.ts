import { clamp } from './util/math.ts';

/** En pixels, ancrage au centre du bord inférieur de la pastille. */
export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Bounds {
  width: number;
  safeTop: number;
  safeBottom: number;
}

export function overlaps(box: LabelBox, others: LabelBox[]) {
  return others.some((q) =>
    Math.abs(box.x - q.x) < (box.w + q.w) / 2 + 3 && box.y > q.y - q.h - 2 && box.y - box.h < q.y + 2,
  );
}

/**
 * Cherche la place libre la plus proche en tenant compte des bords de l'écran
 * dès le départ. Les coordonnées candidates sont celles de la tête et des bords
 * des pastilles déjà placées. Huit personnes au maximum dans les locaux.
 */
export function placeLabel(box: LabelBox, others: LabelBox[], bounds: Bounds, offX: number, offY: number, dt: number) {
  const { x, y, w, h } = box;
  const left = w / 2 + 6;
  const right = bounds.width - left;
  const bottom = bounds.safeBottom;
  const top = Math.min(bottom, bounds.safeTop + h);
  const x0 = clamp(x, left, right);
  const y0 = clamp(y, top, bottom);
  box.x = x0;
  box.y = y0;
  let bestX = x0;
  let bestY = y0;
  if (overlaps(box, others)) {
    const xs = [x0];
    const ys = [y0];
    for (const q of others) {
      const side = (w + q.w) / 2 + 5;
      if (q.x - side >= left) xs.push(q.x - side);
      if (q.x + side <= right) xs.push(q.x + side);
      if (q.y - q.h - 4 >= top) ys.push(q.y - q.h - 4);
      if (q.y + h + 4 <= bottom) ys.push(q.y + h + 4);
    }
    let best = Infinity;
    for (const nx of xs) {
      for (const ny of ys) {
        // Au-dessus ou à côté de la tête si possible. Éviter de changer de côté.
        const cost = Math.abs(nx - x0) + Math.abs(ny - y0) * (ny > y0 ? 2 : 1.15)
          + 0.4 * (Math.abs(nx - x - offX) + Math.abs(ny - y - offY));
        if (cost >= best) continue;
        box.x = nx;
        box.y = ny;
        if (overlaps(box, others)) continue;
        bestX = nx;
        bestY = ny;
        best = cost;
      }
    }
  }
  // Lisser le retour à l'ancrage tant que le trajet reste libre.
  const k = 1 - Math.exp(-14 * dt);
  box.x = clamp(x + offX + (bestX - x - offX) * k, left, right);
  box.y = clamp(y + offY + (bestY - y - offY) * k, top, bottom);
  if (overlaps(box, others)) {
    box.x = bestX;
    box.y = bestY;
  }
}
