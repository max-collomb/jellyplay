import { copyFile, mkdir, readdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
for (const file of await readdir('src')) if (file.endsWith('.html')) await copyFile(`src/${file}`, `dist/${file}`);
