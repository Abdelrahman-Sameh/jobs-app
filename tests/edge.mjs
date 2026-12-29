// Starts one hidden Edge: openEdge('jobs-') gives its process, and edge.dir is its new folder for the profile and temporary files.
// A second small process waits until the test has ended in any way (finished, failed or stopped), closes this Edge
// if it still runs, and removes this folder and no other.
import{spawn}from'node:child_process';import fs from'node:fs';import os from'node:os';import path from'node:path';import{fileURLToPath}from'node:url';
const me=fileURLToPath(import.meta.url),wait=ms=>new Promise(r=>setTimeout(r,ms)),runs=pid=>{try{process.kill(pid,0);return true}catch{return false}};
const helper=(...a)=>spawn(process.execPath,[me,...a],{detached:true,stdio:'ignore',windowsHide:true}).unref();
export function openEdge(name){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),name)),temp=path.join(dir,'temp');fs.mkdirSync(temp);
  const e=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','about:blank'],{stdio:'ignore',env:{...process.env,TEMP:temp,TMP:temp}});
  helper('start',process.pid,e.pid,dir);return Object.assign(e,{dir});
}

const[,script,step,test,pid,dir]=process.argv;
if(script===me&&step==='start')helper('clean',test,pid,dir); // by a process that ends at once, so stopping the test with all its children misses the helper
if(script===me&&step==='clean'&&dir){
  let open=true;while(runs(+test)){open=runs(+pid);await wait(250)}
  if(open)try{process.kill(+pid)}catch{} // not if it had ended before: the number could belong to another program by now
  for(let i=0;i<240&&fs.existsSync(dir);i++){try{fs.rmSync(dir,{recursive:true,force:true})}catch{}await wait(250)} // Windows keeps files locked for a moment
}
