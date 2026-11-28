/** Install as MetaDailyImporter.gs beside MetaPlatformsImporter.gs and GA4EgyptImporter.gs. */
var MD4_ = Object.freeze({handler:'syncMetaDaily', configKey:'META_DAILY_CONFIG_V1',jobKey:'META_DAILY_JOB_V1',
  headers:['Day','Campaign name','Campaign ID','Adset Name','Adset Id','Ad Name','Ad Id','Amount spent','CPM (cost per 1,000 impressions)','CTR (link click-through rate)','Outbound clicks','Landing page views','Adds to cart','Purchases','Checkouts Initiated','Objective','Creative thumbnail URL','Creative Facebook URL','Campaign delivery','Ad set delivery','Ad delivery','Messaging conversations started','3-second video plays','Video plays at 25%','Video plays at 50%','Video plays at 75%','Video plays at 100%','Video average play time','Video plays','Post engagements','Frequency','Video length']});

/** One entry point for setup, scheduled runs, manual refresh and recovery. */
function syncMetaDaily() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  var props=PropertiesService.getUserProperties(), lock=LockService.getScriptLock(), config;
  if(!lock.tryLock(20000)){config=ga4ReadJson_(props,MD4_.configKey)||{};md4Continue_(config,props,120000);return;}
  try {
    config=ga4ReadJson_(props,MD4_.configKey)||{};
    md4RemoveContinuation_(config);
    var options=Sheets.Spreadsheets.Values.get(MP4_.spreadsheetId,"'Automation Settings'!AU10:AU25",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[];
    var at=function(i){return options[i]&&options[i][0]!==undefined?options[i][0]:'';};
    if(at(4)===true){props.deleteProperty(MP4_.tokenKey);mp4Values_([{range:"'Automation Settings'!AU14",values:[[false]]}]);}
    var auth=ga4ReadJson_(props,MP4_.tokenKey);
    if(!auth||auth.appId!==mp4Credentials_().appId||!auth.accessToken||auth.expiresAt<=Date.now()+60000){
      mp4Values_([{range:"'Automation Settings'!AU12",values:[[mp4LoginUrl_(props,'daily')]]}]);
      md4Status_('Open the Facebook login link in AU12, authorize, enter an ad account ID in AU10 and run syncMetaDaily.');return;
    }
    var id=mp4AccountId_(at(0)), hours=Number(at(12)), attribution=mp4Attribution_(String(at(15)));
    if(!id){md4Status_('Enter your ad account ID in AU10, then run syncMetaDaily.');return;}
    if([1,2,4,6,8,12].indexOf(hours)<0||at(6)!=='Raw Ga4 & Meta Ads Data'||at(7)!=='A:AF'||String(at(8))!=='2'||String(at(9))!=='3'||String(at(13))!=='1')throw Error('Check the daily Meta export location and refresh interval in AT:AU.');
    var account=mp4Graph_(id,{fields:'id,name,currency,timezone_name'},auth.accessToken);
    if(account.id!==id||!account.currency||!account.timezone_name)throw Error('The daily Meta ad account could not be validated.');
    var today=ga4Day_(new Date(),account.timezone_name);
    if(config.accountId&&config.accountId!==id){if(md4Read_().length)throw Error('To switch accounts, manually clear only Raw Ga4 & Meta Ads Data!A3:AF first. Keep row 2 and other columns. The script has not cleared any old data.');config.startDate=ga4ShiftDay_(today,-1);props.deleteProperty(MD4_.jobKey);}
    if(config.scheduleHours&&config.scheduleHours!==hours){mp4DeleteTrigger_(config.scheduleId);delete config.scheduleId;}
    config.accountId=id;config.timeZone=account.timezone_name;config.currency=account.currency;config.scheduleHours=hours;config.startDate=config.startDate||ga4ShiftDay_(today,-1);
    if(!ScriptApp.getProjectTriggers().some(function(t){return t.getUniqueId()===config.scheduleId;}))config.scheduleId=ScriptApp.newTrigger(MD4_.handler).timeBased().everyHours(hours).create().getUniqueId();
    props.setProperty(MD4_.configKey,JSON.stringify(config));
    mp4Values_([{range:"'Automation Settings'!AU11",values:[[account.currency]]},{range:"'Automation Settings'!AU24",values:[[account.timezone_name]]},{range:"'Automation Settings'!AU12",values:[['Connected — check AU14 to change Facebook login.']]}]);
    md4Continue_(config,props,7*60000);
    var started=Date.now(),job=ga4ReadJson_(props,MD4_.jobKey);
    if(!job||job.today!==today||job.accountId!==id||job.attribution!==attribution){job={today:today,accountId:id,attribution:attribution,cycleId:Utilities.getUuid()};props.setProperty(MD4_.jobKey,JSON.stringify(job));}
    var counts={},completed={},ledger=md4Ledger_(id);md4Read_().forEach(function(r){counts[r[0]]=(counts[r[0]]||0)+1;});ledger.forEach(function(r){completed[r.day]=r;});
    var queue=ga4Days_(config.startDate,today).filter(function(day){var item=completed[day];return(!item||item.count!==(counts[day]||0)||day>=ga4ShiftDay_(today,-1))&&(!item||item.cycleId!==job.cycleId||item.count!==(counts[day]||0));}).sort().reverse();
    var warnings=[];
    while(queue.length){
      if(Date.now()-started>220000){md4Status_('Continuing automatically; '+queue.length+' dates remain.');md4Continue_(config,props,60000);return;}
      var day=queue[0];md4Status_('Importing '+day+'; '+queue.length+' dates remain.');
      var rows=md4FetchDay_(id,day,auth.accessToken,started,attribution,warnings);if(!rows){md4Continue_(config,props,60000);return;}
      md4Publish_(config,day,rows,job);queue.shift();
    }
    var stamp=Utilities.formatDate(new Date(),config.timeZone,'yyyy-MM-dd HH:mm:ss');
    mp4Values_([{range:"'Automation Settings'!AU30:AU32",values:[[stamp],['Import cycle complete.'],['Today is partial. Delivery and creative details are current at sync time. Video length is blank if Meta does not expose it. '+(warnings.length?'Some optional creative/video details were unavailable. ':'')+'Only today and yesterday refresh; older attribution values are retained.']]},{range:"'Raw Ga4 & Meta Ads Data'!A1",values:[['Meta daily · '+account.name+'\nLast updated '+stamp]]}]);
    props.deleteProperty(MD4_.jobKey);md4RemoveContinuation_(config);props.setProperty(MD4_.configKey,JSON.stringify(config));console.log('Meta daily complete. Every '+hours+' hours; today and yesterday.');
  }catch(error){
    if(error.reconnect)props.deleteProperty(MP4_.tokenKey);md4Status_('Import stopped: '+String(error.message||error).slice(0,700));
    if(error.temporary||ga4ErrorKind_(String(error.message||error))==='temporary')md4Continue_(config,props,10*60000);else{md4RemoveContinuation_(config);props.setProperty(MD4_.configKey,JSON.stringify(config));}throw error;
  }finally{lock.releaseLock();}
}
function md4Status_(text){mp4Values_([{range:"'Automation Settings'!AU31",values:[[text]]}]);}
function md4RemoveContinuation_(config){mp4DeleteTrigger_(config.continuationId);delete config.continuationId;}
function md4Continue_(config,props,delay){md4RemoveContinuation_(config);config.continuationId=ScriptApp.newTrigger(MD4_.handler).timeBased().after(delay).create().getUniqueId();props.setProperty(MD4_.configKey,JSON.stringify(config));}
function md4Request_(day,after,attribution){var q={fields:'date_start,date_stop,campaign_name,campaign_id,adset_name,adset_id,ad_name,ad_id,spend,cpm,inline_link_click_ctr,outbound_clicks,actions,objective,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p100_watched_actions,video_avg_time_watched_actions,video_play_actions,frequency',level:'ad',time_increment:'1',time_range:JSON.stringify({since:day,until:day}),action_attribution_windows:JSON.stringify([attribution]),limit:'500'};if(after)q.after=after;return q;}
function md4Single_(actions){if(actions===undefined)return '';if(!Array.isArray(actions)||actions.length>1)throw Error('Unexpected Meta single-action metric.');return actions.length?mp4Number_(actions[0].value,true):'';}
function md4StatusLabel_(status){return String(status||'').toLowerCase().split('_').map(function(s){return s?s[0].toUpperCase()+s.slice(1):'';}).join(' ');}
function md4Row_(r,day,window,details){
  if(r.date_start!==day||r.date_stop!==day||!/^\d+$/.test(String(r.ad_id||'')))throw Error('Unexpected Meta daily date or ad ID.');
  details=details||{};var creative=details.creative||{},story=String(creative.effective_object_story_id||''),ctr=mp4Number_(r.inline_link_click_ctr,true);
  var action=function(types,conversion){return mp4Action_(r.actions,types,conversion?window:'default',Boolean(conversion));};
  return [day,String(r.campaign_name||''),String(r.campaign_id||''),String(r.adset_name||''),String(r.adset_id||''),String(r.ad_name||''),String(r.ad_id),mp4Number_(r.spend,false),mp4Number_(r.cpm,true),ctr===''?'':ctr/100,md4Single_(r.outbound_clicks),action(['landing_page_view']),action(['omni_add_to_cart','add_to_cart','offsite_conversion.fb_pixel_add_to_cart'],true),action(['omni_purchase','purchase','offsite_conversion.fb_pixel_purchase','onsite_conversion.purchase'],true),action(['omni_initiated_checkout','initiate_checkout','offsite_conversion.fb_pixel_initiate_checkout'],true),String(r.objective||(details.campaign||{}).objective||''),md4Https_(creative.thumbnail_url),/^\d+_\d+$/.test(story)?'https://www.facebook.com/'+story:'',md4StatusLabel_((details.campaign||{}).effective_status),md4StatusLabel_((details.adset||{}).effective_status),md4StatusLabel_(details.effective_status),action(['onsite_conversion.messaging_conversation_started_7d','onsite_conversion.messaging_conversation_started']),action(['video_view']),md4Single_(r.video_p25_watched_actions),md4Single_(r.video_p50_watched_actions),md4Single_(r.video_p75_watched_actions),md4Single_(r.video_p100_watched_actions),md4Single_(r.video_avg_time_watched_actions),md4Single_(r.video_play_actions),action(['post_engagement']),mp4Number_(r.frequency,true),details.videoLength===undefined?'':mp4Number_(details.videoLength,true)];
}
function md4Https_(url){return /^https:\/\//i.test(String(url||''))?String(url):'';}
function md4VideoId_(item){var c=item.creative||{},ids=[c.video_id,((c.object_story_spec||{}).video_data||{}).video_id].concat(((c.asset_feed_spec||{}).videos||[]).map(function(v){return v.video_id;})),seen={};ids.forEach(function(v){if(/^\d+$/.test(String(v||'')))seen[String(v)]=true;});var unique=Object.keys(seen);return unique.length===1?unique[0]:'';}
function md4FetchDay_(id,day,token,started,window,warnings){
  var after,all=[],keys={},cursors={};
  do{if(Date.now()-started>220000)return null;var page=mp4Graph_(id+'/insights',md4Request_(day,after,window),token);if(!Array.isArray(page.data))throw Error('Invalid Meta daily report. Previous data retained.');page.data.forEach(function(r){var key=String(r.ad_id);if(keys[key])throw Error('Duplicate daily ad ID. Previous data retained.');keys[key]=true;all.push(r);});after=page.paging&&page.paging.next&&page.paging.cursors&&page.paging.cursors.after;if(page.paging&&page.paging.next&&!after)throw Error('Incomplete Meta daily pagination.');if(after&&cursors[after])throw Error('Repeated Meta daily cursor.');if(after)cursors[after]=true;}while(after);
  var metadata=md4Details_(Object.keys(keys),token,started,warnings);if(!metadata)return null;
  return all.map(function(r){return md4Row_(r,day,window,metadata[r.ad_id]);});
}
function md4Details_(ids,token,started,warnings){
  var result={},cache=CacheService.getUserCache(),missing=[];
  ids.forEach(function(id){var stored=cache.get('MD4_AD_V2_'+id);if(stored){try{result[id]=JSON.parse(stored);}catch(ignored){missing.push(id);}}else missing.push(id);});
  // Graph v26+ removed the root ids query. Read each authorized ad node and
  // cache immediately so an interrupted run resumes its remaining metadata.
  for(var i=0;i<missing.length;i++){
    if(Date.now()-started>220000)return null;var adId=missing[i],item;
    try{item=mp4Graph_(adId,{fields:'id,account_id,effective_status,campaign{id,effective_status,objective},adset{id,effective_status},creative{thumbnail_url,effective_object_story_id,video_id,object_story_spec,asset_feed_spec}'},token);}catch(error){if(error.temporary||error.reconnect)throw error;warnings.push('ad');item={};}
    if(String(item.id||'')!==adId){warnings.push('ad');item={};}result[adId]=item;
    try{cache.put('MD4_AD_V2_'+adId,JSON.stringify(item),600);}catch(ignored){}
  }
  var videoIds={};Object.keys(result).forEach(function(id){var video=md4VideoId_(result[id]);if(video&&result[id].videoLength===undefined)videoIds[video]=true;});
  var videos=Object.keys(videoIds),lengths={};
  for(var j=0;j<videos.length;j++){if(Date.now()-started>220000)return null;var videoId=videos[j],stored=cache.get('MD4_VIDEO_'+videoId),response;
    if(stored!==null){lengths[videoId]=JSON.parse(stored);continue;}
    try{response=mp4Graph_(videoId,{fields:'id,length'},token);}catch(error){if(error.temporary||error.reconnect)throw error;response={};warnings.push('video');}
    lengths[videoId]=response&&response.length!==undefined?mp4Number_(response.length,true):'';if(lengths[videoId]==='')warnings.push('video');
    try{cache.put('MD4_VIDEO_'+videoId,JSON.stringify(lengths[videoId]),3600);}catch(ignored){}
  }
  Object.keys(result).forEach(function(id){var item=result[id],video=md4VideoId_(item);if(lengths[video]!==undefined)item.videoLength=lengths[video];try{cache.put('MD4_AD_V2_'+id,JSON.stringify(item),600);}catch(ignored){}});
  return result;
}
function md4Read_(){return md4Normalize_(Sheets.Spreadsheets.Values.get(MP4_.spreadsheetId,"'Raw Ga4 & Meta Ads Data'!A3:AF",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[]);}
function md4Normalize_(rows){var seen={};return rows.filter(function(r){return r[0]!==''&&r[0]!==undefined&&r[0]!==null;}).map(function(r){var row=r.slice(0,32);while(row.length<32)row.push('');row=row.map(function(v){return v===null||v===undefined?'':v;});row[0]=typeof row[0]==='number'?new Date(Date.UTC(1899,11,30)+Math.round(row[0])*86400000).toISOString().slice(0,10):String(row[0]);if(!/^\d{4}-\d{2}-\d{2}$/.test(row[0])||!/^\d+$/.test(String(row[6])))throw Error('Unexpected date or ad ID in existing daily export.');row[2]=String(row[2]);row[4]=String(row[4]);row[6]=String(row[6]);var key=row[0]+'|'+row[6];if(seen[key])throw Error('Duplicate existing daily date/ad ID.');seen[key]=true;return row;});}
function md4Ledger_(id){return(Sheets.Spreadsheets.DeveloperMetadata.search({dataFilters:[{developerMetadataLookup:{metadataKey:'META_DAILY_'+id,metadataLocation:{sheetId:MP4_.sheetId},locationMatchingStrategy:'EXACT_LOCATION'}}]},MP4_.spreadsheetId).matchedDeveloperMetadata||[]).map(function(m){var v=JSON.parse(m.developerMetadata.metadataValue);v.metadataId=m.developerMetadata.metadataId;return v;});}
function md4Publish_(config,day,fresh,job){
  var raw=Sheets.Spreadsheets.Values.get(MP4_.spreadsheetId,"'Raw Ga4 & Meta Ads Data'!A3:AF",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[],old=md4Normalize_(raw),merged=old.filter(function(r){return r[0]!==day;}).concat(fresh).sort(function(a,b){return b[0].localeCompare(a[0])||a[6].localeCompare(b[6]);});
  var meta=Sheets.Spreadsheets.get(MP4_.spreadsheetId,{fields:'sheets.properties'}).sheets.filter(function(s){return s.properties.sheetId===MP4_.sheetId;})[0];if(!meta||merged.length+2>meta.properties.gridProperties.rowCount)throw Error('No remaining raw export capacity.');
  var previous=md4Ledger_(config.accountId).filter(function(r){return r.day===day;})[0],value=JSON.stringify({day:day,count:fresh.length,attribution:job.attribution,cycleId:job.cycleId,importedAt:new Date().toISOString()});
  var ledger=previous?{updateDeveloperMetadata:{dataFilters:[{developerMetadataLookup:{metadataId:previous.metadataId}}],developerMetadata:{metadataValue:value},fields:'metadataValue'}}:{createDeveloperMetadata:{developerMetadata:{metadataKey:'META_DAILY_'+config.accountId,metadataValue:value,location:{sheetId:MP4_.sheetId},visibility:'DOCUMENT'}}};
  var requests=[{updateCells:{start:{sheetId:MP4_.sheetId,rowIndex:1,columnIndex:0},rows:[ga4Cells_(MD4_.headers)],fields:'userEnteredValue'}},{updateCells:{range:{sheetId:MP4_.sheetId,startRowIndex:2,endRowIndex:Math.max(raw.length,merged.length,1)+2,startColumnIndex:0,endColumnIndex:32},rows:merged.map(ga4ExportCells_),fields:'userEnteredValue'}},ledger];
  [[0,1,{type:'DATE',pattern:'yyyy-mm-dd'}],[2,3,{type:'TEXT'}],[4,5,{type:'TEXT'}],[6,7,{type:'TEXT'}],[7,9,{type:'NUMBER',pattern:config.currency==='EGP'?'"E£"#,##0.00':'#,##0.00'}],[9,10,{type:'PERCENT',pattern:'0.00%'}],[30,32,{type:'NUMBER',pattern:'0.00'}]].forEach(function(f){requests.push({repeatCell:{range:{sheetId:MP4_.sheetId,startRowIndex:2,endRowIndex:Math.max(merged.length+2,3),startColumnIndex:f[0],endColumnIndex:f[1]},cell:{userEnteredFormat:{numberFormat:f[2]}},fields:'userEnteredFormat.numberFormat'}});});
  Sheets.Spreadsheets.batchUpdate({requests:requests},MP4_.spreadsheetId);
}
