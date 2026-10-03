import './styles/main.css';
import { AquariumCanvas } from './canvas/AquariumCanvas.ts';
import { UIManager } from './ui/UIManager.ts';
import { soundManager } from './audio/SoundManager.ts';

document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('app');
  if (!container) return;

  const aquarium = new AquariumCanvas(container);
  new UIManager(aquarium);

  // Resume or initialize audio context on first user click or keypress
  const unlockAudio = () => {
    soundManager.init();
    window.removeEventListener('click', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
    window.removeEventListener('touchstart', unlockAudio);
  };

  window.addEventListener('click', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  window.addEventListener('touchstart', unlockAudio);

  console.log(
    '%c🐠 Aquarium Initialized! %cEnjoy your colorful aquatic companions.',
    'color: #00f0ff; font-weight: bold; font-size: 14px;',
    'color: #8b949e; font-size: 12px;'
  );
});
