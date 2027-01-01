import { setupAnalytics } from './analytics';
import { setupPwa } from './pwa';
import './style.css';
import { Game } from './app/game';
import { isTier, type Tier } from './render/quality';
import { Hud } from './ui/hud';

const hud = new Hud();
const params = new URLSearchParams(location.search);
document.documentElement.dataset.diagnostic = String(
  params.has('benchmark') || params.has('profile') || params.get('debug') === '1',
);
const requested = params.get('quality');
const requestedTier = isTier(requested) ? requested : null;
if (requestedTier) hud.quality.value = requestedTier;
if (params.has('benchmark')) hud.lab.hidden = false;
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const initialTier: Tier = mobile ? 'balanced' : 'high';
new Game(hud, initialTier, requestedTier).start();
if (import.meta.env.PROD) {
  setupPwa();
  setupAnalytics();
}
