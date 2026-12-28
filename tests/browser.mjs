// Opens the real app in Edge as separate devices against the pretend GitHub. Used by app.test.mjs and screens.test.mjs.
import{spawn}from'node:child_process';import fs from'node:fs';import os from'node:os';import path from'node:path';import{start}from'./fake_github.mjs';
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export const until=async(f,n,ms=8000)=>{const e=Date.now()+ms;for(;;){let v;try{v=await f()}catch{}if(v)return v;if(Date.now()>e)throw Error('timeout: '+n);await wait(60)}};
export const CODE='green tram 42';
export async function run(folder,shots,test){
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'jobs-')),edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+prof,'--no-first-run','about:blank'],{stdio:'ignore'});
const gh=await start(folder);let bad=0,ws;
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':x)};
try{
  const pf=path.join(prof,'DevToolsActivePort'),[port,p]=(await until(()=>fs.existsSync(pf)&&fs.readFileSync(pf,'utf8').includes('/')&&fs.readFileSync(pf,'utf8'),'edge')).split('\n');
  ws=new WebSocket('ws://127.0.0.1:'+port+p.trim());await new Promise(r=>ws.onopen=r);
  let n=0;const waiting={},errors=[];
  ws.onmessage=m=>{const j=JSON.parse(m.data);if(j.id){waiting[j.id]?.(j);delete waiting[j.id]}else if(j.method==='Runtime.exceptionThrown')errors.push(j.params.exceptionDetails.exception?.description||j.params.exceptionDetails.text);else if(j.method==='Log.entryAdded'&&/Content Security|Refused/.test(j.params.entry.text))errors.push(j.params.entry.text)};
  const cmd=(method,params={},sessionId)=>new Promise((r,no)=>{const id=++n;waiting[id]=j=>j.error?no(Error(method+': '+j.error.message)):r(j.result);ws.send(JSON.stringify({id,method,params,sessionId}))});
  async function device(name,w,h,mobile){
    const{browserContextId}=await cmd('Target.createBrowserContext'),{targetId}=await cmd('Target.createTarget',{url:'about:blank',browserContextId}),{sessionId:s}=await cmd('Target.attachToTarget',{targetId,flatten:true});
    const c=(m,p)=>cmd(m,p,s);await c('Runtime.enable');await c('Log.enable');await c('Page.enable');
    await c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});if(mobile)await c('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'});
    await c('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.clipboard.writeText=async t=>{window.__clip=t}'});await c('Page.navigate',{url:gh.url});
    const d={js:async e=>{const r=await c('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value},
      see:(t,ms)=>until(()=>d.js(`document.body.innerText.includes(${JSON.stringify(t)})`),name+' shows '+t,ms).then(()=>true,async e=>{throw Error(e.message+'\n'+(await d.js('document.body.innerText')).slice(0,900))}),
      fill:(q,v)=>d.js(`(()=>{const e=document.querySelector(${JSON.stringify(q)});e.focus();e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur()})()`),
      key:k=>c('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:k,windowsVirtualKeyCode:{Escape:27,Enter:13}[k]}).then(()=>c('Input.dispatchKeyEvent',{type:'keyUp',key:k,code:k})),cdp:c,
      click:q=>d.js(`(()=>{const e=[...document.querySelectorAll('button,a')].find(x=>x.offsetParent&&(${/^[.#[]/.test(q)}?x.matches(${JSON.stringify(/^[.#[]/.test(q)?q:'nope')}):x.textContent.trim()===${JSON.stringify(q)}));if(!e)throw Error('no button '+${JSON.stringify(q)});e.click()})()`),
      go:async v=>{await d.js(`location.hash=${JSON.stringify(v)}`);await wait(150)},pull:()=>d.js('store.pull().catch(()=>{})'),reload:async()=>{await c('Page.reload');await wait(500)},
      sign:()=>d.js(`[...document.querySelectorAll('.sign a span:last-child')].map(x=>+x.textContent).join()`),
      wide:()=>d.js('document.documentElement.scrollWidth-innerWidth'),
      dark:v=>c('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:v?'dark':'light'}]}),
      shot:async f=>{if(!shots)return;await d.js('document.getElementById("toast").hidden=true');const r=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(shots,f+'.png'),Buffer.from(r.data,'base64'))}};
    return d;
  }
  const connect=async(d,key,code=CODE,again=code)=>{await d.fill('[name=repo]','me/job-tracker');await d.fill('[name=key]',key);if(await d.js('!!document.querySelector("[name=again]")')){await d.fill('[name=code]',code);await d.fill('[name=again]',again)}await d.click('Connect')};
  await test({gh,ok,device,cmd,connect,mine:()=>gh.read('app/mine.json')});
  ok('no page errors',!errors.length,errors.join('\n'));
}catch(e){bad++;console.log('FAIL',e.message)}finally{ws?.close();gh.close();edge.kill();await wait(600);try{fs.rmSync(prof,{recursive:true,force:true})}catch{}}
console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
}
