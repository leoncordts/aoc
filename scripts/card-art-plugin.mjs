import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const sizes = { thumb: 192, play: 480, detail: 960 };
const moduleId = 'virtual:card-art';

// The manifest and the three files share a content version, including encoder settings.
export function cardArtPlugin() {
  let manifest;
  return {
    name: 'aoc-card-art',
    async configResolved(config) {
      const photos = path.join(config.publicDir, 'photos');
      const target = path.join(config.publicDir, 'card-art');
      await mkdir(target, { recursive: true });
      manifest = {};
      for (const dir of ['', 'avatars', 'effects']) {
        for (const filename of (await readdir(path.join(photos, dir))).sort()) {
          if (!/\.(?:png|jpe?g|webp)$/i.test(filename)) continue;
          const source = path.posix.join(dir, filename);
          const key = source.slice(0, -path.extname(filename).length).toLowerCase();
          const buffer = await readFile(path.join(photos, source));
          const digest = createHash('sha256').update('webp-192-480-960-q80-v1').update(buffer).digest('hex').slice(0, 16);
          for (const [size, width] of Object.entries(sizes)) {
            const file = path.join(target, digest + '-' + size + '.webp');
            try { await access(file); } catch {
              const temporary = file + '.' + randomUUID() + '.tmp';
              try {
                await sharp(buffer).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(temporary);
                await rename(temporary, file);
              } finally {
                await rm(temporary, { force: true });
              }
            }
          }
          manifest[key] = digest;
        }
      }
      await writeFile(path.join(target, 'manifest.json'), JSON.stringify(manifest));
    },
    resolveId(id) { if (id === moduleId) return '\0' + id; },
    load(id) { if (id === '\0' + moduleId) return 'export default ' + JSON.stringify(manifest); },
  };
}

