import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
export const SETTINGS_MAX_BYTES=256*1024;
export async function readSettingsFile(file,{maxBytes=SETTINGS_MAX_BYTES}={}){
 const handle=await fs.open(file,'r');
 try{
  const {size}=await handle.stat();
  if(size>maxBytes)throw Error('Decision settings file is too large. Re-read business inputs to rebuild it from the Sheet.');
  // Bounded reads also protect against a concurrent writer growing the file
  // after stat. Never allocate a buffer sized from an unbounded settings file.
  const buffer=Buffer.alloc(size+1);let offset=0;
  while(offset<buffer.length){const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
  if(offset!==size)throw Error('Decision settings changed while being read. Retry the request.');
  return JSON.parse(buffer.subarray(0,size).toString('utf8'));
 }finally{await handle.close();}
}
export async function writeSettingsFile(file,value,{maxBytes=SETTINGS_MAX_BYTES}={}){
 const text=JSON.stringify(value,null,2);
 if(Buffer.byteLength(text)>maxBytes)throw Error('Decision settings exceed their size limit. Previous settings retained.');
 const temp=new URL(file.href+'.'+randomUUID()+'.tmp');
 try{await fs.writeFile(temp,text,'utf8');await fs.rename(temp,file);}
 finally{await fs.rm(temp,{force:true});}
}
