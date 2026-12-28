import './styles/main.css';
import { CanvasRenderer } from './canvas/renderer.ts';
import { AudioEngine } from './engine/audio.ts';
import { GameEngine } from './engine/game.ts';
import { UIController } from './ui/ui.ts';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Canvas element #game-canvas not found');
  }

  const audio = new AudioEngine();
  const engine = new GameEngine(audio);
  const renderer = new CanvasRenderer(canvas, engine);

  const handleTakePhoto = () => {
    const dataUrl = renderer.capturePolaroidDataUrl();
    engine.recordPhotoTaken();
    const link = document.createElement('a');
    link.download = `komorebi-cat-cafe-day${engine.state.dayCount}.png`;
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
