import * as THREE from 'three';
import { rng } from './math.ts';

/** Parquet très discret, généré (aucune texture externe). */
export function makeWoodTexture(base = '#c3905f') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = rng(7);
  const c = new THREE.Color(base);
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rand() * 200;
    while (x < size) {
      const len = 180 + rand() * 220;
      const v = (rand() - 0.5) * 0.07;
      const col = c.clone().offsetHSL((rand() - 0.5) * 0.01, (rand() - 0.5) * 0.04, v);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(x, r * rowH, len, rowH);
      // Veinage très léger
      ctx.globalAlpha = 0.05;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = rand() > 0.5 ? '#000000' : '#ffffff';
        const y = r * rowH + rand() * rowH;
        ctx.fillRect(x, y, len, 1 + rand() * 1.5);
      }
      ctx.globalAlpha = 1;
      // Joint
      ctx.fillStyle = 'rgba(40,20,10,0.22)';
      ctx.fillRect(x, r * rowH, 2, rowH);
      x += len;
    }
    ctx.fillStyle = 'rgba(40,20,10,0.25)';
    ctx.fillRect(0, r * rowH, size, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Tache douce (ombre de contact, halo). */
export function makeRadialTexture(inner = 'rgba(0,0,0,0.55)', outer = 'rgba(0,0,0,0)') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Carrelage clair à joints fins (cafétéria). */
export function makeTileTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = rng(11);
  const n = 4;
  const cell = size / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = 232 + Math.floor(rand() * 10);
      ctx.fillStyle = `rgb(${v}, ${v - 6}, ${v - 16})`;
      ctx.fillRect(i * cell, j * cell, cell, cell);
    }
  }
  ctx.fillStyle = 'rgba(120, 100, 80, 0.35)';
  for (let k = 0; k <= n; k++) {
    ctx.fillRect(k * cell - 1, 0, 2, size);
    ctx.fillRect(0, k * cell - 1, size, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
