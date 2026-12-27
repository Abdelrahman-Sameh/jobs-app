// Drives the real app in Edge as two separate devices against the pretend GitHub.
// Run: node tests/app.test.mjs FOLDER_WITH_state.json_AND_profile.json [folder for screenshots]
import{spawn}from'node:child_process';import fs from'node:fs';import os from'node:os';import path from'node:path';import{start}from'./fake_github.mjs';
const[,,folder,shots]=process.argv,wait=ms=>new Promise(r=>setTimeout(r,ms)),prof=fs.mkdtempSync(path.join(os.tmpdir(),'jobs-'));
const edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+prof,'--no-first-run','about:blank'],{stdio:'ignore'});
const gh=await start(folder);let bad=0,ws;
const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':x)};
const until=async(f,n,ms=8000)=>{const e=Date.now()+ms;for(;;){let v;try{v=await f()}catch{}if(v)return v;if(Date.now()>e)throw Error('timeout: '+n);await wait(60)}};
const mine=()=>gh.read('app/mine.json');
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
      click:q=>d.js(`(()=>{const e=[...document.querySelectorAll('button,a')].find(x=>x.offsetParent&&(${/^[.#[]/.test(q)}?x.matches(${JSON.stringify(/^[.#[]/.test(q)?q:'nope')}):x.textContent.trim()===${JSON.stringify(q)}));if(!e)throw Error('no button '+${JSON.stringify(q)});e.click()})()`),
      go:async v=>{await d.js(`location.hash=${JSON.stringify(v)}`);await wait(150)},pull:()=>d.js('store.pull().catch(()=>{})'),reload:async()=>{await c('Page.reload');await wait(500)},
      sign:()=>d.js(`[...document.querySelectorAll('.sign a span:last-child')].map(x=>+x.textContent).join()`),
      wide:()=>d.js('document.documentElement.scrollWidth-innerWidth'),
      dark:v=>c('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:v?'dark':'light'}]}),
      shot:async f=>{if(!shots)return;await d.js('document.getElementById("toast").hidden=true');const r=await c('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(shots,f+'.png'),Buffer.from(r.data,'base64'))}};
    return d;
  }
  const pc=await device('PC',1200,860,false),ph=await device('iPhone',390,844,true);await pc.dark(false);await ph.dark(false);
  await ph.see('First add the app to your Home Screen');await ph.shot('a-connect');
  const CODE='green tram 42',connect=async(d,key,code=CODE,again=code)=>{await d.fill('[name=repo]','me/job-tracker');await d.fill('[name=key]',key);if(await d.js('!!document.querySelector("[name=again]")')){await d.fill('[name=code]',code);await d.fill('[name=again]',again)}await d.click('Connect')};
  const stored=d=>d.js(`new Promise(r=>{const q=indexedDB.open('jobs-app');q.onsuccess=()=>{const s=q.result.transaction('kv').objectStore('kv'),k=s.getAllKeys(),v=s.getAll();v.onsuccess=()=>{q.result.close();r(k.result.join()+' '+v.result.map(x=>JSON.stringify(x,(n,y)=>y instanceof Uint8Array?new TextDecoder('latin1').decode(y):y)).join())}}})`);
  const setup=async(from,to,code=CODE)=>{await from.go('more');await from.click('Copy setup code');const t=await from.js('window.__clip');await to.go('code');await to.see('Use a setup code');await to.fill('[name=text]',t);await to.fill('[name=code]',code);await to.click('Connect');return t};
  await pc.shot('i-connect-pc');await connect(pc,'test-key','short');ok('refuses a short passcode',await pc.see('at least 8 characters'));
  await connect(pc,'test-key',CODE,'something else');ok('notices two different passcodes',await pc.see('not the same'));
  gh.priv=false;await connect(pc,'test-key');ok('refuses a public repository',await pc.see('That repository is public'));gh.priv=true;
  await connect(pc,'wrong');ok('explains a wrong key',await pc.see('did not accept the key'));
  await connect(pc,'test-key');await pc.see('Interviews and offers');
  const text=await setup(pc,ph,'wrong passcode');ok('a setup code needs the right passcode',await ph.see('Wrong passcode'));ok('a setup code does not show the key',!Buffer.from(text.slice(6),'base64').toString('latin1').includes('test-key'));await ph.shot('j-code');
  await ph.fill('[name=text]',text.slice(0,-30));await ph.click('Connect');ok('notices an incomplete setup code',await ph.see('not complete'));
  await setup(pc,ph);await ph.see('Interviews and offers');ok('one key connects both devices',gh.token==='test-key');await pc.go('today');
  const raw=await stored(ph);ok('the key and jobs are not readable on the device',raw.includes('f-state')&&!raw.includes('test-key')&&!raw.includes('matches')&&!/(^|,)lock[, ]/.test(raw),raw.slice(0,120));
  const S=gh.read('state.json'),yes=(await pc.sign()).split(',').map(Number);ok('new good matches are listed',yes[3]>0&&yes[3]<=Object.values(S.matches).filter(m=>m.verdict==='Yes').length,yes);
  await ph.shot('b-today');await pc.shot('c-today-pc');
  // one device changes, the other sees it
  const first=await ph.js(`document.querySelector('[data-stage=Interested]').dataset.id`);
  await ph.click('[data-stage=Interested]');await ph.see('Marked');ok('saved on GitHub',mine().jobs[first].stage==='Interested');
  await pc.pull();ok('the other device sees it',await until(async()=>(await pc.sign())===[0,0,1,yes[3]-1].join(),'pc counts'),await pc.sign());
  await ph.click('Undo');await until(()=>mine().jobs[first].stage==='','undo');ok('undo works',true);
  await until(async()=>(await ph.sign())===yes.join(),'counts back');
  // a stale answer from GitHub must not bring back the old version
  await ph.click('[data-stage=Interested]');await until(()=>mine().jobs[first].stage==='Interested','saved');gh.stale=gh.before;await ph.pull();ok('ignores an outdated answer',(await ph.sign())===[0,0,1,yes[3]-1].join());
  // both save at the same time
  await pc.pull();const other=await pc.js(`document.querySelector('[data-stage="Not interested"]').dataset.id`);
  gh.beforePut=()=>{const m=mine();m.jobs.x={stage:'Applied',at:'2026-12-01T00:00:00Z',snap:{title:'Old application',company:'Acme',url:'https://example.com/x'}};gh.add('app/mine.json',JSON.stringify(m))};
  await pc.click('[data-stage="Not interested"]');await until(()=>mine().jobs[other]?.stage==='Not interested','clash saved');ok('a clash keeps both changes',mine().jobs.x&&mine().jobs[first].stage==='Interested');
  await pc.go('today');ok('old application asks for follow-up',(await pc.sign()).split(',')[1]==='1',await pc.sign());await pc.see('Old application');
  await pc.go('job/x');ok('a closed posting keeps its record',await pc.see('This posting has closed'));await pc.click('I followed up');await until(()=>mine().jobs.x.log?.length,'chased');await pc.go('today');ok('following up clears it',(await pc.sign()).split(',')[1]==='0');
  // letters, notes, copying
  await ph.go('job/'+encodeURIComponent(first));await ph.see('Cover letter');await ph.shot('d-job');
  ok('letter uses the profile',await ph.js(`/Dear Hiring Team[^]*since December 2022[^]*brackets|own words/.test(document.getElementById('letter').value)`));
  await ph.fill('[data-save=notes]','Spoke to <b>Anna</b> & "Tom"');await until(()=>mine().jobs[first].notes,'notes saved');await ph.go('today');await ph.go('job/'+encodeURIComponent(first));
  ok('notes are kept as plain text',await ph.js(`document.querySelector('[data-save=notes]').value==='Spoke to <b>Anna</b> & "Tom"'`));
  await ph.click('Copy the letter');ok('warns about the part in brackets',await ph.see('Replace the part in [brackets]'));
  await ph.js(`document.querySelector('.lane [data-stage=Applied]').click()`);await until(()=>mine().jobs[first].stage==='Applied','applied');ok('status and notes stay together',mine().jobs[first].notes.includes('Anna'));await ph.see('History');await ph.shot('e-applied');
  await ph.go('details');await ph.fill('[name=notice]','2 months');await ph.click('Save my details');await until(()=>mine().details.notice==='2 months','details');ok('details are saved',true);
  await pc.go('add');await pc.fill('[name=title]','Security <img src=x onerror=alert(1)>');await pc.fill('[name=company]','Found on LinkedIn');await pc.fill('[name=url]','https://example.com/job');await pc.click('Add the job');ok('adds your own job',await pc.see('Security <img src=x'));ok('no injected image',await pc.js(`!document.querySelector('main img')`));
  await pc.go('jobs');await pc.fill('[data-f=region]','Gulf');ok('filters work',await pc.js(`+document.querySelector('#results p').textContent.split(' ')[0]`)>0);await pc.shot('f-jobs-pc');
  await ph.go('more');await ph.click('Search now');await until(()=>gh.files['app/search-now.json'],'search asked');ok('asks GitHub to search',true);
  // trouble
  gh.down=true;await ph.go('today');await ph.pull();ok('works offline for reading',await ph.see('You can still read everything'));const before=gh.puts.length;await ph.click('[data-stage=Interested]');ok('says when a change is not saved',await ph.see('No connection to GitHub')&&gh.puts.length===before);
  await ph.reload();ok('asks for the passcode after a restart',await ph.see('I forgot my passcode')&&await ph.js(`!document.querySelector('.sign')&&document.querySelector('nav').hidden`));await ph.shot('k-locked');
  await ph.fill('[name=code]','not this one');await ph.click('Open');ok('refuses a wrong passcode',await ph.see('Wrong passcode'));
  await ph.fill('[name=code]',CODE);await ph.js(`document.querySelector('[name=stay]').checked=true`);await ph.click('Open');ok('opens offline with the passcode',await ph.see('Interviews and offers'));
  await ph.reload();ok('stays unlocked if you choose that',await ph.see('Interviews and offers'));gh.down=false;
  gh.token='new-key';await ph.pull();ok('explains an expired key',await ph.see('Enter a new key'));await ph.go('connect');await connect(ph,'new-key');ok('a new key repairs it',await ph.see('Interviews and offers'));
  await pc.pull();await setup(ph,pc);ok('its setup code repairs the other device',await until(async()=>await pc.js(`location.hash==='#today'&&!document.querySelector('.note')`),'pc repaired'));
  await ph.go('more');await ph.shot('g-more');await ph.click('Lock now');ok('Lock now works',await ph.see('I forgot my passcode'));await wait(300);await ph.fill('[name=code]',CODE);await ph.click('Open');await ph.see('Search now');
  // a device connected before passcodes existed keeps its key
  const was=await device('older',1200,860,false);await was.see('Connect this device');await was.js(`new Promise(r=>{const q=indexedDB.open('jobs-app');q.onsuccess=()=>{const t=q.result.transaction('kv','readwrite');t.objectStore('kv').put({repo:'me/job-tracker',token:'new-key'},'device');t.oncomplete=()=>{q.result.close();r()}}})`);
  await was.reload();await was.see('Choose a passcode');await was.fill('[name=code]',CODE);await was.fill('[name=again]',CODE);await was.click('Save the passcode');ok('an older connection only needs a passcode',await was.see('Interviews and offers')&&!(await stored(was)).includes('new-key'));
  const keep=gh.files['app/mine.json'];delete gh.files['app/mine.json'];await ph.pull();ok('missing file raises an alarm',await ph.see('Your saved statuses are missing'));gh.files['app/mine.json']=keep;await ph.pull();
  await ph.dark(true);await ph.go('today');await ph.shot('h-dark');
  for(const v of['today','jobs','more','details','add','connect','code','job/'+encodeURIComponent(first)]){await ph.go(v);const w=await ph.wide();if(w>0)ok('fits the phone: '+v,false,w)}
  ok('no page errors',!errors.length,errors.join('\n'));
}catch(e){bad++;console.log('FAIL',e.message)}finally{ws?.close();gh.close();edge.kill();await wait(600);try{fs.rmSync(prof,{recursive:true,force:true})}catch{}}
console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
