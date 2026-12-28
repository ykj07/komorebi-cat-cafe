import './styles/main.css';
import { CanvasRenderer } from './canvas/renderer.ts';
import { AudioEngine } from './engine/audio.ts';
import { GameEngine } from './engine/game.ts';
import { Scene3DRenderer, type NearbyPrompt } from './scene3d/renderer3d.ts';
import { UIController } from './ui/ui.ts';

interface GameRenderer {
  resize(): void;
  render(dt: number): void;
  capturePolaroidDataUrl(): string;
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const overlay = document.getElementById('overlay-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Canvas element #game-canvas not found');
  }

  const audio = new AudioEngine();
  const engine = new GameEngine(audio);

  let renderer: GameRenderer;
  const camBtn = document.getElementById('btn-camera-preset') as HTMLButtonElement | null;
  const camLabel = document.getElementById('camera-preset-label');
  const fpvBtn = document.getElementById('btn-fpv-toggle') as HTMLButtonElement | null;
  const fpvLabel = document.getElementById('fpv-label');
  const nearbyBtn = document.getElementById('btn-nearby-action') as HTMLButtonElement | null;
  const nearbyLabel = document.getElementById('nearby-action-label');
  const hintBar = document.getElementById('stage-hint-bar');

  const handlePromptChange = (prompt: NearbyPrompt | null) => {
    if (!nearbyBtn || !nearbyLabel) return;
    if (prompt) {
      nearbyLabel.textContent = prompt.label;
      nearbyBtn.hidden = false;
    } else {
      nearbyBtn.hidden = true;
    }
  };

  const handleFpvChange = (isFpv: boolean) => {
    if (fpvBtn && fpvLabel) {
      fpvBtn.classList.toggle('is-fpv-active', isFpv);
      fpvLabel.textContent = isFpv ? '退出第一视角 (V)' : '第一视角 (V)';
    }
    if (hintBar) {
      hintBar.innerHTML = isFpv
        ? '<span>👁️ 第一视角漫步中</span><span>🚶 WASD 移动</span><span>🖱️ 按住拖拽环顾四周</span><span>⌨️ V / ESC 切回第三视角</span>'
        : '<span>🚶 WASD / 点空地行走</span><span>👁️ 按 V 切第一视角</span><span>⌨️ E / 空格互动</span><span>🖱️ 拖拽环顾视角</span>';
    }
  };

  try {
    if (!overlay) throw new Error('Missing overlay canvas');
    const r3d = new Scene3DRenderer(canvas, overlay, engine, handlePromptChange, handleFpvChange);
    renderer = r3d;
    if (camBtn && camLabel) {
      camLabel.textContent = r3d.getCameraPresetLabel();
      camBtn.addEventListener('click', () => {
        camBtn.blur();
        audio.unlock();
        audio.playSparkle();
        camLabel.textContent = r3d.cycleCameraPreset();
      });
    }
    if (fpvBtn) {
      fpvBtn.addEventListener('click', () => {
        fpvBtn.blur();
        audio.unlock();
        audio.playSparkle();
        r3d.toggleFirstPerson();
      });
    }
    if (nearbyBtn) {
      nearbyBtn.addEventListener('click', () => {
        nearbyBtn.blur();
        r3d.triggerNearbyInteraction();
      });
    }
  } catch {
    renderer = new CanvasRenderer(canvas, engine);
    if (camBtn) camBtn.hidden = true;
    if (fpvBtn) fpvBtn.hidden = true;
    if (nearbyBtn) nearbyBtn.hidden = true;
    if (overlay) overlay.hidden = true;
  }

  const handleTakePhoto = () => {
    const dataUrl = renderer.capturePolaroidDataUrl();
    engine.recordPhotoTaken();
    const link = document.createElement('a');
    link.download = `komorebi-cat-cafe-3d-day${engine.state.dayCount}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const ui = new UIController(engine, handleTakePhoto);

  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('beforeunload', () => engine.saveNow());

  let lastTime = performance.now();
  let uiAccum = 0;

  const frame = (now: number) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    engine.update(dt);
    renderer.render(dt);

    uiAccum += dt;
    if (uiAccum >= 0.2) {
      uiAccum = 0;
      ui.tickRenderPanel();
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
