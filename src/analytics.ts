const host = 'tank.orangely.xyz';
/** Cloudflare Web Analytics site tag. It is public: every page that counts visits shows it. */
const token = 'd9478788f4244de28a26ddb058e80920';
/**
 * Reports go to this site, as they do from pages where Cloudflare adds the script itself. Without
 * it the script reports to cloudflareinsights.com, the address for sites Cloudflare does not proxy.
 */
const send = { to: '/cdn-cgi/rum' };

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
    script.dataset.cfBeacon = JSON.stringify({ token, send });
    document.head.append(script);
  };
  if (document.readyState === 'complete') add();
  else window.addEventListener('load', add, { once: true });
}
