import { getCatById } from '../data/cats.ts';
import { SPECIAL_GUESTS, WEATHER_META } from '../data/extras.ts';
import { getRecipeById } from '../data/recipes.ts';
import {
  COUNTER_ZONE,
  GameEngine,
  PLOT_POSITIONS,
  SEAT_POSITIONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../engine/game.ts';
import type {
  CatAccessoryId,
  CatEntity,
  CropType,
  SpecialGuestEntity,
  TimePhase,
  VisitorEntity,
} from '../types.ts';

interface SkyPalette {
  skyTop: string;
  skyBottom: string;
  hillFar: string;
  hillNear: string;
  meadowTop: string;
  meadowBottom: string;
  ambientOverlay: string;
  isDark: boolean;
}

const PHASE_PALETTES: Record<TimePhase, SkyPalette> = {
  morning: {
    skyTop: '#a9d6e5',
    skyBottom: '#fbe8c8',
    hillFar: '#88b498',
    hillNear: '#6ea178',
    meadowTop: '#94be78',
    meadowBottom: '#78a562',
    ambientOverlay: 'rgba(255, 236, 195, 0.08)',
    isDark: false,
  },
  afternoon: {
    skyTop: '#8ecae6',
    skyBottom: '#f7eed2',
    hillFar: '#7eab89',
    hillNear: '#65986d',
    meadowTop: '#8fb870',
    meadowBottom: '#739e5c',
    ambientOverlay: 'rgba(255, 240, 200, 0.06)',
    isDark: false,
  },
  sunset: {
    skyTop: '#5d6b8e',
    skyBottom: '#f3a67c',
    hillFar: '#706b73',
    hillNear: '#5e6b5e',
    meadowTop: '#8b945d',
    meadowBottom: '#6c794e',
    ambientOverlay: 'rgba(240, 128, 72, 0.16)',
    isDark: true,
  },
  night: {
    skyTop: '#1e2c44',
    skyBottom: '#35506b',
    hillFar: '#2c424d',
    hillNear: '#263f3d',
    meadowTop: '#3a5748',
    meadowBottom: '#2d453b',
    ambientOverlay: 'rgba(22, 36, 62, 0.28)',
    isDark: true,
  },
};

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private engine: GameEngine;

  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private elapsed = 0;
  private hoverWorldX = -999;
  private hoverWorldY = -999;

  constructor(canvas: HTMLCanvasElement, engine: GameEngine) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.engine = engine;
    this.bindPointerEvents();
    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(rect.width * dpr));
    const height = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    // Contain-fit horizontally and vertically so garden, café, and courtyard are always 100% visible
    const scaleX = width / WORLD_WIDTH;
    const scaleY = height / WORLD_HEIGHT;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (width - WORLD_WIDTH * this.scale) * 0.5;
    this.offsetY = (height - WORLD_HEIGHT * this.scale) * 0.52;
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = (clientX - rect.left) * dpr;
    const py = (clientY - rect.top) * dpr;
    return {
      x: (px - this.offsetX) / this.scale,
      y: (py - this.offsetY) / this.scale,
    };
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      const { x, y } = this.screenToWorld(e.clientX, e.clientY);
      this.engine.handleWorldClick(x, y);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const { x, y } = this.screenToWorld(e.clientX, e.clientY);
      this.hoverWorldX = x;
      this.hoverWorldY = y;
      this.canvas.style.cursor = this.isInteractiveAt(x, y) ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hoverWorldX = -999;
      this.hoverWorldY = -999;
      this.canvas.style.cursor = 'default';
    });
  }

  private isInteractiveAt(wx: number, wy: number): boolean {
    if (
      this.engine.specialGuest &&
      this.engine.specialGuest.state === 'waiting' &&
      Math.hypot(wx - this.engine.specialGuest.x, wy - (this.engine.specialGuest.y - 28)) <= 56
    ) {
      return true;
    }
    for (const col of this.engine.collectibles) {
      if (Math.hypot(wx - col.x, wy - col.y) <= 38) return true;
    }
    for (const cat of this.engine.cats) {
      if (Math.hypot(wx - cat.x, wy - (cat.y - 14)) <= 44) return true;
    }
    for (const v of this.engine.visitors) {
      if (v.state === 'waiting' && Math.hypot(wx - v.x, wy - (v.y - 26)) <= 50) return true;
    }
    for (let i = 0; i < this.engine.state.plots.length; i++) {
      if (!this.engine.state.plots[i].unlocked) continue;
      const p = PLOT_POSITIONS[i];
      if (Math.abs(wx - p.x) <= 62 && Math.abs(wy - p.y) <= 44) return true;
    }
    if (
      wx >= COUNTER_ZONE.x &&
      wx <= COUNTER_ZONE.x + COUNTER_ZONE.w &&
      wy >= COUNTER_ZONE.y &&
      wy <= COUNTER_ZONE.y + COUNTER_ZONE.h
    ) {
      return true;
    }
    return false;
  }

  public capturePolaroidDataUrl(): string {
    const out = document.createElement('canvas');
    const padX = 44;
    const padTop = 44;
    const padBottom = 112;
    const photoW = 960;
    const photoH = 624;
    out.width = photoW + padX * 2;
    out.height = photoH + padTop + padBottom;

    const octx = out.getContext('2d');
    if (!octx) return this.canvas.toDataURL('image/png');

    // Warm cream Polaroid paper frame
    octx.fillStyle = '#fcf8ef';
    octx.fillRect(0, 0, out.width, out.height);

    // Subtle film border shadow
    octx.strokeStyle = '#e5dac7';
    octx.lineWidth = 4;
    octx.strokeRect(padX - 2, padTop - 2, photoW + 4, photoH + 4);

    // Draw live café canvas centered into photo frame
    const srcAspect = this.canvas.width / Math.max(1, this.canvas.height);
    const dstAspect = photoW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = this.canvas.width;
    let sh = this.canvas.height;
    if (srcAspect > dstAspect) {
      sw = this.canvas.height * dstAspect;
      sx = (this.canvas.width - sw) * 0.5;
    } else {
      sh = this.canvas.width / dstAspect;
      sy = (this.canvas.height - sh) * 0.5;
    }
    octx.drawImage(this.canvas, sx, sy, sw, sh, padX, padTop, photoW, photoH);

    // Polaroid handwritten caption & stamp
    const wMeta = WEATHER_META[this.engine.getWeather()];
    const today = new Date().toLocaleDateString('zh-CN');
    octx.fillStyle = '#5a3d28';
    octx.font = '700 26px "Noto Serif SC", Georgia, serif';
    octx.textAlign = 'left';
    octx.fillText(
      `森间猫咖 · 第 ${this.engine.state.dayCount} 天 ${wMeta.icon} ${wMeta.name}`,
      padX + 6,
      padTop + photoH + 54,
    );

    octx.fillStyle = '#9a806b';
    octx.font = '500 18px "Noto Sans SC", sans-serif';
    octx.fillText(
      `已招待 ${this.engine.state.stats.totalServed} 位森林访客 · ${this.engine.cats.length} 只猫咪营业中`,
      padX + 6,
      padTop + photoH + 86,
    );

    octx.textAlign = 'right';
    octx.fillText(`KOMOREBI CAFÉ · ${today}`, padX + photoW - 6, padTop + photoH + 68);

    return out.toDataURL('image/png');
  }

  public render(dt: number): void {
    this.elapsed += dt;
    this.resize();

    const ctx = this.ctx;
    const phase = this.engine.getTimePhase();
    const pal = PHASE_PALETTES[phase];

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Seamless full-canvas sky & meadow backdrop so no letterbox bars ever appear
    const horizonPx = this.offsetY + 310 * this.scale;
    const bgSky = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizonPx));
    bgSky.addColorStop(0, pal.skyTop);
    bgSky.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = bgSky;
    ctx.fillRect(0, 0, this.canvas.width, Math.max(0, horizonPx + 4));

    const bgMeadow = ctx.createLinearGradient(0, horizonPx, 0, this.canvas.height);
    bgMeadow.addColorStop(0, pal.meadowTop);
    bgMeadow.addColorStop(1, pal.meadowBottom);
    ctx.fillStyle = bgMeadow;
    ctx.fillRect(0, Math.max(0, horizonPx), this.canvas.width, this.canvas.height - horizonPx + 4);

    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    // 1. Sky, sun/moon, clouds, stars
    this.drawSky(ctx, phase, pal);

    // 2. Distant rolling hills & forest pines
    this.drawHillsAndTrees(ctx, pal);

    // 3. Meadow ground, courtyard stone patio & cobblestone entrance path
    this.drawGroundAndPatio(ctx, pal);

    // 4. Right courtyard decorations (Sakura tree & Wishing fountain)
    this.drawRightCourtyardDecor(ctx, pal);

    // 5. Left Sunlit Garden & optional Glass Greenhouse
    this.drawGarden(ctx, pal);

    // 6. Main Wooden Café Cabin & Serving Counter
    this.drawCafeCabin(ctx, pal);

    // 7. Depth-sorted Patio Tables, Visitors, VIP Guests & Cats
    this.drawDepthSortedScene(ctx);

    // 8. Hanging Rattan Lanterns across the upper yard
    if (this.engine.hasUpgrade('decor_lanterns')) {
      this.drawLanternString(ctx, pal.isDark);
    }

    // 9. Collectibles (Fireflies, Sakura Petals & Snowflakes)
    this.drawCollectibles(ctx);

    // 10. Particles & floating texts
    this.drawParticles(ctx);
    this.drawWeatherForeground(ctx);
    this.drawFloatingTexts(ctx);

    // 11. Subtle warm sunlight rays, weather tint, or shutter flash
    this.drawAtmosphereOverlay(ctx, phase, pal);

    ctx.restore();
  }

  private drawSky(ctx: CanvasRenderingContext2D, phase: TimePhase, pal: SkyPalette): void {
    // Stars at sunset & night
    if (phase === 'night' || phase === 'sunset') {
      const starAlpha = phase === 'night' ? 0.85 : 0.3;
      for (let i = 0; i < 34; i++) {
        const sx = ((i * 197) % (WORLD_WIDTH - 40)) + 20;
        const sy = ((i * 83) % 175) + 18;
        const twinkle = 0.5 + 0.5 * Math.sin(this.elapsed * 2.2 + i * 1.7);
        ctx.fillStyle = `rgba(255, 249, 224, ${starAlpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3 === 0 ? 2.1 : 1.3), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sun or Crescent Moon
    if (phase === 'night') {
      ctx.save();
      ctx.translate(970, 92);
      const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 72);
      glow.addColorStop(0, 'rgba(255, 245, 200, 0.35)');
      glow.addColorStop(1, 'rgba(255, 245, 200, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff5cf';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.skyTop;
      ctx.beginPath();
      ctx.arc(10, -6, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const sunX = phase === 'morning' ? 240 : phase === 'afternoon' ? 370 : 210;
      const sunY = phase === 'sunset' ? 168 : 96;
      const glow = ctx.createRadialGradient(sunX, sunY, 15, sunX, sunY, 110);
      glow.addColorStop(0, phase === 'sunset' ? 'rgba(255, 198, 128, 0.7)' : 'rgba(255, 247, 206, 0.75)');
      glow.addColorStop(1, 'rgba(255, 238, 180, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 110, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = phase === 'sunset' ? '#ffd08a' : '#fff8d6';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft drifting clouds
    const cloudColor =
      phase === 'night'
        ? 'rgba(130, 160, 192, 0.16)'
        : phase === 'sunset'
          ? 'rgba(255, 214, 184, 0.65)'
          : 'rgba(255, 252, 245, 0.78)';
    ctx.fillStyle = cloudColor;
    for (let i = 0; i < 4; i++) {
      const cx = ((this.elapsed * (8 + i * 2) + i * 320) % (WORLD_WIDTH + 220)) - 110;
      const cy = 68 + (i % 2) * 44 + i * 7;
      this.drawCloud(ctx, cx, cy, 0.85 + (i % 3) * 0.2);
    }
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 22 * s, y - 6 * s, 26 * s, 0, Math.PI * 2);
    ctx.arc(x + 48 * s, y, 20 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y + 6 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawHillsAndTrees(ctx: CanvasRenderingContext2D, pal: SkyPalette): void {
    // Far rolling hill
    ctx.fillStyle = pal.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.quadraticCurveTo(220, 185, 480, 245);
    ctx.quadraticCurveTo(790, 165, 1200, 240);
    ctx.lineTo(1200, 340);
    ctx.lineTo(0, 340);
    ctx.closePath();
    ctx.fill();

    // Near wooded hill
    ctx.fillStyle = pal.hillNear;
    ctx.beginPath();
    ctx.moveTo(-600, 325);
    ctx.lineTo(0, 320);
    ctx.quadraticCurveTo(300, 235, 620, 285);
    ctx.quadraticCurveTo(930, 225, 1200, 295);
    ctx.lineTo(1800, 325);
    ctx.lineTo(1800, 380);
    ctx.lineTo(-600, 380);
    ctx.closePath();
    ctx.fill();

    // Soft distant woodland trees along the ridge
    const treePositions = [60, 130, 215, 290, 395, 955, 1020, 1110, 1170];
    for (let i = 0; i < treePositions.length; i++) {
      const tx = treePositions[i];
      const ty = 262 + (i % 3) * 14;
      const sway = Math.sin(this.elapsed * 1.1 + i) * 2;
      ctx.fillStyle = pal.isDark ? '#213837' : '#53825c';
      ctx.beginPath();
      ctx.arc(tx + sway, ty - 26, 26 + (i % 2) * 8, 0, Math.PI * 2);
      ctx.arc(tx - 16 + sway, ty - 14, 18, 0, Math.PI * 2);
      ctx.arc(tx + 16 + sway, ty - 14, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGroundAndPatio(ctx: CanvasRenderingContext2D, pal: SkyPalette): void {
    const meadowGrad = ctx.createLinearGradient(0, 310, 0, WORLD_HEIGHT + 300);
    meadowGrad.addColorStop(0, pal.meadowTop);
    meadowGrad.addColorStop(1, pal.meadowBottom);
    ctx.fillStyle = meadowGrad;
    ctx.fillRect(-600, 310, WORLD_WIDTH + 1200, WORLD_HEIGHT + 400);

    // Subtle sunlit grass patches & wildflowers
    ctx.fillStyle = pal.isDark ? 'rgba(255,255,255,0.04)' : 'rgba(255, 248, 210, 0.14)';
    ctx.beginPath();
    ctx.ellipse(260, 520, 220, 155, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden & warm stone courtyard patio under café seating
    ctx.save();
    ctx.fillStyle = pal.isDark ? '#8b7d6b' : '#dfcfb3';
    this.roundRect(ctx, 455, 420, 485, 255, 34);
    ctx.fill();
    ctx.strokeStyle = pal.isDark ? '#6f6354' : '#cbb694';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Subtle stone tile texture lines
    ctx.strokeStyle = pal.isDark ? 'rgba(60,52,44,0.22)' : 'rgba(173,147,112,0.22)';
    ctx.lineWidth = 2;
    for (let x = 515; x < 920; x += 65) {
      ctx.beginPath();
      ctx.moveTo(x, 425);
      ctx.lineTo(x, 670);
      ctx.stroke();
    }
    for (let y = 475; y < 670; y += 52) {
      ctx.beginPath();
      ctx.moveTo(462, y);
      ctx.lineTo(935, y);
      ctx.stroke();
    }
    ctx.restore();

    // Winding cobblestone walkway from bottom entrance
    const stones = [
      { x: 595, y: 760, rx: 38, ry: 17 },
      { x: 604, y: 722, rx: 35, ry: 15 },
      { x: 592, y: 688, rx: 32, ry: 14 },
      { x: 646, y: 742, rx: 22, ry: 11 },
      { x: 548, y: 734, rx: 20, ry: 11 },
    ];
    for (const s of stones) {
      ctx.fillStyle = pal.isDark ? '#817668' : '#d8cab0';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.isDark ? '#645a4f' : '#bfa989';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Cute meadow flowers
    const flowerSpots = [
      [84, 690], [148, 725], [240, 710], [405, 705], [468, 745],
      [780, 728], [912, 710], [1085, 690], [1132, 540], [82, 365],
    ];
    for (let i = 0; i < flowerSpots.length; i++) {
      const [fx, fy] = flowerSpots[i];
      ctx.fillStyle = pal.isDark ? '#3a6144' : '#5f8f53';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = i % 2 === 0 ? '#fff6d6' : '#f7bfd0';
      ctx.beginPath();
      ctx.arc(fx, fy - 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2be54';
      ctx.beginPath();
      ctx.arc(fx, fy - 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawRightCourtyardDecor(ctx: CanvasRenderingContext2D, pal: SkyPalette): void {
    // 1. Sakura Tree (either small sapling before unlock, or grand blooming sakura!)
    const hasSakura = this.engine.hasUpgrade('decor_sakura');
    const tx = 1055;
    const ty = 440;
    const sway = Math.sin(this.elapsed * 1.4) * 3.5;

    // Ground shadow
    ctx.fillStyle = 'rgba(30, 42, 30, 0.16)';
    ctx.beginPath();
    ctx.ellipse(tx, ty + 8, hasSakura ? 76 : 36, hasSakura ? 22 : 12, 0, 0, Math.PI * 2);
    ctx.fill();

    if (hasSakura) {
      // Trunk
      ctx.fillStyle = '#75513d';
      ctx.beginPath();
      ctx.moveTo(tx - 16, ty + 6);
      ctx.quadraticCurveTo(tx - 10, ty - 60, tx - 8, ty - 118);
      ctx.lineTo(tx + 12, ty - 118);
      ctx.quadraticCurveTo(tx + 10, ty - 60, tx + 20, ty + 6);
      ctx.closePath();
      ctx.fill();

      // Branches
      ctx.strokeStyle = '#75513d';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 95);
      ctx.lineTo(tx - 48, ty - 142);
      ctx.moveTo(tx + 4, ty - 104);
      ctx.lineTo(tx + 54, ty - 140);
      ctx.stroke();

      // Layered pink sakura puffs
      const puffs = [
        { dx: 0, dy: -165, r: 58, c: pal.isDark ? '#c9889e' : '#f8c3d4' },
        { dx: -52, dy: -140, r: 46, c: pal.isDark ? '#ba798f' : '#f4b0c5' },
        { dx: 52, dy: -136, r: 48, c: pal.isDark ? '#c48399' : '#f6b8cc' },
        { dx: -22, dy: -185, r: 42, c: pal.isDark ? '#d99cb1' : '#fcd6e2' },
        { dx: 30, dy: -176, r: 40, c: pal.isDark ? '#d99cb1' : '#fde0e9' },
      ];
      for (const p of puffs) {
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(tx + p.dx + sway, ty + p.dy, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Cute forest bush placeholder
      ctx.fillStyle = '#6c4f3b';
      ctx.fillRect(tx - 4, ty - 34, 8, 38);
      ctx.fillStyle = pal.isDark ? '#3a664b' : '#6ca364';
      ctx.beginPath();
      ctx.arc(tx + sway * 0.5, ty - 48, 28, 0, Math.PI * 2);
      ctx.arc(tx - 18 + sway * 0.5, ty - 36, 20, 0, Math.PI * 2);
      ctx.arc(tx + 18 + sway * 0.5, ty - 36, 20, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Starlight Wishing Fountain
    const fx = 1020;
    const fy = 610;
    if (this.engine.hasUpgrade('decor_fountain')) {
      // Soft magical glow
      const glow = ctx.createRadialGradient(fx, fy - 24, 10, fx, fy - 24, 96);
      glow.addColorStop(0, pal.isDark ? 'rgba(130, 215, 255, 0.36)' : 'rgba(165, 228, 255, 0.24)');
      glow.addColorStop(1, 'rgba(130, 215, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(fx, fy - 24, 96, 0, Math.PI * 2);
      ctx.fill();

      // Basin
      ctx.fillStyle = '#d9d3c7';
      ctx.beginPath();
      ctx.ellipse(fx, fy + 6, 62, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ebe6dc';
      ctx.beginPath();
      ctx.ellipse(fx, fy - 4, 60, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shimmering water pool
      ctx.fillStyle = pal.isDark ? '#4a9ec7' : '#7ecae6';
      ctx.beginPath();
      ctx.ellipse(fx, fy - 4, 50, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ripple ring
      const rip = (this.elapsed * 0.8) % 1;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - rip) * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(fx, fy - 4, 12 + rip * 34, 4 + rip * 11, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Center pedestal & star finial
      ctx.fillStyle = '#e4dfd3';
      ctx.fillRect(fx - 10, fy - 52, 20, 48);
      ctx.beginPath();
      ctx.ellipse(fx, fy - 48, 26, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated water arcs
      ctx.strokeStyle = 'rgba(220, 246, 255, 0.85)';
      ctx.lineWidth = 2.5;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(fx, fy - 62);
        ctx.quadraticCurveTo(fx + dir * 24, fy - 76 + Math.sin(this.elapsed * 6) * 2, fx + dir * 32, fy - 8);
        ctx.stroke();
      }

      // Glowing star tip
      ctx.fillStyle = '#ffe285';
      ctx.beginPath();
      ctx.arc(fx, fy - 66, 6 + Math.sin(this.elapsed * 4) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Cozy mossy garden stones placeholder
      ctx.fillStyle = pal.isDark ? '#6f736d' : '#c6c0b2';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 32, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(fx + 28, fy + 10, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGarden(ctx: CanvasRenderingContext2D, pal: SkyPalette): void {
    const hasGreenhouse = this.engine.hasUpgrade('garden_greenhouse');

    // Optional sunlit glass greenhouse backdrop behind the 4 garden beds
    if (hasGreenhouse) {
      ctx.save();
      ctx.fillStyle = pal.isDark ? 'rgba(180, 224, 240, 0.14)' : 'rgba(245, 252, 255, 0.34)';
      ctx.strokeStyle = pal.isDark ? '#8ea8a6' : '#f2ede0';
      ctx.lineWidth = 4;

      ctx.beginPath();
      ctx.moveTo(88, 650);
      ctx.lineTo(88, 392);
      ctx.quadraticCurveTo(260, 295, 432, 392);
      ctx.lineTo(432, 650);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Greenhouse ribs
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(260, 342);
      ctx.lineTo(260, 650);
      ctx.moveTo(88, 392);
      ctx.lineTo(432, 392);
      ctx.stroke();
      ctx.restore();
    }

    // Wooden fence post accent behind garden
    ctx.fillStyle = '#9c724d';
    for (let x = 96; x <= 424; x += 54) {
      ctx.fillRect(x - 4, 372, 8, 30);
    }
    ctx.fillStyle = '#b4875e';
    ctx.fillRect(92, 382, 336, 6);

    // Draw each of the 4 plots
    for (let i = 0; i < PLOT_POSITIONS.length; i++) {
      const plot = this.engine.state.plots[i];
      const pos = PLOT_POSITIONS[i];
      const hovered =
        plot.unlocked &&
        Math.abs(this.hoverWorldX - pos.x) <= 62 &&
        Math.abs(this.hoverWorldY - pos.y) <= 44;

      ctx.save();
      ctx.translate(pos.x, pos.y);

      if (!plot.unlocked) {
        // Locked plot sign
        ctx.fillStyle = 'rgba(72, 92, 60, 0.25)';
        this.roundRect(ctx, -56, -34, 112, 68, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 250, 235, 0.35)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = pal.isDark ? '#d9decb' : '#f8f5ea';
        ctx.font = '600 13px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('待开辟花圃', 0, 5);
        ctx.restore();
        continue;
      }

      // Hover ring
      if (hovered) {
        ctx.strokeStyle = 'rgba(255, 245, 200, 0.85)';
        ctx.lineWidth = 3;
        this.roundRect(ctx, -63, -41, 126, 82, 17);
        ctx.stroke();
      }

      // Raised timber bed frame
      ctx.fillStyle = '#8b5e3c';
      this.roundRect(ctx, -58, -32, 116, 70, 14);
      ctx.fill();
      ctx.fillStyle = '#a8754d';
      this.roundRect(ctx, -58, -36, 116, 66, 14);
      ctx.fill();

      // Rich soil
      ctx.fillStyle = plot.waterBoost > 0 ? '#4e3729' : '#664835';
      this.roundRect(ctx, -49, -27, 98, 48, 10);
      ctx.fill();

      // Draw growing plants inside the plot
      this.drawCropPlants(ctx, plot.crop, plot.progress);

      // Growth progress bar or ripe shimmer badge
      if (plot.progress >= 1) {
        const bob = Math.sin(this.elapsed * 4.5 + i) * 3;
        ctx.fillStyle = '#fff9e6';
        this.roundRect(ctx, -34, -58 + bob, 68, 22, 11);
        ctx.fill();
        ctx.strokeStyle = '#e5a93c';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#9c5a18';
        ctx.font = '700 11px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('可采摘 ✨', 0, -43 + bob);
      } else {
        ctx.fillStyle = 'rgba(30, 22, 16, 0.4)';
        this.roundRect(ctx, -34, 24, 68, 6, 3);
        ctx.fill();
        ctx.fillStyle = plot.waterBoost > 0 ? '#74c6e3' : '#96d178';
        this.roundRect(ctx, -34, 24, 68 * plot.progress, 6, 3);
        ctx.fill();
      }

      ctx.restore();
    }

    // Sprinkler water pulse ring
    if (this.engine.sprinklerPulse > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(130, 210, 240, ${this.engine.sprinklerPulse * 0.7})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(260, 520, (1 - this.engine.sprinklerPulse) * 180 + 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawCropPlants(ctx: CanvasRenderingContext2D, crop: CropType, progress: number): void {
    const spots = [
      { x: -24, y: -4 },
      { x: 0, y: 2 },
      { x: 24, y: -4 },
    ];
    const scale = 0.35 + progress * 0.72;
    const sway = Math.sin(this.elapsed * 2.4) * 1.6;

    for (const s of spots) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(scale, scale);

      // Leafy bush base
      ctx.fillStyle = crop === 'matcha' ? '#67b060' : '#4d8a54';
      ctx.beginPath();
      ctx.arc(sway, -8, 12, 0, Math.PI * 2);
      ctx.arc(-8 + sway * 0.5, -2, 9, 0, Math.PI * 2);
      ctx.arc(8 + sway * 0.5, -2, 9, 0, Math.PI * 2);
      ctx.fill();

      // Ripe fruits/flowers when progress > 0.55
      if (progress > 0.55) {
        if (crop === 'coffee') {
          ctx.fillStyle = '#c84b31';
          ctx.beginPath();
          ctx.arc(-4 + sway, -9, 3.6, 0, Math.PI * 2);
          ctx.arc(5 + sway, -5, 3.6, 0, Math.PI * 2);
          ctx.arc(0 + sway, -14, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (crop === 'berry') {
          ctx.fillStyle = '#e8556d';
          ctx.beginPath();
          ctx.arc(-5 + sway, -7, 4.2, 0, Math.PI * 2);
          ctx.arc(5 + sway, -10, 4.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (crop === 'matcha') {
          ctx.fillStyle = '#a8e070';
          ctx.beginPath();
          ctx.ellipse(-3 + sway, -14, 5, 3, -0.4, 0, Math.PI * 2);
          ctx.ellipse(5 + sway, -12, 5, 3, 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Honey blossoms
          ctx.fillStyle = '#ffd65c';
          ctx.beginPath();
          ctx.arc(-4 + sway, -11, 4.5, 0, Math.PI * 2);
          ctx.arc(5 + sway, -8, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff9df';
          ctx.beginPath();
          ctx.arc(-4 + sway, -11, 1.8, 0, Math.PI * 2);
          ctx.arc(5 + sway, -8, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawCafeCabin(ctx: CanvasRenderingContext2D, pal: SkyPalette): void {
    const bounce = Math.sin(this.engine.counterBounce * Math.PI) * 4;
    const hoveredCounter =
      this.hoverWorldX >= COUNTER_ZONE.x &&
      this.hoverWorldX <= COUNTER_ZONE.x + COUNTER_ZONE.w &&
      this.hoverWorldY >= COUNTER_ZONE.y &&
      this.hoverWorldY <= COUNTER_ZONE.y + COUNTER_ZONE.h;

    ctx.save();

    // Cabin drop shadow
    ctx.fillStyle = 'rgba(38, 30, 22, 0.16)';
    this.roundRect(ctx, 476, 412, 434, 24, 12);
    ctx.fill();

    // Brick chimney on right roof
    ctx.fillStyle = '#b4674f';
    ctx.fillRect(822, 126, 38, 72);
    ctx.fillStyle = '#9b553f';
    ctx.fillRect(817, 122, 48, 10);

    // Main warm timber cottage wall
    ctx.fillStyle = pal.isDark ? '#d2be9f' : '#f6ead4';
    this.roundRect(ctx, 488, 225, 408, 198, 14);
    ctx.fill();
    ctx.strokeStyle = '#8b5e3c';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Timber framing pillars
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(496, 228, 14, 192);
    ctx.fillRect(874, 228, 14, 192);

    // Interior cozy window backdrop behind the serving counter
    const windowGlow = ctx.createLinearGradient(520, 260, 520, 380);
    windowGlow.addColorStop(0, pal.isDark ? '#f5b858' : '#ffe6b5');
    windowGlow.addColorStop(1, pal.isDark ? '#d9883a' : '#f2c88f');
    ctx.fillStyle = windowGlow;
    this.roundRect(ctx, 524, 286, 336, 90, 10);
    ctx.fill();

    // Interior shelves silhouette
    ctx.fillStyle = 'rgba(130, 78, 42, 0.25)';
    ctx.fillRect(540, 314, 304, 6);
    ctx.fillRect(540, 344, 304, 6);

    // Cozy shingled sloped roof
    ctx.fillStyle = '#9c523b';
    ctx.beginPath();
    ctx.moveTo(456, 244);
    ctx.lineTo(526, 148);
    ctx.lineTo(858, 148);
    ctx.lineTo(928, 244);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#733827';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Roof shingle highlight lines
    ctx.strokeStyle = 'rgba(255, 228, 200, 0.2)';
    ctx.lineWidth = 2;
    for (let y = 172; y <= 228; y += 18) {
      ctx.beginPath();
      ctx.moveTo(492, y);
      ctx.lineTo(892, y);
      ctx.stroke();
    }

    // Cat-ear wooden signboard on roof
    ctx.save();
    ctx.translate(692, 196);
    ctx.fillStyle = '#fff5df';
    this.roundRect(ctx, -78, -24, 156, 46, 12);
    ctx.fill();
    ctx.strokeStyle = '#8b5e3c';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Little cat ears on signboard
    ctx.fillStyle = '#8b5e3c';
    ctx.beginPath();
    ctx.moveTo(-48, -24);
    ctx.lineTo(-38, -38);
    ctx.lineTo(-26, -24);
    ctx.moveTo(48, -24);
    ctx.lineTo(38, -38);
    ctx.lineTo(26, -24);
    ctx.fill();

    ctx.fillStyle = '#6b4226';
    ctx.font = '700 20px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('森 间 猫 咖', 0, 7);
    ctx.restore();

    // Scalloped cream-and-terracotta striped awning
    const stripes = 10;
    const awX = 486;
    const awW = 412;
    const sw = awW / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#d87454' : '#fdf5e6';
      ctx.beginPath();
      ctx.moveTo(awX + i * sw, 248);
      ctx.lineTo(awX + (i + 1) * sw, 248);
      ctx.lineTo(awX + (i + 1) * sw, 286);
      ctx.arc(awX + (i + 0.5) * sw, 286, sw * 0.5, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }

    // Serving counter with bounce feedback
    ctx.save();
    ctx.translate(0, -bounce);

    if (hoveredCounter) {
      ctx.strokeStyle = 'rgba(255, 246, 200, 0.9)';
      ctx.lineWidth = 3.5;
      this.roundRect(ctx, 502, 356, 380, 74, 12);
      ctx.stroke();
    }

    // Counter base
    ctx.fillStyle = '#a46d44';
    this.roundRect(ctx, 508, 368, 368, 56, 10);
    ctx.fill();
    // Counter wood slats
    ctx.strokeStyle = 'rgba(92, 56, 30, 0.35)';
    ctx.lineWidth = 2;
    for (let x = 536; x < 866; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 376);
      ctx.lineTo(x, 420);
      ctx.stroke();
    }
    // Countertop plank
    ctx.fillStyle = '#d29d6a';
    this.roundRect(ctx, 500, 356, 384, 18, 7);
    ctx.fill();

    // Counter Equipment (visibly evolves with upgrades!)
    // 1. Coffee brewer / Vintage Espresso Machine
    if (this.engine.hasUpgrade('craft_espresso')) {
      ctx.fillStyle = '#c25444';
      this.roundRect(ctx, 588, 314, 52, 42, 8);
      ctx.fill();
      ctx.fillStyle = '#e7dfd3';
      ctx.fillRect(596, 326, 36, 16);
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(606, 344, 16, 12);
    } else {
      // Copper pour-over kettle
      ctx.fillStyle = '#c97b42';
      ctx.beginPath();
      ctx.arc(614, 342, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b4e24';
      ctx.fillRect(606, 324, 16, 6);
    }

    // 2. Matcha bowl (if unlocked)
    if (this.engine.hasUpgrade('craft_matcha')) {
      ctx.fillStyle = '#3b4a3e';
      ctx.beginPath();
      ctx.arc(672, 347, 11, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#88bf69';
      ctx.beginPath();
      ctx.ellipse(672, 346, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Glass Pastry Cloche (if craft_bakery unlocked)
    if (this.engine.hasUpgrade('craft_bakery')) {
      ctx.fillStyle = '#f2d9b8';
      ctx.fillRect(706, 351, 48, 5);
      ctx.fillStyle = '#d98e46';
      ctx.beginPath();
      ctx.ellipse(722, 346, 10, 6, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4b6bd';
      ctx.beginPath();
      ctx.arc(738, 345, 7, 0, Math.PI * 2);
      ctx.fill();
      // Glass dome
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(730, 351, 22, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Starlight Special Decanter (if craft_starlight unlocked)
    if (this.engine.hasUpgrade('craft_starlight')) {
      const starGlow = ctx.createRadialGradient(786, 338, 3, 786, 338, 28);
      starGlow.addColorStop(0, 'rgba(155, 195, 255, 0.75)');
      starGlow.addColorStop(1, 'rgba(155, 195, 255, 0)');
      ctx.fillStyle = starGlow;
      ctx.beginPath();
      ctx.arc(786, 338, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#7ea6f2';
      ctx.beginPath();
      ctx.arc(786, 342, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe585';
      ctx.beginPath();
      ctx.arc(786, 342, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Spinning Vintage Vinyl Player (if decor_vinyl unlocked)
    if (this.engine.hasUpgrade('decor_vinyl')) {
      ctx.fillStyle = '#6f472d';
      this.roundRect(ctx, 818, 338, 42, 18, 4);
      ctx.fill();
      ctx.save();
      ctx.translate(839, 337);
      ctx.scale(1, 0.38);
      ctx.rotate(this.elapsed * 3);
      ctx.fillStyle = '#252429';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d97855';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Floating music note above vinyl
      const noteY = 318 - ((this.elapsed * 16) % 24);
      const noteAlpha = 1 - ((this.elapsed * 16) % 24) / 24;
      ctx.fillStyle = `rgba(255, 240, 190, ${noteAlpha})`;
      ctx.font = '700 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♪', 840 + Math.sin(this.elapsed * 3) * 6, noteY);
    }

    // Subtle interactive hint tag when hovering counter
    if (hoveredCounter) {
      ctx.fillStyle = '#fff9ea';
      this.roundRect(ctx, 632, 384, 120, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#8b4e24';
      ctx.font = '700 12px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`点击手冲 +${this.engine.getBrewClickValue()}🪙`, 692, 400);
    }

    ctx.restore();
    ctx.restore();
  }

  private drawDepthSortedScene(ctx: CanvasRenderingContext2D): void {
    type DrawItem = { y: number; draw: () => void };
    const items: DrawItem[] = [];

    // Patio tables
    for (let i = 0; i < SEAT_POSITIONS.length; i++) {
      const seat = SEAT_POSITIONS[i];
      items.push({
        y: seat.y + 8,
        draw: () => this.drawPatioTable(ctx, seat.x, seat.y + 12),
      });
    }

    // Visitors
    for (const v of this.engine.visitors) {
      items.push({
        y: v.y,
        draw: () => this.drawVisitor(ctx, v),
      });
    }

    // Cats
    for (const c of this.engine.cats) {
      items.push({
        y: c.y,
        draw: () => this.drawCat(ctx, c),
      });
    }

    // VIP Special Guest
    if (this.engine.specialGuest) {
      const g = this.engine.specialGuest;
      items.push({
        y: g.y,
        draw: () => this.drawSpecialGuest(ctx, g),
      });
    }

    items.sort((a, b) => a.y - b.y);
    for (const item of items) {
      item.draw();
    }
  }

  private drawPatioTable(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);

    // Table shadow
    ctx.fillStyle = 'rgba(46, 36, 26, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 18, 36, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cushion behind table (where visitor sits)
    ctx.fillStyle = '#e29472';
    ctx.beginPath();
    ctx.ellipse(0, -14, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Table leg
    ctx.fillStyle = '#865a38';
    ctx.fillRect(-5, -2, 10, 20);

    // Round wooden tabletop
    ctx.fillStyle = '#bc8554';
    ctx.beginPath();
    ctx.ellipse(0, -2, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7a574';
    ctx.beginPath();
    ctx.ellipse(0, -5, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny table centerpiece bud vase
    ctx.fillStyle = '#f6efe2';
    ctx.fillRect(-3, -15, 6, 9);
    ctx.fillStyle = '#e88b98';
    ctx.beginPath();
    ctx.arc(0, -17, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawCat(ctx: CanvasRenderingContext2D, cat: CatEntity): void {
    const def = getCatById(cat.id);
    if (!def) return;

    const bob =
      cat.state === 'walk'
        ? Math.abs(Math.sin(cat.walkPhase)) * 4
        : Math.sin(this.elapsed * 2.5 + cat.x) * 1.2;

    const isHovered = Math.hypot(this.hoverWorldX - cat.x, this.hoverWorldY - (cat.y - 14)) <= 42;

    ctx.save();
    ctx.translate(cat.x, cat.y - cat.bounceY - bob);

    // Ground shadow
    ctx.fillStyle = 'rgba(38, 30, 22, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 10 + cat.bounceY + bob, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isHovered) {
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -12, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    const sq = Math.sin(cat.squash * Math.PI);
    ctx.scale(cat.facing * (1 + sq * 0.22), 1 - sq * 0.16);

    // Wagging tail
    const tailWag = Math.sin(this.elapsed * (cat.state === 'happy' ? 12 : 3.5)) * 7;
    ctx.strokeStyle = def.primaryColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-28, -8 + tailWag, -24, -22 + tailWag * 0.6);
    ctx.stroke();

    // Plump oval body
    ctx.fillStyle = def.primaryColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly patch
    ctx.fillStyle = def.secondaryColor;
    ctx.beginPath();
    ctx.ellipse(4, 3, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Little paws
    ctx.fillStyle = def.secondaryColor;
    ctx.beginPath();
    ctx.arc(-8, 10, 4.5, 0, Math.PI * 2);
    ctx.arc(8, 10, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = def.primaryColor;
    ctx.beginPath();
    ctx.arc(8, -15, 16, 0, Math.PI * 2);
    ctx.fill();

    // Calico / tabby markings
    if (cat.id === 'mochi') {
      ctx.fillStyle = def.accentColor;
      ctx.fillRect(5, -30, 2.5, 6);
      ctx.fillRect(9, -31, 2.5, 7);
      ctx.fillRect(13, -30, 2.5, 6);
    } else if (cat.id === 'dango') {
      ctx.fillStyle = def.secondaryColor;
      ctx.beginPath();
      ctx.arc(1, -20, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = def.accentColor;
      ctx.beginPath();
      ctx.arc(16, -21, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (cat.id === 'oreo') {
      ctx.fillStyle = def.secondaryColor;
      ctx.beginPath();
      ctx.arc(10, -10, 9, 0, Math.PI);
      ctx.fill();
    }

    // Ears
    ctx.fillStyle = def.primaryColor;
    ctx.beginPath();
    ctx.moveTo(-4, -23);
    ctx.lineTo(-2, -36);
    ctx.lineTo(7, -27);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(10, -27);
    ctx.lineTo(19, -36);
    ctx.lineTo(22, -22);
    ctx.closePath();
    ctx.fill();

    // Inner ears
    ctx.fillStyle = def.earInner;
    ctx.beginPath();
    ctx.moveTo(-2, -25);
    ctx.lineTo(-1, -32);
    ctx.lineTo(4, -27);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(13, -27);
    ctx.lineTo(18, -32);
    ctx.lineTo(20, -24);
    ctx.closePath();
    ctx.fill();

    // Eyes (happy ^ ^, sleeping - -, blinking, or bright open)
    const isBlinking = cat.blinkTimer < 0;
    if (cat.state === 'happy') {
      ctx.strokeStyle = cat.id === 'soot' ? '#ffe07a' : '#2e241d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(4, -15, 3.2, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(15, -15, 3.2, Math.PI, 0);
      ctx.stroke();
    } else if (cat.state === 'sleep' || isBlinking) {
      ctx.strokeStyle = cat.id === 'soot' ? '#ffe07a' : '#3d2f26';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(1, -15);
      ctx.lineTo(7, -15);
      ctx.moveTo(12, -15);
      ctx.lineTo(18, -15);
      ctx.stroke();
    } else {
      ctx.fillStyle = cat.id === 'soot' ? '#ffd95e' : cat.id === 'cloud' ? '#6ca8d9' : '#2b211a';
      ctx.beginPath();
      ctx.arc(4, -15, 2.7, 0, Math.PI * 2);
      ctx.arc(15, -15, 2.7, 0, Math.PI * 2);
      ctx.fill();
      // Eye sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4.8, -16, 1, 0, Math.PI * 2);
      ctx.arc(15.8, -16, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks & tiny nose
    ctx.fillStyle = 'rgba(240, 130, 140, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, -11, 3.5, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(19, -11, 3.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea8d8d';
    ctx.beginPath();
    ctx.arc(10, -12, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Equipped Head Accessory!
    const acc = this.engine.state.catAccessories[cat.id] ?? 'none';
    if (acc !== 'none') {
      this.drawCatAccessory(ctx, acc);
    }

    ctx.restore();

    // Name pill on hover
    const displayName = this.engine.getCatDisplayName(cat.id);
    if (isHovered && !cat.speechText) {
      ctx.font = '700 11px "Noto Sans SC", sans-serif';
      const label = `摸摸${displayName} 💖`;
      const pillW = Math.max(76, ctx.measureText(label).width + 20);
      ctx.fillStyle = 'rgba(255, 250, 240, 0.94)';
      this.roundRect(ctx, -pillW / 2, -62, pillW, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#734a2d';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -47);
    }

    // Sleeping Zzz
    if (cat.state === 'sleep' && !cat.speechText) {
      const zOff = (this.elapsed * 12) % 14;
      ctx.fillStyle = 'rgba(255, 252, 242, 0.85)';
      ctx.font = '700 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('z', 22, -32 - zOff);
    }

    // Cute speech bubble when petted
    if (cat.speechText) {
      ctx.font = '600 12px "Noto Sans SC", sans-serif';
      const w = Math.max(76, ctx.measureText(cat.speechText).width + 22);
      ctx.fillStyle = 'rgba(255, 252, 245, 0.96)';
      this.roundRect(ctx, -w / 2, -72, w, 26, 13);
      ctx.fill();
      ctx.strokeStyle = '#e6c6a3';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#6c4428';
      ctx.textAlign = 'center';
      ctx.fillText(cat.speechText, 0, -55);
    }

    ctx.restore();
  }

  private drawCatAccessory(ctx: CanvasRenderingContext2D, acc: CatAccessoryId): void {
    ctx.save();
    ctx.translate(9, -31);

    if (acc === 'leaf') {
      ctx.strokeStyle = '#4e8a4e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(2, -5, 7, -8);
      ctx.stroke();
      ctx.fillStyle = '#7bc46a';
      ctx.beginPath();
      ctx.ellipse(5, -7, 6.5, 3.6, -0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (acc === 'ribbon') {
      ctx.fillStyle = '#eb6b7f';
      ctx.beginPath();
      ctx.ellipse(-5, -1, 5.5, 3.6, -0.3, 0, Math.PI * 2);
      ctx.ellipse(5, -1, 5.5, 3.6, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd1dc';
      ctx.beginPath();
      ctx.arc(0, -1, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (acc === 'beret') {
      ctx.fillStyle = '#9e5435';
      ctx.beginPath();
      ctx.ellipse(-1, -1, 13, 5.8, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6c3620';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -6);
      ctx.lineTo(-4, -10);
      ctx.stroke();
    } else if (acc === 'chef') {
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = '#dfd6c8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-5, -8, 6, 0, Math.PI * 2);
      ctx.arc(0, -11, 7, 0, Math.PI * 2);
      ctx.arc(5, -8, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-8, -6, 16, 7);
      ctx.strokeRect(-8, -6, 16, 7);
    } else if (acc === 'flower') {
      ctx.translate(6, 2);
      ctx.fillStyle = '#f8a8c0';
      for (let i = 0; i < 5; i++) {
        const ang = (Math.PI * 2 * i) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 4, Math.sin(ang) * 4, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe37a';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (acc === 'crown') {
      ctx.fillStyle = '#f5c249';
      ctx.strokeStyle = '#c48d1e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-8, 1);
      ctx.lineTo(-9, -9);
      ctx.lineTo(-3, -4);
      ctx.lineTo(0, -11);
      ctx.lineTo(3, -4);
      ctx.lineTo(9, -9);
      ctx.lineTo(8, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e85a6b';
      ctx.beginPath();
      ctx.arc(0, -3, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSpecialGuest(ctx: CanvasRenderingContext2D, g: SpecialGuestEntity): void {
    const def = SPECIAL_GUESTS[g.id];
    const bob =
      g.state !== 'waiting'
        ? Math.abs(Math.sin(g.walkPhase)) * 6
        : Math.sin(this.elapsed * 3) * 2;
    const isHovered =
      g.state === 'waiting' && Math.hypot(this.hoverWorldX - g.x, this.hoverWorldY - (g.y - 28)) <= 56;

    ctx.save();
    ctx.translate(g.x, g.y - g.bounceY - bob);

    // Warm golden aura around VIP guest
    if (g.state === 'waiting') {
      const aura = ctx.createRadialGradient(0, -24, 6, 0, -24, 52);
      aura.addColorStop(0, 'rgba(255, 224, 128, 0.45)');
      aura.addColorStop(1, 'rgba(255, 224, 128, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -24, 52, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(38, 30, 22, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 8 + g.bounceY + bob, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isHovered) {
      ctx.strokeStyle = '#ffe58a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -24, 36, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (g.id === 'owl_poet') {
      // Snowy Owl Poet with top hat & golden glasses
      ctx.fillStyle = '#485a73';
      this.roundRect(ctx, -18, -26, 36, 30, 14);
      ctx.fill();
      ctx.fillStyle = '#f8f5ee';
      ctx.beginPath();
      ctx.arc(0, -37, 17, 0, Math.PI * 2);
      ctx.fill();
      // Top hat
      ctx.fillStyle = '#332f3a';
      ctx.fillRect(-14, -55, 28, 4);
      ctx.fillRect(-9, -69, 18, 15);
      ctx.fillStyle = '#d89b44';
      ctx.fillRect(-9, -58, 18, 3);
      // Glasses & beak
      ctx.strokeStyle = '#d49a38';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-6, -37, 4.5, 0, Math.PI * 2);
      ctx.arc(6, -37, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e5a23c';
      ctx.beginPath();
      ctx.moveTo(-3, -33);
      ctx.lineTo(3, -33);
      ctx.lineTo(0, -28);
      ctx.closePath();
      ctx.fill();
    } else if (g.id === 'deer_postman') {
      // Fawn Deer Postman with antlers & green cap
      ctx.fillStyle = '#4b825a';
      this.roundRect(ctx, -17, -26, 34, 30, 12);
      ctx.fill();
      // Mail satchel strap
      ctx.strokeStyle = '#8b5732';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-12, -24);
      ctx.lineTo(13, -4);
      ctx.stroke();
      // Head
      ctx.fillStyle = '#d39762';
      ctx.beginPath();
      ctx.arc(0, -37, 16, 0, Math.PI * 2);
      ctx.fill();
      // Little antlers
      ctx.strokeStyle = '#734b2f';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-7, -50);
      ctx.lineTo(-13, -64);
      ctx.moveTo(-10, -58);
      ctx.lineTo(-5, -63);
      ctx.moveTo(7, -50);
      ctx.lineTo(13, -64);
      ctx.moveTo(10, -58);
      ctx.lineTo(5, -63);
      ctx.stroke();
      // Postman cap
      ctx.fillStyle = '#3f734e';
      ctx.beginPath();
      ctx.arc(0, -49, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-11, -50, 22, 3);
      // Eyes & white spots
      ctx.fillStyle = '#2d2118';
      ctx.beginPath();
      ctx.arc(-5.5, -36, 2.3, 0, Math.PI * 2);
      ctx.arc(5.5, -36, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Raccoon Food Critic with red bow tie
      ctx.fillStyle = '#6f6b69';
      this.roundRect(ctx, -17, -26, 34, 30, 13);
      ctx.fill();
      // Red bowtie
      ctx.fillStyle = '#d94d4d';
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(-8, -25);
      ctx.lineTo(-8, -17);
      ctx.closePath();
      ctx.moveTo(0, -21);
      ctx.lineTo(8, -25);
      ctx.lineTo(8, -17);
      ctx.closePath();
      ctx.fill();
      // Head + raccoon mask
      ctx.fillStyle = '#9c9691';
      ctx.beginPath();
      ctx.arc(0, -37, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3635';
      ctx.beginPath();
      ctx.ellipse(-6, -37, 6.5, 4.5, -0.2, 0, Math.PI * 2);
      ctx.ellipse(6, -37, 6.5, 4.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-6, -37, 2, 0, Math.PI * 2);
      ctx.arc(6, -37, 2, 0, Math.PI * 2);
      ctx.fill();
      // Rounded ears
      ctx.fillStyle = '#736e6a';
      ctx.beginPath();
      ctx.arc(-12, -49, 5.5, 0, Math.PI * 2);
      ctx.arc(12, -49, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing VIP interaction pill above head
    if (g.state === 'waiting') {
      const pulse = Math.sin(this.elapsed * 5.5) * 3;
      ctx.fillStyle = '#fff9e6';
      this.roundRect(ctx, -52, -98 + pulse, 104, 26, 13);
      ctx.fill();
      ctx.strokeStyle = '#e5a432';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#8b4e16';
      ctx.font = '700 12px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`点我接待 ${def.icon}`, 0, -81 + pulse);
    }

    ctx.restore();
  }

  private drawVisitor(ctx: CanvasRenderingContext2D, v: VisitorEntity): void {
    const bob =
      v.state === 'entering' || v.state === 'leaving'
        ? Math.abs(Math.sin(v.walkPhase)) * 5
        : Math.sin(this.elapsed * 2 + v.uid) * 1;

    const paletteMap = {
      shiba: { fur: '#df9d57', face: '#fff4e0', scarf: '#c95e4f' },
      fox: { fur: '#d46c3b', face: '#fff3e2', scarf: '#4e8a5e' },
      bunny: { fur: '#f5efe6', face: '#ffffff', scarf: '#e3909b' },
      bear: { fur: '#8f6346', face: '#d8b796', scarf: '#58859e' },
      owl: { fur: '#7d6b5e', face: '#ede3d5', scarf: '#d49a42' },
    }[v.species];

    ctx.save();
    ctx.translate(v.x, v.y - bob);

    // Shadow
    ctx.fillStyle = 'rgba(38, 30, 22, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 6 + bob, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cozy coat / body
    ctx.fillStyle = paletteMap.scarf;
    this.roundRect(ctx, -15, -24, 30, 28, 12);
    ctx.fill();

    // Head
    ctx.fillStyle = paletteMap.fur;
    ctx.beginPath();
    ctx.arc(0, -34, 16, 0, Math.PI * 2);
    ctx.fill();

    // Species ears
    if (v.species === 'bunny') {
      ctx.fillStyle = paletteMap.fur;
      ctx.beginPath();
      ctx.ellipse(-7, -56, 4.5, 13, -0.1, 0, Math.PI * 2);
      ctx.ellipse(7, -56, 4.5, 13, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2b8c0';
      ctx.beginPath();
      ctx.ellipse(-7, -56, 2.2, 8, -0.1, 0, Math.PI * 2);
      ctx.ellipse(7, -56, 2.2, 8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (v.species === 'bear') {
      ctx.fillStyle = paletteMap.fur;
      ctx.beginPath();
      ctx.arc(-12, -46, 6, 0, Math.PI * 2);
      ctx.arc(12, -46, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Pointed ears (shiba, fox, owl tufts)
      ctx.fillStyle = paletteMap.fur;
      ctx.beginPath();
      ctx.moveTo(-13, -44);
      ctx.lineTo(-9, -56);
      ctx.lineTo(-2, -47);
      ctx.moveTo(13, -44);
      ctx.lineTo(9, -56);
      ctx.lineTo(2, -47);
      ctx.fill();
    }

    // Inner face muzzle
    ctx.fillStyle = paletteMap.face;
    ctx.beginPath();
    ctx.ellipse(0, -30, 10, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    if (v.state === 'drinking') {
      ctx.strokeStyle = '#3b2b20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-5, -35, 2.8, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(5, -35, 2.8, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#2e221b';
      ctx.beginPath();
      ctx.arc(-5.5, -35, 2.3, 0, Math.PI * 2);
      ctx.arc(5.5, -35, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tiny nose / beak
    ctx.fillStyle = v.species === 'owl' ? '#e5a23c' : '#4a3529';
    ctx.beginPath();
    ctx.arc(0, -31, 2, 0, Math.PI * 2);
    ctx.fill();

    // If waiting for order: show clickable order bubble with progress ring!
    if (v.state === 'waiting') {
      const recipe = getRecipeById(v.orderRecipeId);
      const pulse = Math.sin(this.elapsed * 5) * 2;
      ctx.save();
      ctx.translate(0, -76 + pulse);

      ctx.fillStyle = 'rgba(255, 252, 244, 0.96)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      // Progress ring
      ctx.strokeStyle = '#ece2d0';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#d9843b';
      ctx.beginPath();
      ctx.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v.waitProgress);
      ctx.stroke();

      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(recipe?.icon ?? '☕', 0, 1);
      ctx.restore();
    } else if (v.state === 'drinking') {
      // Holding a steaming cup!
      ctx.fillStyle = '#fff8ec';
      this.roundRect(ctx, 10, -18, 10, 10, 3);
      ctx.fill();
      ctx.strokeStyle = '#b97848';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLanternString(ctx: CanvasRenderingContext2D, isDark: boolean): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(84, 58, 40, 0.72)';
    ctx.lineWidth = 2;

    const span = [
      { x1: 110, y1: 350, x2: 492, y2: 248 },
      { x1: 888, y1: 248, x2: 1080, y2: 315 },
    ];

    for (const seg of span) {
      const midX = (seg.x1 + seg.x2) * 0.5;
      const midY = (seg.y1 + seg.y2) * 0.5 + 34;

      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.quadraticCurveTo(midX, midY, seg.x2, seg.y2);
      ctx.stroke();

      for (let i = 1; i <= 3; i++) {
        const t = i / 4;
        const lx =
          (1 - t) * (1 - t) * seg.x1 + 2 * (1 - t) * t * midX + t * t * seg.x2;
        const ly =
          (1 - t) * (1 - t) * seg.y1 + 2 * (1 - t) * t * midY + t * t * seg.y2;
        const swing = Math.sin(this.elapsed * 2 + i * 1.4) * 3;

        // Warm radial light halo
        const haloR = isDark ? 56 : 26;
        const glow = ctx.createRadialGradient(lx + swing, ly + 12, 3, lx + swing, ly + 12, haloR);
        glow.addColorStop(0, isDark ? 'rgba(255, 206, 112, 0.55)' : 'rgba(255, 214, 130, 0.28)');
        glow.addColorStop(1, 'rgba(255, 206, 112, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx + swing, ly + 12, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Lantern body
        ctx.fillStyle = isDark ? '#ffd37a' : '#f2b76b';
        ctx.beginPath();
        ctx.ellipse(lx + swing, ly + 12, 9, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9e5d2c';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawCollectibles(ctx: CanvasRenderingContext2D): void {
    for (const c of this.engine.collectibles) {
      ctx.save();
      ctx.translate(c.x, c.y);

      if (c.kind === 'firefly') {
        const pulse = 0.75 + 0.25 * Math.sin(this.elapsed * 6 + c.phase);
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * pulse);
        glow.addColorStop(0, 'rgba(255, 240, 145, 0.95)');
        glow.addColorStop(1, 'rgba(255, 232, 120, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'snowflake') {
        ctx.rotate(this.elapsed * 1.2 + c.phase);
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
        glow.addColorStop(0, 'rgba(210, 240, 255, 0.85)');
        glow.addColorStop(1, 'rgba(210, 240, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        for (let arm = 0; arm < 3; arm++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(-8, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();
        }
      } else {
        // Drifting glowing sakura petal
        ctx.rotate(Math.sin(c.phase) * 0.8);
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
        glow.addColorStop(0, 'rgba(255, 198, 218, 0.65)');
        glow.addColorStop(1, 'rgba(255, 198, 218, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffd1e0';
        ctx.beginPath();
        ctx.ellipse(0, 0, 8, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.engine.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'heart') {
        ctx.fillStyle = p.color;
        const s = p.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(0, s);
        ctx.bezierCurveTo(-s * 1.4, -s * 0.4, -s * 0.7, -s * 1.4, 0, -s * 0.4);
        ctx.bezierCurveTo(s * 0.7, -s * 1.4, s * 1.4, -s * 0.4, 0, s);
        ctx.fill();
      } else if (p.kind === 'steam') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 + p.life * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'leaf' || p.kind === 'petal') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ripple') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'snow') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawWeatherForeground(ctx: CanvasRenderingContext2D): void {
    const weather = this.engine.getWeather();
    if (weather === 'rainy') {
      ctx.save();
      ctx.strokeStyle = 'rgba(218, 238, 255, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 64; i++) {
        const seedX = (i * 97) % (WORLD_WIDTH + 200);
        const speed = 520 + (i % 5) * 65;
        const ry = ((this.elapsed * speed + i * 73) % (WORLD_HEIGHT + 240)) - 120;
        const rx = seedX - ry * 0.16;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 18);
        ctx.stroke();
      }
      ctx.restore();
    } else if (weather === 'snowy') {
      // Soft snowy cap along the café roof ridge
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.beginPath();
      ctx.moveTo(522, 152);
      ctx.lineTo(862, 152);
      ctx.quadraticCurveTo(855, 166, 835, 162);
      ctx.quadraticCurveTo(780, 170, 725, 160);
      ctx.quadraticCurveTo(660, 168, 595, 160);
      ctx.quadraticCurveTo(548, 168, 522, 152);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (const f of this.engine.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.alpha);
      ctx.font = `700 ${Math.round(16 * f.scale)}px "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.92)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  private drawAtmosphereOverlay(
    ctx: CanvasRenderingContext2D,
    phase: TimePhase,
    pal: SkyPalette,
  ): void {
    const weather = this.engine.getWeather();

    // Sunbeams (Komorebi!) during sunny/blossom morning & afternoon
    if ((phase === 'morning' || phase === 'afternoon') && weather !== 'rainy') {
      ctx.save();
      const beamGrad = ctx.createLinearGradient(160, 0, 680, 650);
      beamGrad.addColorStop(0, 'rgba(255, 248, 212, 0.17)');
      beamGrad.addColorStop(1, 'rgba(255, 248, 212, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(140, 0);
      ctx.lineTo(340, 0);
      ctx.lineTo(740, WORLD_HEIGHT);
      ctx.lineTo(440, WORLD_HEIGHT);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Subtle weather atmospheric glaze
    if (weather === 'rainy') {
      ctx.fillStyle = 'rgba(72, 102, 130, 0.14)';
      ctx.fillRect(-800, -800, WORLD_WIDTH + 1600, WORLD_HEIGHT + 1600);
    } else if (weather === 'snowy') {
      ctx.fillStyle = 'rgba(218, 236, 255, 0.1)';
      ctx.fillRect(-800, -800, WORLD_WIDTH + 1600, WORLD_HEIGHT + 1600);
    }

    // Cozy Rush or Critic Rush golden shimmer
    if (this.engine.state.cozyRushRemaining > 0 || this.engine.state.criticRushRemaining > 0) {
      const pulse = 0.12 + 0.07 * Math.sin(this.elapsed * 5);
      ctx.fillStyle = `rgba(255, 215, 115, ${pulse})`;
      ctx.fillRect(-800, -800, WORLD_WIDTH + 1600, WORLD_HEIGHT + 1600);
    }

    // Ambient phase tint
    ctx.fillStyle = pal.ambientOverlay;
    ctx.fillRect(-800, -800, WORLD_WIDTH + 1600, WORLD_HEIGHT + 1600);

    // Polaroid shutter flash!
    if (this.engine.photoFlash > 0) {
      ctx.fillStyle = `rgba(255, 252, 245, ${this.engine.photoFlash * 0.78})`;
      ctx.fillRect(-800, -800, WORLD_WIDTH + 1600, WORLD_HEIGHT + 1600);
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
