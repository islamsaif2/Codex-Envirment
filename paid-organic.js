(function(){
 'use strict';
 const models=[['first_click','First click'],['last_click','Last click'],['linear','Linear'],['any_click','Any click'],['last_non_direct_click','Last non-direct click']];
 const colors={paid:'#6983f4',organic:'#20b99a',unknown:'#f2a65a'};
 const number=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
 const preferences=new Map(),cache=new Map();
 function summarizePaidOrganic(channels,showUnknown){
   const counts={paid:0,organic:0,unknown:0};
   for(const row of channels){const key=['paid','organic'].includes(row.traffic)?row.traffic:'unknown';if(Number.isFinite(row.orders))counts[key]+=row.orders;}
   const keys=showUnknown?['paid','organic','unknown']:['paid','organic'];
   const total=keys.reduce((s,k)=>s+counts[k],0);
   return {counts,keys,total,shares:Object.fromEntries(keys.map(k=>[k,total>0?counts[k]/total*100:0]))};
 }
 function paidOrganicRange(month){
   if(!month)return {start:typeof dateFrom==='string'?dateFrom:'',end:typeof dateTo==='string'?dateTo:''};
   const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);
   const dates=typeof dayBusiness!=='undefined'?(dayBusiness.rows||[]).filter(r=>r.date?.startsWith(month)).map(r=>r.date):[];
   const end=dates.reduce((a,b)=>a>b?a:b,'')||last;
   const priorLast=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1,0)).toISOString().slice(0,10);
   const prior=priorLast.slice(0,7),day=end===last?Number(priorLast.slice(8)):Math.min(Number(end.slice(8)),Number(priorLast.slice(8)));
   return {start:month+'-01',end,previous:{start:prior+'-01',end:prior+'-'+String(day).padStart(2,'0')}};
 }
 function element(tag,cls,text){const e=document.createElement(tag);e.className=cls||'';if(text!==undefined)e.textContent=text;return e;}
 function request(range,model){
   const query=new URLSearchParams({model,traffic:'all',store:'all',start:range.start,end:range.end});
   const key=query.toString(),old=cache.get(key);if(old&&old.expires>Date.now())return old.promise;
   const promise=fetch('/api/shopify-attribution?'+query).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Attribution unavailable');return data;}).catch(e=>{cache.delete(key);throw e;});
   cache.set(key,{promise,expires:Date.now()+120000});while(cache.size>60)cache.delete(cache.keys().next().value);return promise;
 }
 function mount(card,month){
   if(card.dataset.paidOrganicMounted)return;
   card.dataset.paidOrganicMounted='true';
   const key=month||'channels',state=preferences.get(key)||{model:'first_click',showUnknown:true};preferences.set(key,state);
   const heading=card.querySelector('h3,h4')||element('h3','','Paid vs organic');
   const header=element('div','po-heading'),select=element('select','po-attribution');select.setAttribute('aria-label','Paid vs organic attribution model');
   for(const [id,title] of models)select.add(new Option(title,id));select.value=state.model;
   header.append(heading,select);
   const controls=element('div','po-controls');controls.append(element('span','','Unknown:'));
   const show=element('button','btn','Show Unknown'),hide=element('button','btn','Hide Unknown');show.type=hide.type='button';controls.append(show,hide);
   const status=element('p','hint po-status'),body=element('div','po-body'),note=element('small','po-note');
   card.replaceChildren(header,controls,status,body,note);
   let current=null,previous=null,previousFailed=false,generation=0;
   function draw(){
     show.setAttribute('aria-pressed',String(state.showUnknown));hide.setAttribute('aria-pressed',String(!state.showUnknown));
     body.replaceChildren();if(!current)return;
     const data=summarizePaidOrganic(current.channels||[],state.showUnknown),old=previous?summarizePaidOrganic(previous.channels||[],state.showUnknown):null;
     const wrap=element('div','po-chart'),donut=element('div','po-donut');let stop=0;
     donut.style.background=data.total>0?'conic-gradient('+data.keys.map(k=>{const from=stop;stop+=data.shares[k];return colors[k]+' '+from+'% '+stop+'%';}).join(',')+')':'#e5e7eb';
     donut.setAttribute('role','img');donut.setAttribute('aria-label',data.keys.map(k=>k+' '+data.shares[k].toFixed(1)+'%').join(', '));
     const inner=element('div','po-hole');inner.append(element('b','',number(data.total)),element('span','','Attributed orders'));donut.append(inner);
     const legend=element('div','po-legend');
     for(const k of data.keys){const row=element('div','po-row'),dot=element('i');dot.style.background=colors[k];row.append(dot,element('span','',k[0].toUpperCase()+k.slice(1)+' · '+data.shares[k].toFixed(1)+'%'),element('b','',number(data.counts[k])));legend.append(row);}
     wrap.append(donut,legend);body.append(wrap);
     if(month){
       body.append(element('small','po-comparison-label',previousFailed?'Previous month unavailable':old?'Current / Previous / Change in attributed orders':'Loading previous month…'));
       for(const k of data.keys){const row=element('div','po-compare');const delta=old?data.counts[k]-old.counts[k]:null;row.append(element('span','',k[0].toUpperCase()+k.slice(1)),element('b','',number(data.counts[k])),element('span','',old?number(old.counts[k]):'—'),element('span','',delta===null?'—':(delta>0?'+':'')+number(delta)));body.append(row);}
     }
     note.textContent=(state.showUnknown?'Unknown includes direct, unattributed and unclassified traffic.':'Unknown excluded from counts and percentage shares.')+(state.model==='any_click'?' Any click can credit one order to multiple channels.':state.model==='linear'?' Linear attribution may show fractional orders.':'');
   }
   async function load(){
     const version=++generation,range=paidOrganicRange(month),model=state.model;current=previous=null;previousFailed=false;draw();status.textContent='Loading attribution…';
     try{const data=await request(range,model);if(version!==generation||!card.isConnected)return;current=data;status.textContent=(range.start&&range.end?range.start+' to '+range.end+' · ':'')+(data.matchedRows?'Attributed orders':'No attribution data for these dates and this model');draw();}
     catch(error){if(version!==generation)return;status.textContent='Unable to load attribution. '+error.message;return;}
     if(range.previous)try{const data=await request(range.previous,model);if(version!==generation)return;previous=data;draw();}catch{if(version===generation){previousFailed=true;draw();}}
   }
   select.onchange=()=>{state.model=select.value;load();};show.onclick=()=>{state.showUnknown=true;draw();};hide.onclick=()=>{state.showUnknown=false;draw();};load();
 }
 function scan(){
   const root=document.getElementById('content');if(!root)return;
   for(const card of root.querySelectorAll('section.source-pie'))mount(card,'');
   for(const placeholder of root.querySelectorAll('[data-db-v7-key="paidOrganicMix"]')){
     const card=placeholder.closest('article.db-month-card');if(!card)continue;
     const month=placeholder.dataset.dbV7Month;if(!/^\d{4}-\d\d$/.test(month||''))continue;
     if(typeof IntersectionObserver==='function'){
       if(card.dataset.poObserved)continue;card.dataset.poObserved='true';
       const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();mount(card,month);}},{rootMargin:'180px'});observer.observe(card);
     }else mount(card,month);
   }
 }
 let scheduled=false;function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;scan();});}
 const root=document.getElementById('content');if(root){new MutationObserver(schedule).observe(root,{childList:true,subtree:true});schedule();}
})();
