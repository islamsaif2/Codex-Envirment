import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {gzipSync,gunzipSync} from 'node:zlib';

test('stalled sheet reads release slots for queued requests',async()=>{
 const source=fs.readFileSync(new URL('../sheet-response-cache.mjs',import.meta.url),'utf8').replace(/import .*?;\r?\n/,'').replace('export function','function');
 const timers=[];let calls=0;
 const context=vm.createContext({URL,Request,Response,Buffer,gzipSync,gunzipSync,AbortSignal,console,
  setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout(){},
  fetch:()=>{calls++;return new Promise(()=>{});}});
 vm.runInContext(source+';installGoogleSheetResponseCache();',context);
 const jobs=[1,2,3,4].map(i=>context.fetch('https://docs.google.com/spreadsheets/d/test/gviz/tq?sheet='+i).catch(e=>e.message));
 await new Promise(r=>setImmediate(r));assert.equal(calls,3);
 timers[0]();await new Promise(r=>setImmediate(r));assert.equal(calls,4);
 assert.match(await jobs[0],/timed out/);
 timers.slice(1).forEach(fn=>fn());await Promise.all(jobs);
});

test('Creative Analysis runs while a dashboard report waits and duplicate requests coalesce',async()=>{
 const source=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('function refreshDashboard('),source.indexOf('async function dashboardResponse('));
 let release;const blocked=new Promise(resolve=>{release=resolve;});const calls=[];
 const context=vm.createContext({URL,Response,Headers,Buffer,console,env:{},reportQueues:new Map(),dashboardInFlight:new Map(),dashboardFailures:new Map(),keepDashboard(){},
  worker:{fetch:async req=>{const path=new URL(req.url).pathname;calls.push(path);if(path==='/api/dashboard')await blocked;return Response.json({ready:true});}}});
 vm.runInContext(code,context);
 const req=new Request('http://localhost/api/dashboard');
 const dashboard=context.refreshDashboard(req,{});
 assert.equal(context.refreshDashboard(req,{}),dashboard);
 await context.refreshDashboard(new Request('http://localhost/api/creative-analysis'),{});
 assert.deepEqual(calls,['/api/dashboard','/api/creative-analysis']);
 release();await dashboard;
});
