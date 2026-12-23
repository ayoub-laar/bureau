import { expect, it } from 'vitest';
import { overlaps, placeLabel, type LabelBox } from '../labelLayout.ts';

it('les pastilles et la réplique restent visibles près du bord en réunion sur téléphone', () => {
  const bounds = { width: 390, safeTop: 122, safeBottom: 765 };
  for (const x of [6, 330, 386]) {
    const placed: LabelBox[] = [];
    for (let i = 0; i < 9; i++) {
      const box = { x, y: 145 + i * 4, w: i === 8 ? 156 : i === 0 ? 72 : 26, h: i === 8 ? 78 : 26 };
      placeLabel(box, placed, bounds, 12, -30, 1 / 60);
      expect(overlaps(box, placed)).toBe(false);
      expect(box.x - box.w / 2).toBeGreaterThanOrEqual(6);
      expect(box.x + box.w / 2).toBeLessThanOrEqual(bounds.width - 6);
      expect(box.y - box.h).toBeGreaterThanOrEqual(bounds.safeTop);
      expect(box.y).toBeLessThanOrEqual(bounds.safeBottom);
      placed.push(box);
    }
  }
});

it('la fiche dépliée tient compte de sa largeur réelle et de la barre des vues', () => {
  const bounds = { width: 320, safeTop: 122, safeBottom: 472 };
  const box = { x: 304, y: 511, w: 280, h: 150 };
  placeLabel(box, [], bounds, 0, 0, 1 / 60);
  expect(box.x + box.w / 2).toBe(314);
  expect(box.y).toBe(bounds.safeBottom);
});
