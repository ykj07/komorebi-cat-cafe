import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable for procedural texture');
  return [c, ctx];
}

function toRepeatTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/** Soft 100% seamlessly tileable 512px painterly sunlit meadow grass texture */
export function createGrassTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#89b468';
  ctx.fillRect(0, 0, S, S);

  // Seamless wrap-around soft watercolor meadow patches (dappled sunlight & clover)
  const patches: Array<[number, number, number, string]> = [
    [64, 80, 128, 'rgba(170, 210, 118, 0.20)'],
    [312, 144, 140, 'rgba(98, 148, 76, 0.17)'],
    [420, 360, 134, 'rgba(178, 216, 126, 0.19)'],
    [164, 396, 118, 'rgba(92, 142, 70, 0.16)'],
    [256, 256, 150, 'rgba(156, 198, 112, 0.15)'],
    [48, 448, 112, 'rgba(106, 156, 82, 0.16)'],
    [390, 96, 108, 'rgba(186, 218, 132, 0.14)'],
    [140, 210, 96, 'rgba(116, 164, 86, 0.14)'],
  ];
  for (const [px, py, r, col] of patches) {
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const cx = px + ox;
        const cy = py + oy;
        if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
        const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(137, 180, 104, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine layered organic grass strokes (no chunky V marks — delicate Ghibli meadow grain)
  ctx.lineCap = 'round';
  for (let i = 0; i < 950; i++) {
    const x = (i * 137 + (i % 13) * 31) % S;
    const y = (i * 211 + (i % 11) * 43) % S;
    const len = 4 + (i % 5) * 1.4;
    const lean = ((i % 7) - 3) * 0.65;
    ctx.lineWidth = 1.0 + (i % 3) * 0.35;
    ctx.strokeStyle =
      i % 4 === 0
        ? 'rgba(194, 228, 142, 0.28)'
        : i % 4 === 1
          ? 'rgba(78, 124, 58, 0.22)'
          : i % 4 === 2
            ? 'rgba(154, 198, 106, 0.24)'
            : 'rgba(104, 150, 74, 0.20)';
    for (const ox of [0, x < 14 ? S : x > S - 14 ? -S : 999]) {
      if (ox === 999) continue;
      const gx = x + ox;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.quadraticCurveTo(gx + lean * 0.5, y - len * 0.5, gx + lean, y - len);
      ctx.stroke();
    }
  }

  // Subtle clover leaves & tiny meadow daisy flecks
  for (let i = 0; i < 54; i++) {
    const x = (i * 179 + 29) % S;
    const y = (i * 257 + 41) % S;
    if (i % 5 === 0) {
      ctx.fillStyle = 'rgba(255, 250, 224, 0.55)';
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(248, 212, 92, 0.72)';
      ctx.beginPath();
      ctx.arc(x, y, 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(112, 162, 82, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.arc(x + 2.5, y + 1.2, 2.0, 0, Math.PI * 2);
      ctx.arc(x - 1.5, y + 2.2, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return toRepeatTexture(c, 16, 16);
}

/** Subtle micro-relief bump texture for meadow grass */
export function createGrassBumpTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 420; i++) {
    const x = (i * 73 + (i % 7) * 19) % S;
    const y = (i * 113 + (i % 5) * 23) % S;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(210,210,210,0.35)' : 'rgba(55,55,55,0.30)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 3) - 1), y - 5);
    ctx.stroke();
  }
  const tex = toRepeatTexture(c, 16, 16);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Hand-crafted 512px warm European sandstone flagstone patio tile texture */
export function createPatioTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#a89a82';
  ctx.fillRect(0, 0, S, S);

  const tiles = 4;
  const size = S / tiles;
  const tones = ['#e6d9c2', '#ded0b6', '#ece0ca', '#d8c9ad', '#e2d4ba'];

  for (let gy = 0; gy < tiles; gy++) {
    for (let gx = 0; gx < tiles; gx++) {
      const offset = (gy % 2) * (size * 0.5);
      const tx = (gx * size + offset) % S;
      const ty = gy * size;
      const col = tones[(gx * 3 + gy * 5) % tones.length];

      for (const wrapX of [tx, tx - S]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(wrapX + 5, ty + 5, size - 10, size - 10, 14);
        ctx.fill();

        // Warm stone bevel highlight & inner shadow
        const grad = ctx.createLinearGradient(wrapX, ty, wrapX + size, ty + size);
        grad.addColorStop(0, 'rgba(255, 252, 244, 0.28)');
        grad.addColorStop(0.5, 'rgba(255, 250, 240, 0)');
        grad.addColorStop(1, 'rgba(120, 102, 78, 0.16)');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 250, 238, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  // Fine mineral grain speckles across stone tiles
  for (let i = 0; i < 700; i++) {
    const x = (i * 157 + (i % 17) * 29) % S;
    const y = (i * 233 + (i % 13) * 37) % S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 112, 88, 0.14)' : 'rgba(255, 252, 245, 0.18)';
    ctx.fillRect(x, y, 2.2, 2.2);
  }

  // Delicate mossy tufts nestled in tile mortar corners
  for (let i = 0; i < 28; i++) {
    const mx = (i * 128 + (i % 2) * 64) % S;
    const my = (i * 128) % S;
    ctx.fillStyle = 'rgba(108, 148, 84, 0.34)';
    ctx.beginPath();
    ctx.arc(mx, my, 6 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }

  return toRepeatTexture(c, 3.6, 2.2);
}

/** Layered 512px hand-painted terracotta shingled roof texture */
export function createRoofShingleTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#8b432e';
  ctx.fillRect(0, 0, S, S);

  const rows = 8;
  const rowH = S / rows;
  const cols = 8;
  const colW = S / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (colW * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * colW + shift;
      const y = r * rowH;
      const shade = (r * 3 + k * 7 + 16) % 4;
      const base =
        shade === 0 ? '#a8573e' : shade === 1 ? '#964933' : shade === 2 ? '#b46247' : '#9e5038';
      const grad = ctx.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, base);
      grad.addColorStop(1, '#7c3926');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, colW - 4, rowH - 3, [4, 4, 18, 18]);
      ctx.fill();

      // Sunlit lower lip highlight
      ctx.strokeStyle = 'rgba(255, 214, 182, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle ceramic shadow groove
      ctx.strokeStyle = 'rgba(64, 24, 14, 0.36)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }

  return toRepeatTexture(c, 3.5, 1.4);
}

/** Warm timber wood plank texture for counter & porch deck */
export function createWoodPlankTexture(base = '#b88253'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 236, 208, 0.09)' : 'rgba(65, 36, 16, 0.08)';
    ctx.fillRect(0, i * ph, 256, ph);

    ctx.strokeStyle = 'rgba(74, 42, 20, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, i * ph);
    ctx.lineTo(256, i * ph);
    ctx.stroke();

    // Subtle wood grain waves
    ctx.strokeStyle = 'rgba(84, 50, 24, 0.14)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 3; g++) {
      const gy = i * ph + 9 + g * 12;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + 3, 170, gy - 3, 256, gy);
      ctx.stroke();
    }
  }

  return toRepeatTexture(c, 2, 1);
}

/** Warm cream café wall plaster texture with subtle timber trim warmth */
export function createPlasterWallTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#f6ead4';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 198, 168, 0.16)' : 'rgba(255, 252, 244, 0.25)';
    ctx.fillRect((i * 37) % 128, (i * 59) % 128, 6, 4);
  }
  return toRepeatTexture(c, 3, 2);
}

/** Hand-drawn wooden A-frame café chalkboard menu texture */
export function createChalkboardTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#334039';
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = 'rgba(255, 248, 232, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 228, 292);

  ctx.fillStyle = '#fff5dc';
  ctx.font = '700 32px "Noto Serif SC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('今日推荐', 128, 68);

  ctx.fillStyle = '#f6c97a';
  ctx.font = '600 24px "Noto Sans SC", sans-serif';
  ctx.fillText('☕ 森间手冲', 128, 130);
  ctx.fillText('🍓 野莓蜜茶', 128, 176);
  ctx.fillText('🥐 暖香甜点', 128, 222);

  ctx.fillStyle = '#f4b3be';
  ctx.font = '600 22px "Noto Sans SC", sans-serif';
  ctx.fillText('🐾 欢迎撸猫', 128, 276);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Grayscale height/bump texture for sandstone flagstones */
export function createPatioBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, 256, 256);
  const tiles = 4;
  const size = 256 / tiles;
  for (let gy = 0; gy < tiles; gy++) {
    for (let gx = 0; gx < tiles; gx++) {
      const offset = (gy % 2) * (size * 0.5);
      const tx = (gx * size + offset) % 256;
      const ty = gy * size;
      for (const wrapX of [tx, tx - 256]) {
        ctx.fillStyle = '#d4d4d4';
        ctx.beginPath();
        ctx.roundRect(wrapX + 4, ty + 4, size - 8, size - 8, 8);
        ctx.fill();
      }
    }
  }
  const tex = toRepeatTexture(c, 3.6, 2.2);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Grayscale bump map for roof shingles */
export function createRoofBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const rowH = 256 / rows;
  const cols = 8;
  const colW = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (colW * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * colW + shift;
      const y = r * rowH;
      const grad = ctx.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, '#888888');
      grad.addColorStop(1, '#efefef');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, colW - 4, rowH - 3, [2, 2, 10, 10]);
      ctx.fill();
    }
  }
  const tex = toRepeatTexture(c, 3.5, 1.4);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Grayscale wood plank groove & grain bump texture */
export function createWoodBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#bcbcbc';
  ctx.fillRect(0, 0, 256, 256);
  const planks = 6;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = '#222222';
    ctx.fillRect(0, i * ph, 256, 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.4;
    for (let g = 0; g < 3; g++) {
      const gy = i * ph + 9 + g * 12;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + 3, 170, gy - 3, 256, gy);
      ctx.stroke();
    }
  }
  const tex = toRepeatTexture(c, 2, 1);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Painterly 512px shimmering turquoise forest stream & lotus pond water texture */
export function createWaterTexture(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#49a8be');
  bg.addColorStop(0.5, '#55b7cc');
  bg.addColorStop(1, '#449fb7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Seamless layered caustic swirls
  for (let i = 0; i < 95; i++) {
    const x = (i * 127) % S;
    const y = (i * 211) % S;
    const r = 18 + (i % 6) * 11;
    const col =
      i % 3 === 0
        ? 'rgba(155, 236, 246, 0.22)'
        : i % 3 === 1
          ? 'rgba(42, 134, 162, 0.20)'
          : 'rgba(116, 214, 228, 0.18)';
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r * 2 < 0 || cx - r * 2 > S || cy + r * 2 < 0 || cy - r * 2 > S) continue;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.5, r * 0.62, (i % 5) * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Sunlit stylized wave crests & sparkling caustic highlights
  ctx.lineCap = 'round';
  for (let i = 0; i < 72; i++) {
    const x = (i * 157 + 19) % S;
    const y = (i * 103 + 29) % S;
    const w = 16 + (i % 4) * 7;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(238, 254, 255, 0.42)' : 'rgba(195, 246, 255, 0.28)';
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.5, y - 5, x + w, y);
    ctx.stroke();
  }

  return toRepeatTexture(c, 3.2, 4.5);
}

/** Seamless bump map for gently undulating water ripples */
export function createWaterBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    const r = 12 + (i % 4) * 7;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(235,235,235,0.45)' : 'rgba(40,40,40,0.4)');
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = toRepeatTexture(c, 3.5, 4.8);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Silver-white birch tree bark with horizontal dark lenticels */
export function createBirchBarkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#efeae0';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 44; i++) {
    const x = (i * 41) % 128;
    const y = (i * 29) % 256;
    const w = 12 + (i % 4) * 9;
    ctx.fillStyle = i % 3 === 0 ? '#5c524a' : '#7b6f65';
    ctx.fillRect(x, y, w, 2 + (i % 2));
  }
  return toRepeatTexture(c, 1, 2);
}

/** Warm stacked cobble masonry texture for well, foundation plinth & gazebo base */
export function createStoneMasonryTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8a8275';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 6;
  const rh = 256 / rows;
  const cols = 5;
  const cw = 256 / cols;
  const shades = ['#cdc5b7', '#bfb6a6', '#d6cec0', '#b5ac9d'];
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.45);
    for (let k = -1; k <= cols; k++) {
      ctx.fillStyle = shades[(r * 3 + k * 5 + 8) % shades.length];
      ctx.beginPath();
      ctx.roundRect(k * cw + shift + 3, r * rh + 3, cw - 6, rh - 6, 7);
      ctx.fill();
    }
  }
  return toRepeatTexture(c, 3, 1.5);
}

/** Cozy terracotta-cream gingham checkered picnic blanket texture */
export function createPicnicBlanketTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#fff8ec';
  ctx.fillRect(0, 0, 256, 256);
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const gx = x / step;
      const gy = y / step;
      if (gx % 2 === 0 && gy % 2 === 0) {
        ctx.fillStyle = '#d96e57';
      } else if (gx % 2 === 0 || gy % 2 === 0) {
        ctx.fillStyle = '#f2b7a5';
      } else {
        ctx.fillStyle = '#fff8ec';
      }
      ctx.fillRect(x, y, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
