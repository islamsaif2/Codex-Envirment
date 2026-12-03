import fs from 'node:fs';
import vm from 'node:vm';
const target=new URL('./worker.mjs',import.meta.url);
let worker=fs.readFileSync(target,'utf8');
const reportSource=fs.readFileSync(new URL('./creative-report.js',import.meta.url),'utf8');
const reportPattern=/function creativeDeliveryStatus\(value\)\{[\s\S]*?return \{records:selected,start,end,prevStart,prevEnd,source:range,availableFrom,availableThrough,savedData:fallback,capturedAt:capturedAt\|\|null\};\s*\}/;
if(!reportPattern.test(worker))throw Error('Creative report replacement anchor missing');
worker=worker.replace(reportPattern,()=>reportSource);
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
if(replaced!==1)throw Error('Expected exactly one Creative Analysis tab');
// Daily Performance uses the same browser-first Drive conversion as Creative Analysis.
const helper=creative.slice(creative.indexOf('function thumbnailSource(value){'),creative.indexOf('\nfunction media(g)'));
if(!helper.startsWith('function thumbnailSource')||!helper.includes('drive.google.com/thumbnail'))throw Error('Creative thumbnail helper missing');
const dailyHelper=helper.replace('function thumbnailSource(value)','function dayBusinessAdThumbnail(value)').replace('const original=safe(value);',"const original=(()=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch{return '';}})();");
const dailyAnchor='function dayBusinessMonthCards(rows, data, keys, icon, month){';
if(!html.includes(dailyAnchor))throw Error('Daily Performance cards missing');
html=html.replace(dailyAnchor,()=>dailyHelper+'\n'+dailyAnchor);
const oldImage="const image=key!=='regions'&&/^https:\\/\\//i.test(item.thumbnail)?";
if(!html.includes(oldImage))throw Error('Daily Performance image renderer missing');
html=html.replace(oldImage,()=> "const thumbnail=key==='ads'?dayBusinessAdThumbnail(item.thumbnail):item.thumbnail;\n        const image=key!=='regions'&&/^https:\\/\\//i.test(thumbnail)?");
const oldSrc="esc(item.thumbnail)+'\" data-ad=";
if(!html.includes(oldSrc))throw Error('Daily Performance thumbnail source missing');
html=html.replace(oldSrc,()=> "esc(thumbnail)+'\" data-ad=");
// Validate the modified inline script before writing the release.
for(const tag of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)){
 if(tag[1].includes('function dayBusinessAdThumbnail(value)'))new vm.Script(tag[1]);
}
const styles=fs.readFileSync(new URL('./creative-analysis.css',import.meta.url),'utf8');
html=html.replace(/<style id="ultra-creative-styles">[\s\S]*?<\/style>/g,'');
html=html.replace('</head>','<style id="ultra-creative-styles">'+styles+'</style></head>');
worker=worker.replace(match[0],()=> 'const APP_HTML_B64 = "'+Buffer.from(html).toString('base64')+'"');
fs.writeFileSync(target,worker);
console.log('Creative Analysis: Google Drive thumbnail links supported.');
