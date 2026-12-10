import fs from 'node:fs';import vm from 'node:vm';
let source=fs.readFileSync('worker.mjs','utf8');const adapter=fs.readFileSync('raw-reporting-adapter.mjs','utf8').replace(/^export /gm,'');
const replace=(before,after)=>{if(!source.includes(before))throw Error('Raw source migration anchor missing: '+before.slice(0,90));source=source.replace(before,()=>after);};
replace('async function readPublicSheet(',adapter+'\nasync function readPublicSheet(');
replace('const rows=await readPublicSheetOriginal(spreadsheetId,title,range,rawMode);','const rows=title===RAW_MARKETING_SHEET&&/^AX2:BI(?:\\d*)$/i.test(range)?await readRawGaSource(spreadsheetId,range,(id,sheet,value)=>readPublicSheetOriginal(id,sheet,value,rawMode)):await readPublicSheetOriginal(spreadsheetId,title,range,rawMode);');
replace('dataStartRow:Number(r[5])||0','dataStartRow:Number(r[5])||0,sourceSheetId:String(r[6]??\'\').match(/sheetId=(\\d+)/)?.[1]||null');
replace('const range=mapRange(mapping,key);','const range=mapRange(mapping,key);\n    if(range.sourceSheetId)rawMarketingSheetIds.set(spreadsheetId,range.sourceSheetId);');
replace('return rows.filter(row=>dateMatches(row[0],startDate,endDate));','const sourceRows=range.sheet===RAW_MARKETING_SHEET&&key===\'marketing.adSource\'?rawAdSourceRows(rows):rows;\n    return sourceRows.filter(row=>dateMatches(row[0],startDate,endDate));');
// Keep source labels accurate; the legacy base artifact is otherwise left intact.
source=source.replaceAll('Check the mapped table in Meta & GA4 Reporting.','Check the mapped raw source.');
source=source.replace('dashboard-cache:v23:','dashboard-cache:raw-v24:');
const htmlMatch=source.match(/const APP_HTML_B64 = "([^"]+)"/);let html=Buffer.from(htmlMatch[1],'base64').toString('utf8');
html=html.replaceAll('Source: Meta &amp; GA4 Reporting','Source: Raw Ga4 &amp; Meta Ads Data').replaceAll('Source: Meta & GA4 Reporting','Source: Raw Ga4 & Meta Ads Data');
source=source.replace(htmlMatch[0],()=> 'const APP_HTML_B64 = "'+Buffer.from(html).toString('base64')+'"');
new vm.Script(source.replace(/^export default /m,'const workerDefault = '));
fs.writeFileSync('worker.mjs',source);console.log('Raw source adapters installed; existing dashboard calculations retained.');
