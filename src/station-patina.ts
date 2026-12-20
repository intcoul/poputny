import { DynamicTexture, type Scene } from '@babylonjs/core';

// Four patches share a sheet. Keep the pattern fixed between visits.
export function stationPatina(scene: Scene) {
  const tex = new DynamicTexture('Следы сырости и сколы', {width: 1024, height: 256}, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  let seed = 7829;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  function haze(x: number, y: number, w: number, h: number, alpha: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(46,38,25,' + alpha + ')');
    g.addColorStop(1, 'rgba(46,38,25,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.translate(k * 256, 0);
    // Broad grime at the skirting, narrow water runs below ceiling joints.
    const base = k < 2;
    for (let i = 0; i < 62; i++) {
      const x = 48 + random() * 160;
      const y = base ? 215 - random() * 38 : 34 + random() * 22;
      haze(x, y, 9 + random() * 37, 20 + random() ** 3 * 118, 0.035 + random() * 0.046);
      if (!base && i % 5 === 0) haze(x, 80, 1 + random() * 6, 48 + random() * 98, 0.16);
    }
    // Small islands of exposed mortar with a thin chipped edge.
    for (let j = 0; j < 7; j++) {
      let x = 67 + random() * 120, y = base ? 165 + random() * 45 : 32 + random() * 42;
      for (let i = 0; i < 22; i++) {
        x += random() * 5 - 2.5;
        y += random() * 3 - 1.5;
        const w = 0.4 + random() * 3, h = 0.4 + random() * 2;
        ctx.fillStyle = '#dfcda782';
        ctx.fillRect(x, y + 0.9, w, h);
        ctx.fillStyle = '#4d4539ac';
        ctx.fillRect(x, y, w, h);
      }
    }
    ctx.restore();
  }
  // Feather every border and break up the wash, including at close range.
  const pixels = ctx.getImageData(0, 0, 1024, 256);
  for (let i = 3; i < pixels.data.length; i += 4) {
    const x = (i >> 2) % 256, y = i >> 12;
    pixels.data[i] *= Math.min(1, x/16, (255-x)/16, y/24, (255-y)/24) * (0.6 + random() * 0.8);
  }
  ctx.putImageData(pixels, 0, 0);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}
