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
  const nearbyBtn = document.getElementById('btn-nearby-action') as HTMLButtonElement | null;
  const nearbyLabel = document.getElementById('nearby-action-label');

  const handlePromptChange = (prompt: NearbyPrompt | null) => {
    if (!nearbyBtn || !nearbyLabel) return;
    if (prompt) {
      nearbyLabel.textContent = prompt.label;
      nearbyBtn.hidden = false;
    } else {
      nearbyBtn.hidden = true;
    }
  };

  try {
    if (!overlay) throw new Error('Missing overlay canvas');
    const r3d = new Scene3DRenderer(canvas, overlay, engine, handlePromptChange);
    renderer = r3d;
    if (camBtn && camLabel) {
      camLabel.textContent = r3d.getCameraPresetLabel();
      camBtn.addEventListener('click', () => {
        audio.unlock();
        audio.playSparkle();
        camLabel.textContent = r3d.cycleCameraPreset();
      });
    }
    if (nearbyBtn) {
      nearbyBtn.addEventListener('click', () => {
        r3d.triggerNearbyInteraction();
      });
    }
  } catch {
    renderer = new CanvasRenderer(canvas, engine);
    if (camBtn) camBtn.hidden = true;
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
