import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const engine=fs.readFileSync(new URL('../monthly-inventory-engine.js',import.meta.url),'utf8');
function model(){const c=vm.createContext({});vm.runInContext(engine+';globalThis.logic={estimateInventoryDemand,adaptiveInventoryDemand,detectInventorySellout,buildMonthlyInventory};',c);return c.logic;}
const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
test('70/30 baseline uses distinct latest 30 / preceding 60 day windows, excludes future evidence',()=>{
 const m=model(),day='2026-12-03',rows=Array.from({length:90},(_,i)=>({date:shift(day,-90+i),units:i<60?2:10}));
 const r=m.estimateInventoryDemand([...rows,{date:day,units:10000}],day);assert.equal(r.demand,7.6);assert.equal(r.model,'70/30');
 assert.equal(m.estimateInventoryDemand([],day).demand,null);
});
test('rapid demand responds to verified one and two day sellouts, fades without hindsight and expires',()=>{
 const m=model(),rows=[{date:'2026-11-01',opening:30,units:18,stock:12,exact:true},{date:'2026-11-02',opening:12,units:12,stock:0,exact:true}];
 const rapid=m.detectInventorySellout(rows);assert.equal(rapid.rate,15);assert.equal(rapid.days,2);
 assert.equal(m.detectInventorySellout([{date:'2026-11-01',opening:30,units:30,stock:0,exact:true}]).rate,30);
 const eligible=Array.from({length:20},(_,i)=>({date:shift('2026-11-01',-20+i),units:5}));
 const next=m.adaptiveInventoryDemand(eligible,'2026-11-03',rapid),week=m.adaptiveInventoryDemand(eligible,'2026-11-10',rapid);
 assert.ok(next.demand>13&&next.demand<15);assert.ok(week.demand<next.demand);
 assert.equal(m.adaptiveInventoryDemand(eligible,'2026-11-02',rapid).rapid,null);assert.equal(m.adaptiveInventoryDemand(eligible,'2026-12-03',rapid).rapid,null);
});
test('stock corrections, tiny cycles, ambiguous quantities and missing dates cannot create sellout demand',()=>{
 const m=model(),row={date:'2026-11-01',opening:30,units:30,stock:0,exact:true};
 assert.equal(m.detectInventorySellout([{...row,units:2}]),null);assert.equal(m.detectInventorySellout([{...row,opening:2,units:2}]),null);assert.equal(m.detectInventorySellout([{...row,exact:false}]),null);
 assert.equal(m.detectInventorySellout([{...row,units:18,stock:12},{...row,date:'2026-11-03',opening:12,units:12}]),null);
});
function fixture(){return {history:[['','','','','','2026-11-01','2026-11-02','2026-11-03','2026-11-04','2026-11-05'],['','gid-M','Mulberry','M','',30,12,0,0,0],['','gid-XL','Mulberry','XL','',100,100,100,100,100]],orders:[['Day','Order','Sales (Product title, Unit price)','Product variant only','Items quantity in cart'],['2026-11-02','A','Mulberry, 100','M',18],['2026-11-03','B','Mulberry, 100','M',12]]};}
test('full engine counts sold-out size losses even when XL remains, never counts the 30 sold units as lost',()=>{
 const m=model(),f=fixture(),r=m.buildMonthlyInventory(f.history,f.orders,'2026-11-06'),product=r.products.find(p=>p.name==='Mulberry'),variant=r.variants.find(v=>v.size==='m');
 assert.equal(product.unitsSold,30);assert.equal(product.lostUnitsPartial,true);assert.ok(product.lostUnits>20&&product.lostUnits<26);
 assert.equal(product.daily.find(d=>d.date==='2026-11-03').lost,null);assert.equal(variant.forecasts.adaptive.rapid.units,30);assert.equal(variant.stockThrough,'2026-11-05');
 const cut=m.buildMonthlyInventory(f.history,f.orders,'2026-11-03');assert.equal(cut.variants.find(v=>v.size==='m').forecasts.adaptive.rapid,null);
});
test('Inventory cover and risk are calculated from shared size-level demand, with unknown and inactive states preserved',()=>{
 const source=fs.readFileSync(new URL('../inventory-demand-ui.js',import.meta.url),'utf8'),c=vm.createContext({inventoryView:{},monthlyInventoryState:{data:{asOf:'2026-12-03',variants:[{product:'Mulberry',size:'m',stockThrough:'2026-12-02',forecasts:{adaptive:{demand:10,age:1}}}]}},cairoToday:()=> '2026-12-03',graphShift:shift});
 vm.runInContext(source.slice(0,source.indexOf('function renderInventory(){'))+';globalThis.group=inventoryProductGroups;',c);
 const variants=[{product:'Mulberry',variant:'M',active:true,tracked:true,stock:20,ordersAll:10},{product:'Other',variant:'XL',active:true,tracked:true,stock:30,ordersAll:2},{product:'Old',variant:'S',active:false,tracked:true,stock:0,ordersAll:0}];
 const r=c.group({variants},{period:'adaptive'});assert.equal(r.products[0].variants[0].cover,2);assert.equal(r.products[0].tone,'red');assert.equal(r.totals.red,1);assert.equal(r.totals.orange,1);assert.equal(r.products[2].tone,'gray');
});
