(()=>{
const CA={data:null,loading:false,error:'',group:'ad',status:'all',sort:'spend',direction:'desc',search:'',metrics:['spend','purchaseShare','purchases','cpa','ctr','messages','contentDrop'],limit:24,request:0,view:'cards',compare:'previous'};
const defs={share:['% spend','percent',false],spend:['Amount spent','money',false],purchaseShare:['Contribution % to Purchases','percent',true],purchases:['Purchases','number',true],cpa:['Cost per purchase','money',false],ctr:['Link CTR (est.)','percent',true],cpm:['CPM (est.)','money',false],clicks:['Outbound clicks','number',true],cpc:['Cost / outbound click','money',false],messages:['Messaging conversations','number',true],plays3:['3-second video plays','number',true],video25:['Video plays at 25%','number',true],video50:['Video plays at 50%','number',true],video75:['Video plays at 75%','number',true],video100:['Video plays at 100%','number',true],avgTime:['Average video play time','seconds',true],videoPlays:['Video plays','number',true],engagements:['Post engagements','number',true],contentDrop:['Content drop-off %','percent',false]};
const safe=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:'';}catch{return '';}};
const escCA=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const display=(key,v)=>{if(v==null||!Number.isFinite(v))return '—';const type=defs[key]?.[1];return type==='percent'?(100*v).toFixed(2)+'%':type==='money'?'EGP '+v.toLocaleString('en',{maximumFractionDigits:2}):type==='seconds'?v.toFixed(2)+' s':v.toLocaleString('en',{maximumFractionDigits:type==='decimal'?2:0});};
function summarize(rows){
 const sum=k=>{const a=rows.map(r=>r[k]).filter(Number.isFinite);return a.length?a.reduce((a,b)=>a+b,0):null;};
 const ratio=(a,b)=>a!=null&&b>0?a/b:null;
 const weighted=(value,weight)=>{const a=rows.filter(r=>Number.isFinite(r[value])&&r[weight]>0);const w=a.reduce((s,r)=>s+r[weight],0);return w?a.reduce((s,r)=>s+r[value]*r[weight],0)/w:null;};
 const out=Object.fromEntries(['spend','purchases','messages','plays3','video25','video50','video75','video100','videoPlays','engagements','clicks'].map(k=>[k,sum(k)]));
 out.cpa=ratio(out.spend,out.purchases);out.cpc=ratio(out.spend,out.clicks);out.cpm=ratio(out.spend==null?null:1000*out.spend,sum('impressions'));out.ctr=ratio(sum('linkClicks'),sum('ctrWeight'));out.avgTime=weighted('avgTime','timeWeight');out.retention=videoRetention(rows);out.contentDrop=out.retention.available?out.retention.dropOff:null;return out;
}
function videoRetention(rows){
 const keys=['videoPlays','video25','video50','video75','video100'];
 const video=rows.filter(r=>keys.some(k=>Number.isFinite(r[k])&&r[k]>0));
 if(!video.length)return {available:false,status:'no_video',coverage:null,rows:0};
 const complete=video.filter(r=>r.videoPlays>0&&keys.every((k,i)=>Number.isFinite(r[k])&&r[k]>=0&&(!i||r[k]<=r[keys[i-1]])));
 const knownStarts=video.every(r=>Number.isFinite(r.videoPlays)&&r.videoPlays>=0);
 const starts=complete.reduce((n,r)=>n+r.videoPlays,0),allStarts=knownStarts?video.reduce((n,r)=>n+r.videoPlays,0):null;
 const coverage=allStarts>0?starts/allStarts:null;
 const base={rows:complete.length,totalRows:video.length,coverage,available:false,status:'incomplete',minimumCoverage:.95};
 if(!(starts>0&&coverage>=.95))return base;
 const counts=keys.map(k=>complete.reduce((n,r)=>n+r[k],0));
 const durations=complete.map(r=>r.videoLength),duration=durations.every(v=>Number.isFinite(v)&&v>0)&&Math.max(...durations)-Math.min(...durations)<.05?durations[0]:null;
 return {...base,available:true,status:complete.length===video.length?'complete':'partial_coverage',counts,retained:counts.map(n=>n/starts),losses:counts.slice(1).map((n,i)=>counts[i]>0?1-n/counts[i]:null),dropOff:1-counts[4]/starts,duration};
}
function retentionGraph(stats){
 const v=stats.retention;if(!v||v.status==='no_video')return '';
 if(!v.available)return '<p class="ca-video-unavailable">Video-stage data incomplete'+(v.coverage===null?'':' · '+(v.coverage*100).toFixed(0)+'% of starts have all stages')+'. Drop-off unavailable.</p>';
 const tick=i=>v.duration===null?i*25+'%':Number((v.duration*i/4).toFixed(2))+'s';
 const x=i=>38+i*70,y=r=>22+(1-r)*112,percent=n=>(n*100).toFixed(1)+'%',color=n=>n>=.5?'#dc2626':n>=.3?'#ea580c':n>=.15?'#b7791f':'#15803d';
 let svg='<svg class="ca-retention-chart" viewBox="0 0 350 214" role="img" aria-label="Video retention and drop-off across '+(v.duration===null?'video progress':'seconds')+'">';
 for(const n of [0,.25,.5,.75,1])svg+='<line x1="30" x2="326" y1="'+y(n)+'" y2="'+y(n)+'" stroke="currentColor" opacity=".12"/><text x="26" y="'+(y(n)+3)+'" text-anchor="end">'+Math.round(n*100)+'%</text>';
 for(let i=0;i<4;i++)svg+='<line x1="'+x(i)+'" y1="'+y(v.retained[i])+'" x2="'+x(i+1)+'" y2="'+y(v.retained[i+1])+'" stroke="'+color(v.losses[i]??0)+'" stroke-width="3"><title>'+tick(i)+'–'+tick(i+1)+': '+(v.losses[i]===null?'Unavailable':percent(v.losses[i])+' lost')+'</title></line>';
 v.retained.forEach((n,i)=>{svg+='<circle cx="'+x(i)+'" cy="'+y(n)+'" r="3.5" fill="currentColor"/><text x="'+x(i)+'" y="'+(y(n)-8)+'" text-anchor="middle">'+percent(n)+'</text><text x="'+x(i)+'" y="151" text-anchor="middle">'+tick(i)+'</text>';});
 v.losses.forEach((n,i)=>{svg+='<text class="ca-stage-loss" x="'+(x(i)+35)+'" y="180" text-anchor="middle" fill="'+(n===null?'currentColor':color(n))+'">'+(n===null?'—':percent(n))+'</text>';});
 svg+='<text x="178" y="203" text-anchor="middle">Lost between adjacent stages</text></svg>';
 const worst=v.losses.reduce((best,n,i)=>n!==null&&(!best||n>best.loss)?{loss:n,index:i}:best,null);
 return '<div class="ca-video-graph"><div class="ca-video-title">Video-play retention <strong>'+percent(v.dropOff)+' total drop-off</strong></div>'+svg+(worst?'<p class="ca-video-insight">Largest loss: '+percent(worst.loss)+' · '+tick(worst.index)+'–'+tick(worst.index+1)+'</p>':'')+'<small>'+Math.round(v.coverage*100)+'% of reported starts covered · '+v.rows+'/'+v.totalRows+' video rows. Counts are play events, not unique people.'+(v.duration===null?' Mixed or unknown duration; progress shown in %.':'')+'</small></div>';
}
function groups(){
 const data=CA.data;if(!data)return [];
 const map=new Map();const key=r=>CA.group==='name'?r.name:CA.group==='campaign'?r.campaign:CA.group==='adset'?r.campaign+' / '+r.adset:r.id;
 for(const r of data.records){if(CA.status!=='all'&&(r.status||'unknown')!==CA.status)continue;const k=key(r)||'(Unnamed)';if(!map.has(k))map.set(k,{key:k,name:CA.group==='ad'?r.name:k,now:[],prev:[],ads:new Map()});const g=map.get(k);(r.date>=data.start?g.now:g.prev).push(r);const old=g.ads.get(r.id);if(!old||r.date>old.date)g.ads.set(r.id,r);}
 const nowTotal=summarize(data.records.filter(r=>r.date>=data.start)),prevTotal=summarize(data.records.filter(r=>r.date<data.start));
 return [...map.values()].filter(g=>g.now.length).map(g=>{g.current=summarize(g.now);g.previous=summarize(g.prev);
 
 for(const [stats,totals,rows] of [[g.current,nowTotal,g.now],[g.previous,prevTotal,g.prev]]){
   if(!rows.length){for(const key of ['spend','purchases','messages','clicks','plays3','video25','video50','video75','video100','videoPlays','engagements'])if(totals[key]!=null)stats[key]=0;}
   stats.share=totals.spend>0&&stats.spend!=null?stats.spend/totals.spend:null;
   stats.purchaseShare=totals.purchases>0&&stats.purchases!=null?stats.purchases/totals.purchases:null;
 }return g;}).filter(g=>!CA.search||[g.name,g.key,...[...g.ads.values()].map(r=>r.campaign)].join(' ').toLowerCase().includes(CA.search.toLowerCase())).sort((a,b)=>{const x=a.current[CA.sort],y=b.current[CA.sort];if(x==null)return y==null?a.name.localeCompare(b.name):1;if(y==null)return -1;return (CA.direction==='desc'?y-x:x-y)||a.name.localeCompare(b.name);});
}
function buildPeerComparisons(all){
 const metrics=new Map();
 for(const key of Object.keys(defs)){
  const values=all.filter(g=>Number.isFinite(g.current[key])).map(g=>({key:g.key,value:g.current[key]})).sort((a,b)=>a.value-b.value||String(a.key).localeCompare(String(b.key))),results=new Map();
  const neutral=key==='spend'||key==='share',lowerIsBetter=!neutral&&defs[key][2]===false;
  const first=new Map(),last=new Map();values.forEach((v,i)=>{if(!first.has(v.value))first.set(v.value,i);last.set(v.value,i);});
  values.forEach((v,index)=>{
   const peers=values.length-1;
   const rank=lowerIsBetter?first.get(v.value)+1:values.length-last.get(v.value);
   const at=position=>values[position+(position>=index?1:0)].value;
   const median=peers?(at(Math.floor((peers-1)/2))+at(Math.floor(peers/2)))/2:null;
   const relativeDifference=median===null||median===0?median===0&&v.value===0?0:null:(v.value-median)/Math.abs(median);
   results.set(v.key,{rank,count:values.length,median,relativeDifference,neutral,lowerIsBetter});
  });
  metrics.set(key,results);
 }
 return metrics;
}
function comparisonBadge(g,key){
 if(CA.compare!=='creatives')return delta(key,g.current[key],g.previous[key]);
 const p=CA.peerComparisons?.get(key)?.get(g.key);
 if(!p)return '<span class="ca-change neutral" title="Current value unavailable">—</span>';
 if(p.count<2)return '<span class="ca-change neutral" title="At least two matching creatives with a known value are needed">No peers</span>';
 const d=p.relativeDifference,label=d===null?'vs 0 median':(d>0?'+':'')+(d*100).toFixed(0)+'%';
 const color=p.neutral||d===null||d===0?'neutral':((d<0)===p.lowerIsBetter?'good':'bad');
 const title='Rank '+p.rank+' of '+p.count+' for '+defs[key][0]+'. '+(p.lowerIsBetter?'Lower':'Higher')+' values rank first. Compared with the median of the other matching creatives: '+display(key,p.median)+'. Selected dates and current filters/grouping; different objectives may not be directly comparable.';
 return '<span class="ca-change ca-peer '+color+'" title="'+escCA(title)+'">#'+p.rank+'/'+p.count+' · '+label+'</span>';
}
function delta(key,now,prev){if(now==null||prev==null||prev===0){
 const label=now==null?'—':prev==null?'No baseline':now===0?'0%':'New';
 const reason=now==null?'Current value unavailable':prev==null?'Previous value unavailable or undefined':'Previous value was zero';
 return '<span class="ca-change neutral" title="'+reason+'">'+label+'</span>';
 }const d=(now-prev)/Math.abs(prev)*100;const neutral=key==='spend'||key==='share';return '<span class="ca-change '+(neutral?'neutral':((d>=0)===defs[key][2]?'good':'bad'))+'" title="Compared with the previous equal-length period">'+(d>0?'+':'')+d.toFixed(0)+'%</span>';}

function thumbnailSource(value){
 const original=safe(value);
 if(!original)return '';
 try{
  const u=new URL(original);
  if(u.hostname!=='drive.google.com')return original;
  const match=u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/|$)/);
  const id=match?.[1]||u.searchParams.get('id');
  if(!id||!/^[A-Za-z0-9_-]+$/.test(id))return original;
  const target=new URL('https://drive.google.com/thumbnail');
  target.searchParams.set('id',id);target.searchParams.set('sz','w800');
  const resourceKey=u.searchParams.get('resourcekey');
  if(resourceKey)target.searchParams.set('resourcekey',resourceKey);
  // Private Drive images need the user's existing Google browser session.
  // The Node server has no such cookies; proxy-first would always lose access.
  return target.href;
 }catch{return original;}
}

function media(g){
 // Use only genuine URLs from the sheet. Empty/expired thumbnails should not
 // be confused with missing Facebook creative post links.
 const list=[...g.ads.values()];
 const ads=list.filter(r=>thumbnailSource(r.thumbnail)).slice(0,4);
 const fb=list.some(r=>safe(r.creativeUrl));
 const empty=fb?"Preview unavailable · Open card for Facebook link":"No thumbnail stored for these ads";
 return '<div class="ca-media '+(ads.length>1?'collage':'')+'">'+
   (ads.length?ads.map(r=>'<img loading="lazy" referrerpolicy="no-referrer" src="'+escCA(thumbnailSource(r.thumbnail))+'" alt="'+escCA(r.name)+'">').join(''):
    '<span class="ca-no-image">'+escCA(empty)+'</span>')+
   '<span class="ca-count">'+g.ads.size+' '+(g.ads.size===1?'ad':'ads')+'</span></div>';
}
function openDetails(g){
 const d=document.createElement('dialog');d.className='ca-dialog';d.innerHTML='<header><div><h2>'+escCA(g.name)+'</h2><small>'+escCA(CA.data.start)+' – '+escCA(CA.data.end)+'</small></div><button class="btn" aria-label="Close creative details">✕</button></header><div class="ca-detail-grid">'+Object.keys(defs).map(k=>'<div><span>'+escCA(defs[k][0])+'</span><strong>'+display(k,g.current[k])+'</strong>'+comparisonBadge(g,k)+'</div>').join('')+'</div>'+retentionGraph(g.current)+'<h3>Ads in this card</h3>'+[...g.ads.values()].map(r=>'<div class="ca-ad-detail">'+(thumbnailSource(r.thumbnail)?'<img src="'+escCA(thumbnailSource(r.thumbnail))+'" alt="Creative thumbnail">':'')+'<div><b>'+escCA(r.name)+'</b><small>Ad ID: '+escCA(r.id)+'</small>'+(safe(r.creativeUrl)?'<a target="_blank" rel="noopener noreferrer" href="'+escCA(safe(r.creativeUrl))+'">View original on Facebook ↗</a>':/^\\d{8,}$/.test(String(r.id))?'<a target="_blank" rel="noopener noreferrer" href="https://www.facebook.com/ads/library/?id='+encodeURIComponent(r.id)+'">Find ad in Meta Ad Library ↗</a>':'')+'</div></div>').join('')+'<p class="ca-note">CPM and link CTR use impressions estimated from source spend / CPM. Video play time is weighted by plays. — means no reported value. Comparisons use '+escCA(CA.data.prevStart)+' to '+escCA(CA.data.prevEnd)+'.</p>';
 document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.showModal();handleImages(d);
}
function handleImages(root){
 root.querySelectorAll('img').forEach(img=>{
   const fallback=()=>{
     if(!img.dataset.caProxyTried){
       const original=img.dataset.caOriginal||img.currentSrc||img.src;
       img.dataset.caOriginal=original;
       const host=(()=>{try{return new URL(original).hostname.toLowerCase()}catch{return ''}})();
       // Public Drive images may still work through the proxy when a browser
       // blocks third-party images. Private ones need the signed-in browser.
       if(host==='fbcdn.net'||host.endsWith('.fbcdn.net')||
          host==='cdninstagram.com'||host.endsWith('.cdninstagram.com')||host==='drive.google.com'){
         img.dataset.caProxyTried='yes';
         img.src='/api/creative-thumbnail?url='+encodeURIComponent(original);
         return;
       }
     }
     img.style.display='none';
     const parent=img.parentElement;
     if(parent&&!parent.querySelector('.ca-image-error')){
       const msg=document.createElement('span');
       msg.className='ca-image-error';
       msg.textContent='Preview unavailable · Check image or Drive file access';
       const original=img.dataset.caOriginal||img.src;
       if(safe(original)&&new URL(original).hostname==='drive.google.com'){
         const link=document.createElement('a');link.href=original;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open image in Google Drive';
         link.addEventListener('click',event=>event.stopPropagation());msg.append(document.createElement('br'),link);
       }
       parent.append(msg);
     }
   };
   img.addEventListener('error',fallback);
   if(img.complete&&img.naturalWidth===0)fallback();
 });
}
function cardHeading(group){
 const ads=[...group.ads.values()];
 const statuses=new Set(ads.map(ad=>ad.status||'unknown'));
 const status=statuses.size===1?[...statuses][0]:'mixed';
 const label={active:'Active',inactive:'Inactive',unknown:'Unknown',mixed:'Mixed'}[status];
 const list=key=>[...new Set(ads.map(ad=>ad[key]).filter(Boolean))];
 const line=(label,values)=>values.length?'<div title="'+escCA(values.join(', '))+'">'+label+': '+escCA(values.length===1?values[0]:values.length+' '+label.toLowerCase()+'s')+'</div>':'';
 const objectives=list('objective');
 const objective=objectives.length===1?objectives[0].replace(/^OUTCOME_/i,'').replace(/_/g,' ').toLowerCase():objectives.length?'Mixed objectives':'';
 const objectiveBadge=objective?'<span class="ca-objective" title="'+escCA(objective)+'">'+escCA(objective)+'</span>':'';
 return '<div class="ca-heading"><h3 title="'+escCA(group.name)+'">'+escCA(group.name)+'</h3><div class="ca-heading-badges">'+objectiveBadge+'<span class="ca-status ca-status-'+status+'">'+label+'</span></div></div><div class="ca-hierarchy">'+line('Ad set',list('adset'))+line('Campaign',list('campaign'))+'</div>';
}
function calendarPlacement(anchor,panelHeight,width,height){
 const gap=12,w=Math.max(1,Math.min(560,width-2*gap)),h=Math.min(panelHeight,Math.max(1,height-2*gap));
 const below=anchor.bottom+8,above=anchor.top-h-8;
 return {left:Math.max(gap,Math.min(anchor.left,width-w-gap)),top:Math.max(gap,Math.min(below+h>height-gap&&above>=gap?above:below,height-h-gap)),width:w,maxHeight:Math.max(1,height-2*gap)};
}
function bindCreativeCalendar(control){
 bindClickCalendar(control,()=>[CA.start??dateFrom,CA.end??dateTo],(start,end)=>load(start,end));
 CA.calendarCleanup?.();const cleanup=new AbortController();CA.calendarCleanup=()=>cleanup.abort();
 const panel=control.querySelector('.calendar-body');
 const position=()=>{
  if(!control.open||!control.isConnected)return;
  panel.style.position='fixed';panel.style.right='auto';panel.style.width=Math.max(1,Math.min(560,window.innerWidth-24))+'px';panel.style.maxHeight=Math.max(1,window.innerHeight-24)+'px';panel.style.overflow='auto';
  const p=calendarPlacement(control.querySelector('summary').getBoundingClientRect(),panel.getBoundingClientRect().height,window.innerWidth,window.innerHeight);
  panel.style.left=p.left+'px';panel.style.top=p.top+'px';
 };
 control.addEventListener('toggle',position,{signal:cleanup.signal});
 window.addEventListener('resize',position,{signal:cleanup.signal});
 window.addEventListener('scroll',position,{capture:true,passive:true,signal:cleanup.signal});
 const observer=new ResizeObserver(position);observer.observe(panel);cleanup.signal.addEventListener('abort',()=>observer.disconnect());
}
function tableMarkup(all){
 const labels={purchaseShare:'Purchases share',cpa:'Cost / purchase',ctr:'Link CTR (est.)',messages:'Conversations'};
 const headers=CA.metrics.map(k=>'<th scope="col" aria-sort="'+(CA.sort===k?(CA.direction==='desc'?'descending':'ascending'):'none')+'"><button data-ca-sort="'+k+'" title="Sort by '+escCA(defs[k][0])+'">'+escCA(labels[k]||defs[k][0])+(CA.sort===k?(CA.direction==='desc'?' ↓':' ↑'):' ↕')+'</button></th>').join('');
 const rows=all.map((g,index)=>{
  const i=index,ads=[...g.ads.values()],ad=ads.find(a=>thumbnailSource(a.thumbnail)),statuses=[...new Set(ads.map(a=>a.status||'unknown'))],status=statuses.length===1?statuses[0]:'mixed',campaigns=[...new Set(ads.map(a=>a.campaign).filter(Boolean))],campaign=campaigns.length===1?campaigns[0]:campaigns.length+' campaigns';
  return '<tr><td><button class="ca-table-preview" data-ca-card="'+i+'" aria-label="Open '+escCA(g.name)+'">'+(ad?'<img loading="lazy" referrerpolicy="no-referrer" src="'+escCA(thumbnailSource(ad.thumbnail))+'" alt="'+escCA(g.name)+'">':'<span>No image</span>')+'</button></td><th scope="row"><button class="ca-table-name" data-ca-card="'+i+'" title="'+escCA(g.name)+'">'+escCA(g.name)+'</button><div class="ca-table-meta"><span class="ca-status ca-status-'+status+'">'+escCA(status[0].toUpperCase()+status.slice(1))+'</span><span>'+ads.length+' '+(ads.length===1?'ad':'ads')+'</span></div><small title="'+escCA(campaigns.join(', '))+'">'+escCA(campaign)+'</small></th>'+CA.metrics.map((k,j)=>{
   const value=g.current[k];
   return '<td class="ca-table-number"><div class="ca-table-value"><strong>'+display(k,value)+'</strong>'+(k==='contentDrop'&&g.current.retention.available?'<button class="ca-video-open" data-ca-card="'+i+'" aria-label="View video drop-off graph for '+escCA(g.name)+'" title="View video drop-off graph">↗</button>':'')+'</div>'+comparisonBadge(g,k)+'</td>';
  }).join('')+'</tr>';
 }).join('');
 return '<div class="ca-table-wrap"><table class="ca-table"><caption>Creative performance · '+(CA.compare==='creatives'?'badges show metric rank and % versus other creatives’ median.':'changes compare the previous equal-length period.')+'</caption><colgroup><col style="width:72px"><col style="width:23%">'+CA.metrics.map(()=>'<col>').join('')+'</colgroup><thead><tr><th scope="col">Image</th><th scope="col">Creative / campaign</th>'+headers+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function draw(){if(page!=='Creative Analysis')return;
 const all=groups(),isTable=CA.view==='table';CA.peerComparisons=buildPeerComparisons(all);
 const availableAds=CA.data?new Set(CA.data.records.filter(r=>r.date>=CA.data.start&&r.date<=CA.data.end).map(r=>r.id)).size:0,shownAds=new Set(all.flatMap(g=>g.now.map(r=>r.id))).size;
 const choices=Object.entries(defs).map(([k,v])=>'<option value="'+k+'">'+escCA(v[0])+'</option>').join('');
 const cards='<div class="ca-grid">'+all.slice(0,CA.limit).map((g,i)=>'<button class="ca-card" data-ca-card="'+i+'">'+media(g)+'<div class="ca-card-body">'+cardHeading(g)+CA.metrics.map(k=>'<div class="ca-metric"><span>'+escCA(defs[k][0])+'</span><b>'+display(k,g.current[k])+'</b>'+comparisonBadge(g,k)+'</div>'+(k==='contentDrop'?retentionGraph(g.current):'')).join('')+'</div></button>').join('')+'</div>';
 const count=isTable?all.length:Math.min(CA.limit,all.length);
 $('content').innerHTML='<section class="ca-workspace'+(isTable?' ca-table-mode':'')+(CA.columnsOpen?' ca-columns-open':'')+'"><div class="ca-toolbar"><div class="ca-controls"><div class="range-pair"><span class="range-pair-label">Date</span><div id="ca-calendar">'+calendarControl(CA.start??dateFrom,CA.end??dateTo,true)+'</div></div><label>Compare<select id="ca-compare"><option value="previous">Previous period</option><option value="creatives">Compare creatives</option></select></label><label>Ad status<select id="ca-status"><option value="active">Active ads</option><option value="all">All ads</option><option value="inactive">Inactive ads</option></select></label><label>Group by<select id="ca-group"><option value="ad">Ad</option><option value="name">Ad name</option><option value="adset">Ad set</option><option value="campaign">Campaign</option></select></label><label>Sort by<select id="ca-sort">'+choices+'</select></label><button id="ca-direction" class="btn" title="Reverse sort">'+(CA.direction==='desc'?'↓ Highest first':'↑ Lowest first')+'</button><input id="ca-search" type="search" placeholder="Search creative or campaign" aria-label="Search creatives" value="'+escCA(CA.search)+'"><div class="ca-view-toggle" role="group" aria-label="Creative layout">'+['cards','table'].map(v=>'<button class="btn" data-ca-view="'+v+'" aria-pressed="'+(CA.view===v)+'">'+(v==='cards'?'Cards':'Table')+'</button>').join('')+'</div>'+(isTable?'<button class="btn" id="ca-columns-toggle" aria-expanded="'+Boolean(CA.columnsOpen)+'">Columns ('+CA.metrics.length+')</button>':'')+'</div><div class="ca-metrics">'+CA.metrics.map((k,i)=>'<label><span>'+(i+1)+'</span><select data-ca-metric="'+i+'" aria-label="Metric '+(i+1)+'">'+choices+'</select>'+(CA.metrics.length>1?'<button data-ca-remove="'+i+'" aria-label="Remove metric">×</button>':'')+'</label>').join('')+(CA.metrics.length<7?'<button id="ca-add" class="btn">+ Add metric</button>':'')+'</div></div><p class="ca-note">Meta creative performance · '+(CA.loading?'Loading…':count+' of '+all.length+' '+(isTable?'rows':'cards')+' shown · '+shownAds+' of '+availableAds+' ads in selected dates'+(shownAds<availableAds?' · Some ads are hidden by filters':''))+(CA.compare==='creatives'?' · Ranks and % versus the median of other matching creatives in the selected dates':CA.data?' · Compared with '+CA.data.prevStart+' – '+CA.data.prevEnd:'')+' · Click a creative for all metrics and the original ad.</p>'+(CA.error?'<div class="error">'+escCA(CA.error)+' <button id="ca-retry" class="btn">Retry</button></div>':'')+(isTable?tableMarkup(all):cards)+(!CA.loading&&!CA.error&&!all.length?'<div class="empty">No creatives match these dates and filters. Try All ads to include ads with unknown status.</div>':'')+(!isTable&&all.length>CA.limit?'<button id="ca-more" class="btn">Load more creatives</button>':'')+'<p class="ca-note">Source: Raw Ga4 &amp; Meta Ads Data. Blank metrics stay unavailable; totals are grouped by Ad ID, using the latest export per day. Estimated and weighted metrics are explained in creative details.</p></section>';
 $('ca-compare').value=CA.compare;$('ca-compare').onchange=e=>{CA.compare=e.target.value;draw();};
 $('ca-status').value=CA.status;$('ca-group').value=CA.group;$('ca-sort').value=CA.sort;
 const reset=()=>{CA.limit=24;draw();};
 $('ca-status').onchange=e=>{CA.status=e.target.value;reset();};$('ca-group').onchange=e=>{CA.group=e.target.value;reset();};
 $('ca-sort').onchange=e=>{CA.sort=e.target.value;reset();};$('ca-direction').onclick=()=>{CA.direction=CA.direction==='desc'?'asc':'desc';reset();};$('ca-search').onchange=e=>{CA.search=e.target.value;reset();};
 document.querySelectorAll('[data-ca-view]').forEach(el=>el.onclick=()=>{CA.view=el.dataset.caView;draw();});
 document.querySelectorAll('[data-ca-metric]').forEach(el=>{el.value=CA.metrics[+el.dataset.caMetric];el.onchange=()=>{CA.metrics[+el.dataset.caMetric]=el.value;draw();};});
 document.querySelectorAll('[data-ca-remove]').forEach(el=>el.onclick=()=>{CA.metrics.splice(+el.dataset.caRemove,1);draw();});
 document.querySelectorAll('[data-ca-card]').forEach(el=>el.onclick=()=>openDetails(all[+el.dataset.caCard]));
 document.querySelectorAll('[data-ca-sort]').forEach(el=>el.onclick=()=>{CA.direction=CA.sort===el.dataset.caSort&&CA.direction==='desc'?'asc':'desc';CA.sort=el.dataset.caSort;reset();});
 if($('ca-columns-toggle'))$('ca-columns-toggle').onclick=()=>{CA.columnsOpen=!CA.columnsOpen;draw();};
 handleImages($('content'));bindCreativeCalendar($('ca-calendar').querySelector('.click-calendar'));
 if($('ca-add'))$('ca-add').onclick=()=>{CA.metrics.push(Object.keys(defs).find(k=>!CA.metrics.includes(k))||'spend');draw();};
 if($('ca-more'))$('ca-more').onclick=()=>{CA.limit+=24;draw();};if($('ca-retry'))$('ca-retry').onclick=()=>load(CA.start??dateFrom,CA.end??dateTo);
}
async function load(start,end){if(Boolean(start)!==Boolean(end)||(start&&start>end)){CA.error='Choose a valid start and end date.';draw();return;}CA.start=start;CA.end=end;const request=++CA.request;CA.loading=true;CA.error='';CA.data=null;draw();try{const data=await api('/api/creative-analysis?businessId='+encodeURIComponent(businessId)+'&start='+start+'&end='+end);if(request!==CA.request)return;CA.data=data;CA.limit=24;}catch(e){if(request===CA.request)CA.error=e.message;}finally{if(request===CA.request){CA.loading=false;draw();}}}
const original=setPage;setPage=function(p){original(p);$('nav-creative')?.classList.toggle('active',p==='Creative Analysis');if(p==='Creative Analysis'){$('page-title').textContent='Creative Analysis';$('page-sub').textContent='See which creative earns attention and drives purchases.';load(CA.start??dateFrom,CA.end??dateTo);}};
const nav=document.createElement('button');nav.id='nav-creative';nav.textContent='Creative Analysis';nav.onclick=()=>setPage('Creative Analysis');$('nav-ad-funnel').after(nav);
// Expose only pure aggregators for focused fixture verification.
window.ultraCreativeMath={summarize};
})();


