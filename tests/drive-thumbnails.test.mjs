import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../creative-analysis.js',import.meta.url),'utf8');
test('Drive thumbnails use the signed-in browser; resource keys survive normalization',()=>{
 const c=vm.createContext({URL});vm.runInContext(source.slice(0,source.indexOf('function media('))+'globalThis.normalize=thumbnailSource;})();',c);
 const u=new URL(c.normalize('https://drive.google.com/file/d/abc_123-Z/view?resourcekey=key123'));
 assert.equal(u.origin,'https://drive.google.com');assert.equal(u.pathname,'/thumbnail');assert.equal(u.searchParams.get('id'),'abc_123-Z');assert.equal(u.searchParams.get('resourcekey'),'key123');
 assert.equal(c.normalize('javascript:alert(1)'),'');assert.equal(c.normalize('https://example.com/image.png'),'https://example.com/image.png');
});
test('built dashboard serves the maintained Drive thumbnail renderer exactly once',()=>{
 const worker=fs.readFileSync(new URL('../worker.mjs',import.meta.url),'utf8'),html=Buffer.from(worker.match(/const APP_HTML_B64 = "([^"]+)"/)[1],'base64').toString();
 const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);for(const s of scripts)new vm.Script(s);
 const creative=scripts.filter(s=>s.includes('const CA='));assert.equal(creative.length,1);assert.equal(creative[0].trim(),source.trim());assert.ok(!creative[0].includes('contentDrop'));
});
test('table has continuous rows without paging and calendar stays inside the viewport',()=>{
 const c=vm.createContext({URL});vm.runInContext(source.slice(0,source.indexOf('function draw('))+'globalThis.layout={calendarPlacement};})();',c);
 assert.ok(!source.includes('ca-table-pagination'));assert.ok(!source.includes('ca-table-next'));assert.ok(source.includes('const rows=all.map('));
 for(const width of [320,555,1280])for(const top of [100,600]){
  const p=c.layout.calendarPlacement({left:300,top,bottom:top+36},490,width,768);
  assert.ok(p.left>=12&&p.left+p.width<=width-12);assert.ok(p.top>=12&&p.top+Math.min(490,p.maxHeight)<=756);
 }
});
