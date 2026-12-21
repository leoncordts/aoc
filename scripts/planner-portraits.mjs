import { mkdir, readdir, stat } from 'node:fs/promises';
import { join, parse } from 'node:path';
import sharp from 'sharp';

// Vite also runs directly in the Pages workflow, after the Drive sync.
export function plannerPortraits() {
  return {
    name: 'planner-portraits',
    async configResolved({ publicDir }) {
      for (const folder of ['', 'effects', 'avatars']) {
        const source = join(publicDir, 'photos', folder);
        const destination = join(publicDir, 'planner-art', folder);
        await mkdir(destination, { recursive: true });
        const files = (await readdir(source)).filter(file => /\.(png|jpe?g|webp)$/i.test(file));
        // Match Card's extension preference when two files share a basename.
        const extensions = ['.png', '.jpg', '.jpeg', '.webp'];
        files.sort((a, b) => extensions.indexOf(parse(a).ext.toLowerCase()) - extensions.indexOf(parse(b).ext.toLowerCase()));
        const names = new Set();
        for (const file of files) {
          const name = parse(file).name.toLowerCase();
          if (names.has(name)) continue;
          names.add(name);
          const input = join(source, file);
          const output = join(destination, name + '.webp');
          const cached = await stat(output).catch(() => null);
          if (cached?.mtimeMs >= (await stat(input)).mtimeMs) continue;
          await sharp(input).rotate().resize({ width: 360, withoutEnlargement: true }).webp({ quality: 78 }).toFile(output);
        }
      }
    },
  };
}
