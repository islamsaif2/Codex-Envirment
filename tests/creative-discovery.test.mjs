import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../creative-analysis.js',import.meta.url),'utf8');
function context(){const cut=source.indexOf('function delta('),js=source.slice(0,cut)+'globalThis.creatives={CA,groups};})();';const c=vm.createContext({URL});vm.runInContext(js,c);return c.creatives;}
test('new and unknown-status ads appear by default without a hardcoded ad list',()=>{const {CA,groups}=context();assert.equal(CA.status,'all');CA.data={start:'2026-11-28',end:'2026-11-28',records:[{date:'2026-11-28',id:'new-one',name:'Fresh creative',status:'active',spend:1},{date:'2026-11-28',id:'new-two',name:'New review ad',status:'unknown',spend:0},{date:'2026-11-28',id:'old-paused',name:'Paused',status:'inactive',spend:2}]};assert.equal(groups().length,3);CA.status='active';assert.equal(groups().length,1);CA.status='all';CA.search='Fresh';assert.equal(groups()[0].key,'new-one');});
test('published release includes all-ads default and filter coverage indicator',()=>{const worker=fs.readFileSync(new URL('../dashboard-release.mjs',import.meta.url),'utf8'),match=worker.match(/const APP_HTML_B64 = "([^"]+)"/);const html=Buffer.from(match[1],'base64').toString('utf8');assert.ok(html.includes("group:'ad',status:'all'"));assert.ok(html.includes('ads in selected dates'));assert.ok(html.includes('Some ads are hidden by filters'));for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);});
