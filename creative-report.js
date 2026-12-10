function creativeDeliveryStatus(value){
  const status=String(value??'').trim().toLowerCase().replace(/_/g,' ');
  if(/^(active|delivering)$/.test(status))return 'active';
  if(/^(inactive|paused|archived|deleted|completed|not delivering|off|campaign paused|ad set paused|adset paused)$/.test(status))return 'inactive';
  return 'unknown';
}

function creativeVideoLengthMap(rows){
  const lengths=new Map();
  for(const row of rows){
    const id=String(row[0]??'').trim(),maximum=Number(row[1]),minimum=Number(row[2]);
    if(!/^\d+$/.test(id)||!Number.isFinite(maximum)||!Number.isFinite(minimum)||minimum<=0||maximum<minimum)continue;
    // Changed/mixed durations cannot be represented by one seconds axis.
    lengths.set(id,maximum-minimum<.05?maximum:null);
  }
  return lengths;
}

// Formula-backed daily creative data. Normalization occurs once per five
// minutes per workbook, not on every date range or navigation.
const ultraCreativeSnapshots = new Map();
const ULTRA_CREATIVE_FRESH_MS = 5 * 60_000;
const ULTRA_CREATIVE_STALE_MS = 12 * 60 * 60_000;

async function readCreativeSnapshot(env,business) {
  const key = business.spreadsheetId;
  const previous = ultraCreativeSnapshots.get(key);
  const age = previous?.data ? Date.now() - previous.data.cachedAt : Infinity;
  if(previous?.data && age < ULTRA_CREATIVE_FRESH_MS) return previous.data;

  function refresh() {
    const cached = ultraCreativeSnapshots.get(key);
    if(cached?.pending) return cached.pending;
    const pending = (async()=>{
        const read=(sheet,range)=>env.readLocalOrders
          ?env.readLocalOrders(business.spreadsheetId,sheet,range,readPublicSheet)
          :readPublicSheet(business.spreadsheetId,sheet,range).then(rows=>({rows,fallback:false}));
        const mapping=parseWebsiteMapping((await read('Website Mapping and Metrics','A1:G180')).rows);
        if(!mapping.has('creativeAnalysis.range'))throw Error('Creative Analysis mapping is missing.');
        const range=mapRange(mapping,'creativeAnalysis.range');
        const [{rows:sourceRows,fallback,capturedAt},lengthRows]=await Promise.all([
          read(range.sheet,range.value),
          readPublicSheetOriginal(business.spreadsheetId,'Raw Ga4 & Meta Ads Data','A2:AF',false,'select G, max(AF), min(AF) where G is not null and AF > 0 group by G').catch(error=>{console.warn('[creative-lengths]',error.message);return [];})
        ]);
        const raw=range.sheet===RAW_MARKETING_SHEET?rawCreativeSourceRows(sourceRows):sourceRows;
        const videoLengths=creativeVideoLengthMap(lengthRows);
        if(raw.some(r=>r.some(v=>/^#(REF!|VALUE!|ERROR!|N\/A)/.test(String(v)))))throw Error('The creative reporting formula needs attention. Check the mapped raw source.');
        // Google GViz may omit or coerce the first header row. The sheet's
        // table layout is fixed within the mapped range; identify whether row zero is data
        // by its actual order-date and Ad ID instead of guessing header text.
        const first=raw[0]||[];
        const beginsWithData=Boolean(dateCandidates(first[0])[0]&&String(first[2]??"").trim());
        const dataStart=beginsWithData?0:1;
        const optional=v=>{if(v==null||String(v).trim()==='')return null;const n=Number(String(v).replace(/,/g,''));return Number.isFinite(n)?n:null;};
        const records=raw.slice(dataStart).map(r=>({date:dateCandidates(r[0])[0],name:String(r[1]||''),id:String(r[2]||''),spend:optional(r[3]),cpm:optional(r[4]),ctr:optional(r[5]),purchases:optional(r[6]),thumbnail:String(r[7]||''),messages:optional(r[9]),plays3:optional(r[10]),video25:optional(r[11]),video50:optional(r[12]),video75:optional(r[13]),video100:optional(r[14]),avgTime:optional(r[15]),videoPlays:optional(r[16]),creativeUrl:String(r[19]||''),engagements:optional(r[18]),campaign:String(r[20]||''),adset:String(r[21]||''),clicks:optional(r[22]),impressions:optional(r[23]),linkClicks:optional(r[24]),timeWeight:optional(r[26]),ctrWeight:optional(r[27]),objective:String(r[29]||'').trim(),status:creativeDeliveryStatus(r[30])})).filter(r=>r.date&&r.id);
      
      for(const record of records)record.videoLength=videoLengths.get(record.id)??null;
      const availableFrom=records.reduce((a,r)=>!a||r.date<a?r.date:a,'');
      const availableThrough=records.reduce((a,r)=>r.date>a?r.date:a,'');
      const latestLinks=new Map();
      const remember=(index,r,field,preferTie)=>{
        const value=String(r[field]??"").trim();
        if(!r.id||!r.date||!/^https:\/\//i.test(value))return;
        const prior=index.get(r.id);
        if(!prior||r.date>prior.date||(preferTie&&r.date===prior.date))index.set(r.id,{date:r.date,[field]:value});
      };
      for(const r of records) {
        remember(latestLinks,r,"creativeUrl",false);
      }
      return {records, range:range.sheet, cachedAt:Date.now(), availableFrom,availableThrough,latestLinks,fallback,capturedAt};
    })();
    ultraCreativeSnapshots.set(key,{data:cached?.data||null,pending});
    pending.then(data=>{
      ultraCreativeSnapshots.delete(key);
      ultraCreativeSnapshots.set(key,{data,pending:null});
      while(ultraCreativeSnapshots.size>5)ultraCreativeSnapshots.delete(ultraCreativeSnapshots.keys().next().value);
      console.log("[creative-cache] Indexed",data.records.length,"records");
    },error=>{
      ultraCreativeSnapshots.set(key,{data:cached?.data||null,pending:null});
      console.warn("[creative-cache] Refresh failed",error?.message||String(error));
    });
    return pending;
  }

  if(previous?.data && age < ULTRA_CREATIVE_STALE_MS) {
    // Return immediately with last-good creative records.
    refresh().catch(()=>{});
    return previous.data;
  }
  try { return await refresh(); }
  catch(error){ if(previous?.data)return previous.data; throw error; }
}

async function buildCreativeReport(env,business,start,end){
  const {records,range,latest,latestLinks,availableFrom,availableThrough,fallback,capturedAt}=await readCreativeSnapshot(env,business);
  if(!start)start=availableFrom;
  if(!end)end=availableThrough;
  const span=Math.round((Date.parse(end)-Date.parse(start))/864e5)+1;
  if(!Number.isFinite(span)||span<1)throw Error('Choose a valid date range.');
  const prevEnd=new Date(Date.parse(start)-864e5).toISOString().slice(0,10);
  const prevStart=new Date(Date.parse(start)-span*864e5).toISOString().slice(0,10);
  const selected=records.filter(r=>r.date>=prevStart&&r.date<=end).map(r=>({
    ...r,thumbnail:r.thumbnail,
    creativeUrl:latestLinks.get(r.id)?.creativeUrl||r.creativeUrl
  }));
  return {records:selected,start,end,prevStart,prevEnd,source:range,availableFrom,availableThrough,savedData:fallback,capturedAt:capturedAt||null};
}
