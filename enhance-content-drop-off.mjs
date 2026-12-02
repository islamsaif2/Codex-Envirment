import fs from 'node:fs';
import vm from 'node:vm';

const target=new URL('./worker.mjs',import.meta.url);
let worker=fs.readFileSync(target,'utf8');
const match=worker.match(/const APP_HTML_B64 = "([^"]+)"/);
if(!match)throw Error('Dashboard HTML missing');
let html=Buffer.from(match[1],'base64').toString('utf8');
const creative=fs.readFileSync(new URL('./creative-analysis.js',import.meta.url),'utf8');
new vm.Script(creative);
let replaced=0;
html=html.replace(/<script[^>]*>([\s\S]*?)<\/script>/g,(tag,script)=>{
 if(!script.includes('const CA=')||!script.includes("nav.id='nav-creative'"))return tag;
 replaced++;
 return '<script>'+creative+'</script>';
});
if(replaced!==1)throw Error('Expected one Creative Analysis tab');
worker=worker.replace(match[0],()=> 'const APP_HTML_B64 = "'+Buffer.from(html).toString('base64')+'"');

const anchor="      if(path==='/api/creative-analysis'&&request.method==='GET'){";
if(!worker.includes(anchor))throw Error('Creative Analysis route missing');
// This endpoint is called only after selecting the graph. The existing report
// reader and all other tabs retain their previous data requests and timing.
const route=`
      if(path==='/api/creative-analysis/video-lengths'&&request.method==='GET'){
        const business=await getBusiness(env,url.searchParams.get('businessId')||'ultramedix');
        if(!business)throw Error('Business not found');
        const key=new Request(url.origin+'/__creative_video_lengths?sheet='+encodeURIComponent(business.spreadsheetId));
        const cached=await caches.default.match(key);
        if(cached)return json(await cached.json(),200,cors);
        const rows=await readPublicSheetOriginal(business.spreadsheetId,'Raw Ga4 & Meta Ads Data','A2:AF',false,'select A, G, AF where AF is not null');
        const lengths=[];
        for(const row of rows){
          const date=dateCandidates(row[0])[0],id=String(row[1]??'').trim(),length=Number(row[2]);
          if(date&&id&&Number.isFinite(length)&&length>0)lengths.push([date,id,length]);
        }
        const result={lengths};
        if(ctx?.waitUntil)ctx.waitUntil(caches.default.put(key,new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age=300'}})).catch(()=>{}));
        return json(result,200,cors);
      }
`;
worker=worker.replace(anchor,route+anchor);
fs.writeFileSync(target,worker);
console.log('Content Drop-off installed; video lengths load only when selected.');
