import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('assembled dashboard serves the maintained metric menu and graph once',()=>{
 const worker=fs.readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
 const html=Buffer.from(worker.match(/const APP_HTML_B64 = "([^"]+)"/)[1],'base64').toString();
 const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 for(const script of scripts)new vm.Script(script);
 const tabs=scripts.filter(s=>s.includes('const CA='));
 assert.equal(tabs.length,1);
 assert.equal(tabs[0].trim(),fs.readFileSync(new URL('../creative-analysis.js',import.meta.url),'utf8').trim());
 assert.ok(tabs[0].includes('<option value="contentDrop">Content drop off rate%</option>'));
 assert.ok(tabs[0].includes('CA.metrics.length<7'));
 assert.ok(worker.includes('record.videoLength=lengths.get'));
});

test('graph sums video counts, shows stage loss and seconds, and hides non-video ads',()=>{
 const source=fs.readFileSync(new URL('../creative-analysis.js',import.meta.url),'utf8');
 const c=vm.createContext({URL});
 vm.runInContext(source.slice(0,source.indexOf('function delta('))+'globalThis.math={summarize,dropGraph};})();',c);
 const {summarize,dropGraph}=c.math;
 const row={videoPlays:100,video25:80,video50:30,video75:20,video100:10,videoLength:40};
 const stats=summarize([row,row]);
 assert.equal(stats.videoPlays,200);
 assert.ok(dropGraph(stats).includes('62.5%'));
 assert.ok(dropGraph(stats).includes('10s–20s'));
 assert.equal(dropGraph(summarize([{spend:10}])),'');
 assert.equal(summarize([row,{...row,videoLength:20}]).videoLength,null);
 assert.ok(dropGraph(summarize([row,{...row,videoLength:null}])).includes('25%–50%'));
});
