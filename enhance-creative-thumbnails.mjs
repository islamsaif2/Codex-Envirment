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
if(replaced!==1)throw Error('Expected exactly one Creative Analysis tab');
worker=worker.replace(match[0],()=> 'const APP_HTML_B64 = "'+Buffer.from(html).toString('base64')+'"');
fs.writeFileSync(target,worker);
console.log('Creative Analysis: Google Drive thumbnail links supported.');
