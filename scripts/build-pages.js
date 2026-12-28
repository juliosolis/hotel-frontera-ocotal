import { cp, lstat, mkdir, rm } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, '.pages-assets');
if (dirname(output) !== resolve(root)) throw new Error('Invalid Pages output path');

const assetName = /\.(?:css|html|js|jpe?g|png|gif|webp|svg|woff2?|ttf|eot)(?:@v=[0-9.]+)?$/i;
await rm(output, { recursive: true, force: true });
await mkdir(resolve(output, 'es'), { recursive: true });
for (const entry of [
  'index.html', 'css', 'img', 'js', 'temp',
  'es/index.html', 'es/el-hotel.html', 'es/habitaciones.html', 'es/contacto.html',
]) {
  await cp(resolve(root, entry), resolve(output, entry), {
    recursive: true,
    async filter(path) {
      const name = basename(path);
      if (name.startsWith('.') || name === 'promociones') return false;
      const entry = await lstat(path);
      return entry.isDirectory() || (entry.isFile() && assetName.test(name));
    },
  });
}
for (const entry of ['robots.txt', 'sitemap.xml']) {
  await cp(resolve(root, entry), resolve(output, entry));
}
await cp(resolve(root, 'pages'), output, { recursive: true });
console.log('Cloudflare Pages assets built in .pages-assets');
