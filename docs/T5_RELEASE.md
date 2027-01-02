# T5 installation and release

## Build and test

Use Node 24, as set in `.nvmrc` for local work, CI and Cloudflare. Run `npm ci`, `npm test`, `npm run build`, `npx playwright install chromium` and `npm run test:browser`. To use a local Chromium set `CHROMIUM_PATH` to its executable. Run `npm run preview` on localhost. The development server does not register a worker.

The build generates a worker from the actual output, including lazy assets. Each file must pass an integrity check before the new cache can activate. Disable HTML rewriting and script injection on the host. Diagnostic query parameters still reach the game through the page URL. The worker stores only build files, without `share.jpg`, which only other sites request. The build also writes the three.js license to `third-party-licenses.txt`, linked from Settings. Offline access requires a successful online load and available browser storage. Clearing site data or storage eviction requires another online visit. Closing the app ends the current match.

## T5.12 device verification — pending

Complete the [physical checklist](T5_9_VALIDATION.md#physical-acceptance-checklist--pending) on iOS Safari and Android Chrome. Repeat in standalone mode in both orientations. Record the release ID, browser, device and measurements with each result.

1. On HTTPS open Settings. Wait for “Ready to play offline.” Install through the browser prompt or menu on Android and Share → Add to Home Screen on iOS.
2. Open the installed game online once to populate its own storage. Check the icon, safe areas and status in Settings. Close it and all browser tabs. Enable airplane mode, relaunch, start a campaign, fire, play audio and change boards.
3. Restore connectivity and open another tab after an update. Verify the existing game stays playable and Settings shows the waiting update. Close every game window and relaunch. Confirm the new version and repeat offline.

## T5.13 Cloudflare Workers Static Assets — pending

The public address is `https://tank.orangely.xyz/`. Build with `SITE_URL=https://tank.orangely.xyz/ npm run build` so shared links show the preview image. The build warns when it is missing.

For automatic deployment, connect the repository in Cloudflare Workers Builds. Cloudflare deploys every push to `main` without waiting for GitHub checks, so require the `verify` check before merging.

| Setting              | Value                                 |
| -------------------- | ------------------------------------- |
| Worker name          | `tank-battle-3d`                      |
| Production branch    | `main`                                |
| Build command        | `npm run build`                       |
| Deploy command       | `npx wrangler@4 deploy`               |
| Build variable       | `SITE_URL=https://tank.orangely.xyz/` |

Pull requests get their own preview address through the default Preview command, `npx wrangler preview`. It needs the empty `previews` block in `wrangler.jsonc`.

Add the domain under Settings → Domains & Routes → Custom Domain. The zone must be active in the same account, without an existing CNAME for `tank`. Keep routes out of `wrangler.jsonc`, or the next deployment replaces the domain set in the dashboard. A changed page fails the worker's integrity check and offline play cannot install. The `no-transform` header prevents automatic Web Analytics injection, so keep it, and do not enable other HTML rewriting for this hostname. Visits are counted by the Cloudflare Web Analytics script that `src/analytics.ts` adds after the page has loaded, only on `tank.orangely.xyz`. It reports to `/cdn-cgi/rum` on the same hostname. It is part of the build, so the integrity check still passes. If the hostname or the site tag changes, change it there.

To deploy by hand:

Confirm the target account and Worker name in `wrangler.jsonc` before publishing. Use an authenticated Wrangler 4 session. Run `npx wrangler@4 whoami` and `npx wrangler@4 deploy --dry-run` after a clean build. Record the current deployment ID with `npx wrangler@4 deployments list` for an existing Worker. Run `npx wrangler@4 deploy` from the repository root. Only the built static directory is served.

The root page (`/`) keeps the default ETag revalidation and adds `no-transform`, so Cloudflare cannot inject scripts such as Web Analytics into it. During installation the worker requests the page with `cache: 'reload'` to bypass the browser HTTP cache and checks its integrity before activation. Only hashed assets under `/assets/` receive the immutable policy. Verify that a changed root page returns a new ETag after deployment.

Record the resulting HTTPS URL, Git SHA and version ID. Check the root page, manifest, icon sizes and JavaScript MIME type for `/sw.js`. Verify the worker revalidates, hashed assets are immutable, and the device checks above pass. For a regression use `npx wrangler@4 rollback <previous-version-id>` or redeploy the last verified build. Reopen online, close all clients after the worker downloads and verify the restored version offline. Offline clients cannot receive a rollback until they reconnect.
