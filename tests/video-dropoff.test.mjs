import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../creative-analysis.js',import.meta.url),'utf8');
function math(){const c=vm.createContext({URL});vm.runInContext(source.slice(0,source.indexOf('function groups('))+'globalThis.math={summarize,videoRetention,retentionGraph};})();',c);return c.math;}
const row=(overrides={})=>({videoPlays:100,video25:80,video50:40,video75:20,video100:10,videoLength:20,...overrides});
test('drop-off uses summed event counts and labels the horizontal axis in real seconds',()=>{
 const m=math(),s=m.summarize([row(),row()]);assert.equal(s.contentDrop,.9);assert.deepEqual(JSON.parse(JSON.stringify(s.retention.counts)),[200,160,80,40,20]);
 assert.equal(s.retention.losses[1],.5);const graph=m.retentionGraph(s);for(const label of ['0s','5s','10s','15s','20s'])assert.ok(graph.includes('>'+label+'</text>'));
 assert.ok(graph.includes('90.0% total drop-off'));assert.ok(graph.includes('50.0%'));assert.ok(!graph.includes('NaN'));
});
test('aggregation weights starts rather than averaging daily drop-off percentages',()=>{
 const m=math(),s=m.summarize([row(),row({videoPlays:1000,video25:800,video50:600,video75:500,video100:400})]);
 assert.equal(s.contentDrop,1-410/1100);
});
test('missing, invalid or non-video data never becomes fabricated zero loss',()=>{
 const m=math();assert.equal(m.videoRetention([{spend:10}]).status,'no_video');assert.equal(m.retentionGraph(m.summarize([{spend:10}])),'');
 assert.equal(m.summarize([row({video100:null})]).contentDrop,null);
 assert.equal(m.summarize([row({video50:90})]).contentDrop,null);
 assert.equal(m.summarize([row({videoPlays:0})]).contentDrop,null);
 assert.equal(m.summarize([row({video100:0})]).contentDrop,1);
});
test('partial reporting is disclosed, a material missing cohort blocks the estimate, mixed durations do not invent seconds',()=>{
 const m=math(),smallMissing=row({videoPlays:1,video25:null,video50:null,video75:null,video100:null});
 const partial=m.videoRetention([row(),smallMissing]);assert.equal(partial.available,true);assert.equal(partial.status,'partial_coverage');assert.equal(partial.coverage,100/101);
 assert.equal(m.videoRetention([row(),row({video100:null})]).available,false);
 const mixed=m.summarize([row(),row({videoLength:40})]);assert.equal(mixed.retention.duration,null);assert.ok(m.retentionGraph(mixed).includes('>25%</text>'));
});
test('duration enrichment is keyed by exact Ad ID, with unknown/conflicting lengths unavailable',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../creative-report.js',import.meta.url),'utf8')+';globalThis.lengths=creativeVideoLengthMap;',c);
 const result=c.lengths([['Ad ID','max','min'],['120244624596460626',9.891,9.891],['2',40,20],['3','',0]]);
 assert.equal(result.get('120244624596460626'),9.891);assert.equal(result.get('2'),null);assert.equal(result.has('3'),false);
});
