import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {readSettingsFile,writeSettingsFile,SETTINGS_MAX_BYTES} from '../src/settings-file.mjs';
test('oversized onboarding fails before it can allocate a huge string',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ultra-settings-'));const file=pathToFileURL(path.join(dir,'settings.json'));
 try{const h=await fs.open(file,'w');await h.truncate(2*1024*1024*1024);await h.close();await assert.rejects(readSettingsFile(file),/too large/);}
 finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('UTF-8 settings roundtrip remains bounded and failed writes retain the previous file',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ultra-settings-'));const file=pathToFileURL(path.join(dir,'settings.json'));
 const expected={questions:[{id:'goal',selectedKey:'sales',selectedLabel:'زيادة المبيعات المُسلَّمة'}]};
 try{for(let i=0;i<3;i++){await writeSettingsFile(file,expected);assert.deepEqual(await readSettingsFile(file),expected);}
  await assert.rejects(writeSettingsFile(file,{bad:'x'.repeat(SETTINGS_MAX_BYTES)}),/size limit/);
  assert.deepEqual(await readSettingsFile(file),expected);assert.equal((await fs.readdir(dir)).length,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
