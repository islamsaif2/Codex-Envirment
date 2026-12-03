// Current stock quantities stay sourced from Shopify; demand comes from the shared history engine.
inventoryView.period='adaptive';
function inventoryVariantForecast(row,period){
 const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const size=value=>{const v=normalize(value).replace(/\s+/g,'');return ({small:'s',medium:'m',large:'l',xsmall:'xs',extrasmall:'xs',xlarge:'xl',extralarge:'xl',xxlarge:'xxl','2xl':'xxl',xxxlarge:'xxxl','3xl':'xxxl'})[v]||v;};
 const data=monthlyInventoryState.data,item=data?.variants?.find(v=>normalize(v.product)===normalize(row.product)&&size(v.size)===size(row.variant));
 const forecast=item?.forecasts?.[String(period)];
 const fresh=!!data&&data.asOf===cairoToday()&&item?.stockThrough>=graphShift(cairoToday(),-1);
 return forecast?{...forecast,fresh:fresh&&((forecast.age!==null&&forecast.age<=60)||!!(forecast.rapid&&forecast.rapid.age<=30))}:null;
}
function inventoryProductGroups(data,view){
  const states={
    out:{tone:'red',label:'Out of stock',rank:0},
    critical:{tone:'red',label:'3 days or less left',rank:1},
    soon:{tone:'orange',label:'Up to 7 days left',rank:2},
    review:{tone:'orange',label:'Needs review',rank:3},
    good:{tone:'green',label:'Stock looks good',rank:4},
    inactive:{tone:'gray',label:'Inactive',rank:5}
  };
  const groups=new Map();
  const totals={red:0,orange:0,green:0}; // Recomputed on every render for the selected period
  for(const row of data.variants){
    const hasStock=Number.isFinite(row.stock);
    const forecast=inventoryVariantForecast(row,view.period);
    const periodUnits=forecast?.demand??null;
    const periodCover=periodUnits>0&&hasStock?Math.max(0,row.stock)/periodUnits:null;
    const state=!row.active?states.inactive
      :!row.tracked||!hasStock||row.status==='Update stock data'?states.review
      :row.stock<=0?states.out
      :!forecast?.fresh?states.review
      :periodCover===null||periodCover===undefined||Number.isNaN(periodCover)?states.review
      :periodCover<=3?states.critical
      :periodCover<=7?states.soon:states.good;
    if(state.tone!=='gray')totals[state.tone]++;
    if(!groups.has(row.product))groups.set(row.product,{name:row.product,variants:[],stock:0,known:0});
    const product=groups.get(row.product);
    if(hasStock){product.stock+=Math.max(0,row.stock);product.known++;}
    product.variants.push({row,state,units:periodUnits,cover:periodCover,forecast});
  }
  const compare=(a,b)=>a.state.rank-b.state.rank||(a.cover??Infinity)-(b.cover??Infinity)||(b.units??0)-(a.units??0);
  const products=Array.from(groups.values());
  for(const product of products){
    product.variants.sort(compare);
    product.unitsOrdered=product.variants.reduce((sum,variant)=>sum+Math.max(0,variant.units||0),0);
    const active=product.variants.filter(v=>v.state!==states.inactive);
    const demandOf = v => v.units;
    const knownDemand = active.every(v=>Number.isFinite(demandOf(v))&&demandOf(v)>=0);
    const totalDemand = knownDemand ? active.reduce((sum,v)=>sum+demandOf(v),0) : 0;
    const flagged = active.filter(v=>v.state.tone==="red"||v.state.tone==="orange");
    const allOut = active.length>0 && active.every(v=>v.state===states.out);
    const redDemand = totalDemand ? flagged.reduce((sum,v)=>sum+(v.state.tone==="red"?demandOf(v):0),0) : 0;
    const flaggedDemand = totalDemand ? flagged.reduce((sum,v)=>sum+demandOf(v),0) : 0;
    const highestDemand = totalDemand ? Math.max(...active.map(demandOf)) : 0;
    const topSizeFlagged = highestDemand>0 && flagged.some(v=>demandOf(v)===highestDemand);
    if (!active.length) product.tone="gray";
    else if (allOut || (totalDemand>0 && redDemand*2>=totalDemand)) product.tone="red";
    else if (active.some(v=>v.state===states.review) || topSizeFlagged || (totalDemand>0 && flaggedDemand*5>=totalDemand) ||
      (!totalDemand && flagged.length>0)) product.tone="orange";
    else product.tone="green";
    const history = product.variants[0].row;
    product.unitsOrdered = history.ordersAll;
  }
  products.sort((a,b)=>b.unitsOrdered-a.unitsOrdered||a.name.localeCompare(b.name));
  return {states,totals,products};
}
function renderInventory(){
  if(!dashboard)return;
  loadMonthlyInventory();
  const data=dashboard.inventory,view=inventoryView,content=$('content');
  const title='';
  const historyThrough=(monthlyInventoryState.data?.variants||[]).reduce((date,v)=>v.stockThrough>date?v.stockThrough:date,'');
  if(!data?.variants?.length){
    content.innerHTML=title+'<div class="panel"><p class="empty">'+esc(data?.status||'No inventory snapshot is available for this store.')+'</p></div>';
    return;
  }
  const {states,totals,products}=inventoryProductGroups(data,view);
  const number=n=>Number.isFinite(n)?fmt(n):'&mdash;';
  const days=n=>Number.isFinite(n)?n.toLocaleString('en',{maximumFractionDigits:2}):'&mdash;';
  const dot=tone=>'<span class="inv-dot inv-'+tone+'" aria-hidden="true"></span>';
  const legend=[
    ['red','Alert','Out of stock or 3 days or less'],
    ['orange','Needs attention','Over 3 and up to 7 days, or check the data'],
    ['green','Good','More than 7 days left']
  ];
  const cards=products.slice(0,view.limit).map(product=>{
    const tone=product.tone;
    const imageUrl=product.variants.find(v=>v.row.imageUrl)?.row.imageUrl;
    const thumbnail=imageUrl?'<img class="inv-thumbnail" alt="" loading="lazy" decoding="async" src="'+esc(imageUrl)+'">':'';
    const rows=product.variants.map(({row,state,units,cover,forecast:demand})=>{
      const out=state===states.out;
      const showForecast=state===states.critical||state===states.soon||state===states.good;
      const forecast=out?'0':days(showForecast?cover:null);
      const date=showForecast&&Number.isFinite(cover)?graphShift(cairoToday(),Math.ceil(cover)):'';
      const shortDate=/^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}):date;
      return '<tr><th scope="row">'+esc(row.variant||'Default')+(row.sku?'<small>SKU '+esc(row.sku)+'</small>':'')+'<small class="inv-state">'+dot(state.tone)+esc(state.label)+'</small></th><td class="inv-stock-value">'+number(row.stock)+'</td><td title="'+esc(demand?.model||'Insufficient data')+'">'+days(units)+'</td><td class="inv-days-left">'+forecast+(showForecast&&date?'<small class="inv-runout" title="'+esc(date)+'">'+esc(shortDate)+'</small>':'')+'</td></tr>';
    }).join('');
    return '<article class="panel inv-product inv-'+tone+'"><header class="inv-product-head">'+thumbnail+'<div class="inv-product-title"><h4>'+dot(tone)+esc(product.name)+'</h4><small>'+fmt(product.variants.length)+' variants'+' · '+fmt(product.unitsOrdered)+' all-time orders'+'</small></div><div class="inv-total"><strong>'+number(product.known?product.stock:null)+'</strong><small>Stock'+(product.known&&product.known<product.variants.length?' (partial)':'')+'</small></div></header><div class="inv-table-wrap"><table class="inv-table" aria-label="'+esc(product.name)+' inventory"><thead><tr><th scope="col" class="inv-variant-col">Variant</th><th scope="col" class="inv-stock-col">Stock</th><th scope="col" class="inv-orders-col">Expected demand<small class="inv-column-note">units / day</small></th><th scope="col" class="inv-days-left">Expected Days to Run Out</th></tr></thead><tbody>'+rows+'</tbody></table></div></article>';
  }).join('');
  const css='<style>.inv-red{--inv-accent:#b42318;--inv-soft:#ffd9d5}.inv-orange{--inv-accent:#a14907;--inv-soft:#ffe5b8}.inv-green{--inv-accent:#067647;--inv-soft:#c9efda}.inv-gray{--inv-accent:#667085;--inv-soft:#f2f4f7}.inv-dot{display:inline-block;width:.65rem;height:.65rem;flex:none;border-radius:50%;background:var(--inv-accent)}.inv-legend,.inv-heading{display:flex;flex-wrap:wrap;gap:12px}.inv-legend{margin:16px 0}.inv-legend>div{flex:1 1 190px;background:var(--inv-soft);border-radius:12px;padding:12px;color:var(--inv-accent)}.inv-legend strong,.inv-state,.inv-product h4{display:flex;align-items:center;gap:7px}.inv-legend small,.inv-product small{display:block;margin-top:4px}.inv-heading{align-items:center;justify-content:space-between}.inv-heading h3,.inv-product h4{margin:0}.inv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,max(205px,calc((100% - 50px) / 6))),1fr));align-items:start;gap:10px}.inv-product{min-width:0;padding:0;overflow:hidden;border-radius:8px;border-top:4px solid var(--inv-accent)}.inv-product-head{display:flex;justify-content:space-between;align-items:flex-start;gap:6px;padding:7px 6px;background:var(--inv-soft);color:#192230}.inv-product-title{min-width:0;flex:1}.inv-thumbnail{display:block;flex:0 0 36px;width:36px;height:42px;object-fit:cover;object-position:center;background:#fff;border:1px solid #17203314;border-radius:5px}.inv-product h4{align-items:flex-start;font-size:12px;line-height:1.25;overflow-wrap:anywhere;gap:4px}.inv-product h4 .inv-dot{margin-top:2px}.inv-product small{font-size:10px;line-height:1.15;margin-top:2px;overflow-wrap:anywhere}.inv-total{text-align:right;min-width:35px;max-width:36%}.inv-total strong{font-size:15px;line-height:1.1}.inv-table-wrap{overflow:auto}.inv-table{width:100%;border-collapse:collapse;font-size:11px;line-height:1.15}.inv-table th,.inv-table td{padding:5px 4px;border-bottom:1px solid #e5e7eb;text-align:right;vertical-align:top}.inv-table th:first-child{text-align:left}.inv-table thead th{font-size:10px;white-space:normal}.inv-table{table-layout:fixed}.inv-table thead th{padding-right:4px!important}.inv-table thead th.inv-variant-col{width:33%}.inv-table thead th.inv-stock-col{width:17%}.inv-table thead th.inv-orders-col{width:21%}.inv-table thead th.inv-days-left{width:29%}.inv-table .inv-stock-col,.inv-table .inv-orders-col,.inv-table .inv-stock-value{text-align:center}.inv-table td.inv-stock-value,.inv-table td.inv-days-left{font-size:10px;font-variant-numeric:tabular-nums}.inv-table td.inv-days-left .inv-runout{font-size:9px}.inv-table th.inv-days-left,.inv-table td.inv-days-left{text-align:center;vertical-align:middle}.inv-table .inv-column-note{font-size:8px;line-height:1.25;font-weight:500;white-space:normal;overflow-wrap:normal;color:#596579;margin-top:2px}.inv-table thead th{position:relative;white-space:nowrap;overflow-wrap:normal}.inv-table thead th .col-grip{position:absolute;top:1px;right:1px;margin:0;font-size:8px;opacity:0}.inv-table thead th:hover .col-grip,.inv-table thead th:focus-within .col-grip{opacity:1}.inv-table th,.inv-table td{white-space:normal;overflow-wrap:anywhere}.inv-table .inv-runout{color:#596579;font-variant-numeric:tabular-nums}.inv-table small.inv-state{align-items:baseline}.inv-table tbody tr:last-child>*{border-bottom:0}.inv-table small.inv-state{display:flex;font-weight:500;gap:3px}.inv-state .inv-dot{width:.45rem;height:.45rem}#inventory-more{margin-top:14px}</style>';
  content.innerHTML=css+title+'<div class="banner"><span>Last Shopify update: '+esc(data.updated||'Unknown')+'</span><span>Stock estimate uses: '+'Shared adaptive demand model'+'</span></div><div class="inv-legend" aria-label="Variant stock status">'+legend.map(([tone,label,help])=>'<div class="inv-'+tone+'"><strong>'+dot(tone)+label+' &middot; '+fmt(totals[tone])+' variants</strong><small>'+help+'</small></div>').join('')+'</div><section><div class="inv-heading"><h3>Products Inventory</h3><div class="inv-actions"><label>Estimate Demand Based On <select id="inventory-period" class="btn" aria-label="Estimate Demand Based On">'+[['adaptive','Adaptive · 70/30 + sell-outs'],[7,'Last 7 days + sell-outs'],[30,'Last 30 days + sell-outs'],[60,'Last 60 days + sell-outs'],[0,'All available history + sell-outs']].map(([n,label])=>'<option value="'+n+'" '+(String(n)===String(view.period)?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div></div><p class="hint inventory-brief">Showing '+fmt(Math.min(view.limit,products.length))+' of '+fmt(products.length)+' products, ranked by all-time orders. Demand history through '+esc(historyThrough||'unavailable')+'.</p><details class="inv-demand-notes"><summary class="btn">Notes · demand, colors &amp; run-out</summary>'+inventoryDemandNotes().map(text=>'<p>'+esc(text)+'</p>').join('')+'</details><div class="inv-grid">'+cards+'</div>'+(products.length>view.limit?'<button class="btn" id="inventory-more">Load more products</button>':'')+'</section>';
  $('inventory-period').onchange=e=>{view.period=e.target.value==='adaptive'?'adaptive':Number(e.target.value);renderInventory();$('inventory-period').focus();};
  $('inventory-more')?.addEventListener('click',()=>{view.limit+=18;renderInventory();});
}

