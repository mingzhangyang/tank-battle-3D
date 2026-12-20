interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
export function setupPwa() {
  const status = document.querySelector<HTMLParagraphElement>('#offline-status')!;
  const install = document.querySelector<HTMLButtonElement>('#install')!;
  const show = (text: string) => {
    status.hidden = false;
    status.textContent = text;
  };
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    install.hidden = false;
    install.onclick = () => {
      install.hidden = true;
      install.onclick = null;
      void (event as InstallEvent).prompt().catch(() => show('Use the browser menu to install.'));
    };
  });
  window.addEventListener('appinstalled', () => {
    install.hidden = true;
    install.onclick = null;
  });
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', {
        updateViaCache: 'none',
      });
      const refresh = () => {
        if (registration.waiting && registration.active)
          show('Update ready. Close all game windows and reopen to update.');
        else if (registration.active)
          show(
            'Ready to play offline.' +
              (/iPhone|iPad/.test(navigator.userAgent) &&
              !matchMedia('(display-mode: standalone)').matches
                ? ' To install, use Share → Add to Home Screen.'
                : ''),
          );
        else if (!registration.installing)
          show('Offline play unavailable. Reopen online to retry.');
      };
      const watch = () => registration.installing?.addEventListener('statechange', refresh);
      registration.addEventListener('updatefound', watch);
      watch();
      refresh();
      void navigator.serviceWorker.ready.then(refresh);
    } catch {
      show('Offline play unavailable. Reopen online to retry.');
    }
  });
}
