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

/** Soft painterly sunlit meadow grass texture */
export function createGrassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8eb872';
  ctx.fillRect(0, 0, 256, 256);

  // Soft mottled meadow patches
  for (let i = 0; i < 48; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const r = 16 + (i % 4) * 10;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(176, 212, 128, 0.24)' : 'rgba(98, 145, 78, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny hand-painted grass tufts
  ctx.strokeStyle = 'rgba(72, 118, 60, 0.28)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    const x = (i * 53 + 11) % 256;
    const y = (i * 97 + 19) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2, y - 7);
    ctx.moveTo(x + 2, y);
    ctx.lineTo(x + 5, y - 6);
    ctx.stroke();
  }

  return toRepeatTexture(c, 8, 8);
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
