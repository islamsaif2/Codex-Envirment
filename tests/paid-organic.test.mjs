import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../paid-organic.js',import.meta.url),'utf8');
function logic(extra={}){const c=vm.createContext({...extra});vm.runInContext(source.slice(0,source.indexOf(' function element('))+'globalThis.logic={summarizePaidOrganic,paidOrganicRange};})();',c);return c.logic;}
test('Unknown is excluded from both displayed totals and share denominator when hidden; fractional attribution survives',()=>{
 const m=logic(),rows=[{traffic:'paid',orders:12.5},{traffic:'organic',orders:7.5},{traffic:'unknown',orders:5},{traffic:'direct',orders:5}];
 const shown=m.summarizePaidOrganic(rows,true),hidden=m.summarizePaidOrganic(rows,false);
 assert.equal(shown.total,30);assert.equal(shown.counts.unknown,10);assert.equal(hidden.total,20);assert.equal(hidden.shares.paid,62.5);assert.equal(hidden.shares.organic,37.5);assert.equal(hidden.keys.includes('unknown'),false);
 assert.equal(m.summarizePaidOrganic([],false).shares.paid,0);
});
test('card date selection and partial-month comparisons use the selected dates and same elapsed days',()=>{
 const m=logic({dateFrom:'2026-11-04',dateTo:'2026-12-01',dayBusiness:{rows:[{date:'2026-12-01'},{date:'2026-12-03'}]}});
 assert.equal(m.paidOrganicRange('').start,'2026-11-04');const month=m.paidOrganicRange('2026-12');assert.equal(month.end,'2026-12-03');assert.equal(month.previous.end,'2026-11-03');
 assert.equal(m.paidOrganicRange('2026-11').previous.end,'2026-10-31');
});
test('built page includes exactly one maintained attribution component',()=>{
 const worker=fs.readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');const html=Buffer.from(worker.match(/const APP_HTML_B64 = "([^"]+)"/)[1],'base64').toString();
 assert.equal(html.split('function summarizePaidOrganic(').length-1,1);assert.ok(html.includes('Paid vs organic attribution model'));for(const s of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(s[1]);
});
