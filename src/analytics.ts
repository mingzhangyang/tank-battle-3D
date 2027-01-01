const host = 'tank.orangely.xyz';
/** Cloudflare Web Analytics site tag. It is public: every page that counts visits shows it. */
const token = 'd9478788f4244de28a26ddb058e80920';

/**
 * Counts visits on the public site only. The page is served with `no-transform`, because an edited
 * page fails the offline worker's integrity check, so Cloudflare cannot add this script itself.
 * It waits for the load event, so a slow or blocked script never delays the game or offline setup.
 */
export function setupAnalytics() {
  if (location.hostname !== host) return;
  const add = () => {
    const script = document.createElement('script');
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.dataset.cfBeacon = JSON.stringify({ token });
    document.head.append(script);
  };
  if (document.readyState === 'complete') add();
  else window.addEventListener('load', add, { once: true });
}
