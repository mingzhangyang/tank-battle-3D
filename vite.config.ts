import { readFileSync } from 'node:fs';
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';

/** Three.js is the only code shipped from another project; minifying drops its MIT notice. */
const notices: Plugin = {
  name: 'third-party-licenses',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'third-party-licenses.txt',
      source:
        'Pocket Battlefield includes three.js (https://threejs.org).\n\n' +
        readFileSync('node_modules/three/LICENSE', 'utf8'),
    });
  },
};

/** Link previews need absolute addresses. Set SITE_URL to the public origin when building. */
const sharing: Plugin = {
  name: 'share-metadata',
  configResolved({ command, logger }) {
    if (command === 'build' && !process.env.SITE_URL)
      logger.warn('SITE_URL is not set: most sites will show links without the preview image.');
  },
  transformIndexHtml() {
    const home = process.env.SITE_URL ? new URL('./', process.env.SITE_URL).href : './';
    const property = (name: string, content: string) => ({
      tag: 'meta',
      attrs: { property: name, content },
      injectTo: 'head' as const,
    });
    const tags: HtmlTagDescriptor[] = [
      property('og:image', home + 'share.jpg'),
      property('og:image:width', '1200'),
      property('og:image:height', '630'),
      property('og:image:alt', 'A toy tank defending its depot on a tabletop battlefield'),
    ];
    if (home !== './')
      tags.push(property('og:url', home), {
        tag: 'link',
        attrs: { rel: 'canonical', href: home },
        injectTo: 'head',
      });
    return tags;
  },
};

export default defineConfig({
  base: './',
  plugins: [notices, sharing],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
        },
      },
    },
  },
});
