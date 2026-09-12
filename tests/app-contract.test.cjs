const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('offline shell assets and versions are consistent',()=>{
  const app=fs.readFileSync(path.join(root,'app.js'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  assert.equal(app.match(/const APP_VERSION = '([^']+)'/)[1],sw.match(/const APP_VERSION = '([^']+)'/)[1]);
  for(const file of ['index.html','styles.css','catalog.js','core.js','app.js','manifest.webmanifest','icon-192.png','icon-512.png']) {assert.ok(fs.existsSync(path.join(root,file)));assert.ok(sw.includes(`./${file}`));}
  assert.ok(!sw.includes('./programs.js'));assert.match(sw,/SKIP_WAITING/);assert.match(sw,/key.startsWith\(CACHE_PREFIX\)/);
  assert.match(sw,/if \(cached\) return cached/);assert.match(sw,/request.mode === 'navigate'/);
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.doesNotMatch(html,/https?:\/\//);
});
