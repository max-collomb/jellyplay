const { execFileSync } = require('node:child_process');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain')) {
  throw new Error('La publication nécessite une branche main propre.');
}
git('fetch', 'origin', 'main', '--tags');
if (git('rev-parse', 'HEAD') !== git('rev-parse', 'FETCH_HEAD')) {
  throw new Error('Synchroniser main avec origin/main avant de publier.');
}
execFileSync(process.execPath, [process.env.npm_execpath, 'version', 'patch', '--no-git-tag-version'], {
  stdio: 'inherit',
});
const tag = `v${require('../package.json').version}`;
git('add', 'package.json', 'package-lock.json');
git('commit', '-m', `Electron ${tag}`);
git('tag', tag);
console.log(git('push', '--atomic', 'origin', 'main', `refs/tags/${tag}`));
