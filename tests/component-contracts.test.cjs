const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const names=['file-picker','file-export','progress-panel','action-toolbar','media-preview','range-slider','segmented-control','empty-state','fullscreen','before-after'];
for(const name of names)test(name+' snippet has valid scripts and no external runtime dependencies',()=>{
 const source=read('components/'+name+'.html');
 for(const m of source.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
 assert.doesNotMatch(source,/<(?:script|link|iframe)[^>]+(?:src|href)=["']https?:/i);
});
test('file export normalization prevents unsafe names and duplicate suffix',()=>{
 const source=read('components/file-export.html'),ctx=vm.createContext({window:{},TextEncoder});
 vm.runInContext(source.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 const normalize=ctx.window.AppFileExport.normalize;
 assert.equal(normalize('','txt','fallback'),'fallback.txt');
 assert.equal(normalize('CON.bad:report.txt'),'CON-file.bad-report.txt');
 assert.equal(normalize('test.TXT'),'test.txt');
 assert.equal(normalize(normalize('CON.bad:report.txt')),'CON-file.bad-report.txt');
 assert.equal(normalize('a/b\\c'),'a-b-c.txt');
 assert.equal(normalize('...'),'output.txt');
 assert.throws(()=>normalize('x','../bad'));
 assert.ok(new TextEncoder().encode(normalize('猫'.repeat(120))).length<=240);
});
test('Time Brush has complete Japanese and English UI and Help translations', () => {
  const src = read('src/index.template.html');
  const start = src.indexOf('const translations = ');
  const end = src.indexOf('const storageKeys = ', start);
  const context = vm.createContext({});
  vm.runInContext(src.slice(start, end) + ';globalThis.languages=translations;', context);
  const { ja, en } = context.languages;
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const [key, value] of Object.entries(ja)) {
    assert.ok(value.trim() && en[key].trim(), 'empty ' + key);
  }
  for (const match of src.matchAll(/data-i18n(?:-title|-aria-label)?="([^"]+)"/g)) {
    assert.ok(Object.hasOwn(ja, match[1]), 'missing ' + match[1]);
  }
  for (const match of src.matchAll(/(?:translate|toast|warn)\('([^']+)'/g)) {
    assert.ok(Object.hasOwn(ja, match[1]), 'missing ' + match[1]);
  }
  assert.match(ja.helpSave, /PNG/);
  assert.match(en.helpSave, /PNG/);
  for (const language of [ja, en]) {
    assert.match(language.area, /\{n\}/);
    assert.match(language.areaRemoved, /\{n\}/);
  }
  assert.equal(en.helpTitle, 'How to use & notes');
  assert.equal(ja.helpTitle, '使い方と注意事項');
});
test('Time Brush uses Browser Kitty green and white for its icon', () => {
  const icon = read('assets/favicon.svg');
  assert.match(icon, /<rect\b[^>]*fill="#16624f"/i);
  const colors = [...icon.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((match) => match[1].toLowerCase());
  assert.deepEqual(new Set(colors), new Set(['#16624f', '#fff']));
});
