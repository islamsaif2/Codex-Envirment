import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

// The current dashboard release contains the exact worker used by the launcher.
copyFileSync(new URL("./dashboard-release.mjs", import.meta.url), new URL("./worker.mjs", import.meta.url));
console.log("Assembled Ultramedix dashboard from dashboard-release.mjs");
// Refresh the existing embedded tab from its maintained source. Appending it
// would register a second navigation button and duplicate its page wrapper.
const workerURL = new URL('./worker.mjs', import.meta.url);
let worker = readFileSync(workerURL, 'utf8');
const embedded = worker.match(/const APP_HTML_B64 = "([^"]+)"/);
if (!embedded) throw Error('Dashboard HTML missing');
let html = Buffer.from(embedded[1], 'base64').toString('utf8');
const creative = readFileSync(new URL('./creative-analysis.js', import.meta.url), 'utf8');
new vm.Script(creative);
let creativeTabs = 0;
html = html.replace(/<script[^>]*>([\s\S]*?)<\/script>/g, (tag, source) => {
  if (!source.includes('const CA=') || !source.includes("nav.id='nav-creative'")) return tag;
  creativeTabs++;
  return '<script>' + creative + '</script>';
});
if (creativeTabs !== 1) throw Error('Expected exactly one embedded Creative Analysis tab');
worker = worker.replace(embedded[0], () => 'const APP_HTML_B64 = "' + Buffer.from(html).toString('base64') + '"');
writeFileSync(workerURL, worker);
console.log('Creative Analysis refreshed from creative-analysis.js');
// The release's report reader predates the duration field used by the graph.
const durationAnchor = 'const availableFrom=records.reduce';
if (!worker.includes('record.videoLength=lengths.get')) {
  if (!worker.includes(durationAnchor)) throw Error('Creative report duration anchor missing');
  worker = worker.replace(durationAnchor, `
      try {
        const durationRows=await readPublicSheet(business.spreadsheetId,'Raw Ga4 & Meta Ads Data','A2:AF');
        const lengths=new Map();
        for(const row of durationRows){
          const id=String(row[6]??'').trim(), date=dateCandidates(row[0])[0], length=optional(row[31]);
          if(id&&date&&length>0) lengths.set(date+'|'+id,length);
        }
        for(const record of records) record.videoLength=lengths.get(record.date+'|'+record.id)??null;
      } catch(error){console.warn('[creative-cache] Video duration unavailable',error?.message||String(error));}
      ` + durationAnchor);
  writeFileSync(workerURL, worker);
}
// Apply the approved compact diagnostic canvas after copying the exact release.
await import('./enhance-diagnostic-v2.mjs');
// Replace the legacy absolute-position diagnostic tree with the approved V2 poster layout.
await import('./enhance-diagnostic-v3.mjs');
// Upgrade Daily Performance monthly card choices without changing underlying metric formulas.
await import('./enhance-daily-performance-v7.mjs');
// Daily Performance V8: weekday dates, six card slots and prior channel comparisons.
await import('./enhance-daily-performance-v8.mjs');

await import('./enhance-monthly-inventory.mjs');
// Pricing analysis paused: current historical data does not support validated price-effect forecasts.
// Retain the implementation and source data for future evaluation; do not install the tab or API route.
// await import('./enhance-price-analysis.mjs');
await import('./enhance-decision-intelligence.mjs');
await import('./enhance-repeat-purchases.mjs');
await import('./enhance-data-health.mjs');
