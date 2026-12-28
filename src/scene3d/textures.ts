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

/** Soft 100% seamlessly tileable painterly sunlit meadow grass texture */
export function createGrassTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#8cb66e';
  ctx.fillRect(0, 0, S, S);

  // Seamless wrap-around soft radial watercolor patches (zero tile seams!)
  const patches: Array<[number, number, number, string]> = [
    [32, 40, 58, 'rgba(166, 206, 120, 0.16)'],
    [156, 72, 66, 'rgba(104, 152, 82, 0.14)'],
    [210, 180, 62, 'rgba(174, 212, 128, 0.15)'],
    [82, 198, 56, 'rgba(98, 146, 76, 0.13)'],
    [128, 128, 72, 'rgba(154, 196, 114, 0.12)'],
    [24, 224, 54, 'rgba(110, 158, 86, 0.14)'],
  ];
  for (const [px, py, r, col] of patches) {
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const cx = px + ox;
        const cy = py + oy;
        if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(140, 182, 110, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle organic hand-painted grass blade flecks (wrapped across borders)
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = ((i * 73 + (i % 7) * 19) % S);
    const y = ((i * 113 + (i % 5) * 23) % S);
    ctx.strokeStyle =
      i % 3 === 0
        ? 'rgba(182, 220, 134, 0.24)'
        : 'rgba(84, 130, 66, 0.18)';
    for (const ox of [0, x < 12 ? S : x > S - 12 ? -S : 999]) {
      if (ox === 999) continue;
      const gx = x + ox;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx - 2, y - 6);
      ctx.moveTo(gx + 2, y);
      ctx.lineTo(gx + 4, y - 5);
      ctx.stroke();
    }
  }

  return toRepeatTexture(c, 14, 14);
}

/** Hand-crafted warm sandstone flagstone patio tile texture */
export function createPatioTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#bfb095';
  ctx.fillRect(0, 0, 256, 256);

  const tiles = 4;
  const size = 256 / tiles;
  const tones = ['#e4d6bc', '#dfd0b4', '#eadcc4', '#d9c9ac'];

  for (let gy = 0; gy < tiles; gy++) {
    for (let gx = 0; gx < tiles; gx++) {
      const offset = (gy % 2) * (size * 0.5);
      const tx = (gx * size + offset) % 256;
      const ty = gy * size;
      const col = tones[(gx * 3 + gy * 5) % tones.length];

      for (const wrapX of [tx, tx - 256]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(wrapX + 3, ty + 3, size - 6, size - 6, 8);
        ctx.fill();

        // Subtle warm highlight edge
        ctx.strokeStyle = 'rgba(255, 250, 238, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  // Tiny mossy speckles in tile corners
  ctx.fillStyle = 'rgba(116, 152, 92, 0.25)';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.arc((i * 64) % 256, (i * 64 + 32) % 256, 4 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  return toRepeatTexture(c, 3.6, 2.2);
}

/** Layered terracotta shingled roof texture */
export function createRoofShingleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#994e38';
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
      const shade = (r * 3 + k * 7) % 3;
      ctx.fillStyle = shade === 0 ? '#a4563f' : shade === 1 ? '#934a35' : '#ad5e45';
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, colW - 2, rowH - 2, [2, 2, 10, 10]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 30, 18, 0.35)';
      ctx.lineWidth = 1.5;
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

/** Painterly shimmering turquoise forest stream & lotus pond water texture */
export function createWaterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5bb3c7';
  ctx.fillRect(0, 0, 256, 256);

  // Soft caustic water swirls
  for (let i = 0; i < 42; i++) {
    const x = (i * 61) % 256;
    const y = (i * 107) % 256;
    const r = 14 + (i % 5) * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(135, 224, 238, 0.24)' : 'rgba(66, 152, 178, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r * 0.65, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit stylized wave crests
  ctx.strokeStyle = 'rgba(232, 252, 255, 0.36)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const x = (i * 79 + 15) % 256;
    const y = (i * 53 + 23) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 12, y - 5, x + 24, y);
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
