// Source compatibility only: downstream dashboard formulas remain unchanged.
export const RAW_MARKETING_SHEET='Raw Ga4 & Meta Ads Data';
export const rawMarketingSheetIds=new Map([['1bWPoTD6FZ7vr2cfYcxxvXSbehhEwqWamao5Vgu5kR3E','1312404467']]);
export function rawSourceDay(value){
 if(typeof value==='number'&&value>20000&&value<100000)return new Date(Date.UTC(1899,11,30)+Math.floor(value)*864e5).toISOString().slice(0,10);
 const text=String(value??'').trim(),m=text.match(/^Date\((\d+),(\d+),(\d+)/);
 if(m)return new Date(Date.UTC(+m[1],+m[2],+m[3])).toISOString().slice(0,10);
 if(/^\d{4}-\d{2}-\d{2}/.test(text))return text.slice(0,10);
 if(/^\d+(\.\d+)?$/.test(text))return rawSourceDay(Number(text));
 return null;
}
export function rawAdSourceRows(rows){
 const last=new Map();rows.forEach((row,index)=>{const day=rawSourceDay(row[0]),id=String(row[6]??'');if(day&&id)last.set(day+'|'+id,{row:row.slice(0,30),index});});
 return [...last.values()].sort((a,b)=>a.index-b.index).map(x=>x.row);
}
export function rawCreativeSourceRows(raw){
 const rows=rawAdSourceRows(raw),objectives=new Map(),statuses=new Map(),thumbs=new Map();
 for(const r of rows){const id=String(r[6]),day=rawSourceDay(r[0]);if(r[15]!==''&&r[15]!=null)objectives.set(id,r[15]);
  if(r[20]!==''&&r[20]!=null&&(!statuses.has(id)||day>=statuses.get(id).day))statuses.set(id,{day,value:r[20]});
  if(/^https:\/\//i.test(String(r[16]??''))&&(!thumbs.has(id)||day>=thumbs.get(id).day))thumbs.set(id,{day,value:r[16]});
 }
 const dailyPurchases=new Map();for(const r of rows){const day=rawSourceDay(r[0]);dailyPurchases.set(day,(dailyPurchases.get(day)||0)+(Number(r[13])||0));}
 const number=v=>v==null||String(v).trim()===''?null:Number.isFinite(Number(v))?Number(v):null;
 const product=(a,b)=>a===null||b===null?null:a*b;
 return [...rows].sort((a,b)=>rawSourceDay(b[0]).localeCompare(rawSourceDay(a[0]))||String(a[6]).localeCompare(String(b[6]))).map(r=>{
  const id=String(r[6]),spend=number(r[7]),cpm=number(r[8]),ctr=number(r[9]),plays=number(r[28]),avg=number(r[27]);
  const impressions=spend!==null&&cpm>0?1000*spend/cpm:null,clicks=product(ctr,impressions);
  const cpmOut=spend!==null&&impressions>0?1000*spend/impressions:null;
  const ctrOut=ctr!==null&&impressions>0?clicks/impressions:null;
  const avgNumerator=product(avg,plays),avgOut=avgNumerator!==null&&plays>0?avgNumerator/plays:null;
  return [rawSourceDay(r[0]),r[5]??'',id,spend,cpmOut,ctrOut,number(r[13]),thumbs.get(id)?.value??'','',number(r[21]),number(r[22]),number(r[23]),number(r[24]),number(r[25]),number(r[26]),avgOut,plays,'',number(r[29]),r[17]??'',r[1]??'',r[3]??'',number(r[10]),impressions,clicks,'',avg!==null?plays:null,ctr!==null?impressions:null,dailyPurchases.get(rawSourceDay(r[0]))>0?(number(r[13])||0)/dailyPurchases.get(rawSourceDay(r[0])):null,objectives.get(id)??'',statuses.get(id)?.value??''];
 });
}
export function parseRawDateColumnCSV(text){
 // Single-column native export. Dates contain no embedded commas or newlines.
 return String(text).replace(/^\uFEFF/,'').split(/\r?\n/).map(line=>line.startsWith('"')&&line.endsWith('"')?line.slice(1,-1).replaceAll('""','"'):line);
}
export function recoverRawGaDates(rows,dateCells){
 while(dateCells.length>rows.length&&dateCells.at(-1)==='')dateCells.pop();
 if(rows.length!==dateCells.length)throw Error('GA4 source changed during date recovery; retry the source read.');
 return rows.map((row,i)=>{const csvDay=rawSourceDay(dateCells[i]),queryDay=rawSourceDay(row[0]);
  if(queryDay&&queryDay!==csvDay)throw Error('GA4 date/metric rows changed during the read; retry the source read.');
  return csvDay?[csvDay,...row.slice(1)]:[...row];
 });
}
export async function readRawGaSource(spreadsheetId,range,reader){
 const gid=rawMarketingSheetIds.get(spreadsheetId);if(!gid)throw Error('Raw GA4 source sheetId is missing from the mapping note.');
 const start=range.match(/^AX(\d+):BI(\d*)$/i);if(!start)throw Error('Unsupported raw GA4 source range: '+range);
 const url=new URL('https://docs.google.com/spreadsheets/d/'+encodeURIComponent(spreadsheetId)+'/export');
 for(const[k,v]of Object.entries({format:'csv',gid,range:'AX'+start[1]+':AX'+start[2]}))url.searchParams.set(k,v);
 for(let attempt=0;attempt<2;attempt++){
  const [rows,response]=await Promise.all([reader(spreadsheetId,RAW_MARKETING_SHEET,range),fetch(url,{signal:AbortSignal.timeout(30000)})]);
  if(!response.ok)throw Error('Raw GA4 date export unavailable (HTTP '+response.status+').');
  const dates=parseRawDateColumnCSV(await response.text());
  try{return recoverRawGaDates(rows,dates);}catch(e){if(attempt)throw e;}
 }
}
