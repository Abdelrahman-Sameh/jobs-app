// Reads the search results from a private GitHub repository and saves your own changes there.
// The GitHub key is kept locked with your passcode and is sent only to api.github.com.
{
const API='https://api.github.com',MINE='app/mine.json',ASK='app/search-now.json';
const te=new TextEncoder(),td=new TextDecoder(),fail=(code,msg)=>Object.assign(Error(msg),{code});
const files={state:'state.json',profile:'profile.json',mine:MINE,ask:ASK},data={state:null,profile:null,mine:null,ask:null},sha={};
// GitHub can briefly answer with the version before our own save, so a version that was replaced is ignored for a minute.
// Not for longer: a file can really go back to an earlier version, for example when you restore it on GitHub.
const replaced={},outdated=s=>Date.now()-(replaced[s]||0)<60000,replace=k=>{if(sha[k])replaced[sha[k]]=Date.now()};
let device=null,lock=null,repo='',token='',branch='',cv=null,expires=null,fresh=false,chain=Promise.resolve(),subs=[];

const idb=new Promise((ok,no)=>{const r=indexedDB.open('jobs-app',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const kv=async(mode,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('kv',mode),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const mem={get:k=>kv('readonly',s=>s.get(k)),set:(k,v)=>kv('readwrite',s=>s.put(v,k)),del:k=>kv('readwrite',s=>s.delete(k)),clear:()=>kv('readwrite',s=>s.clear())};
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0));

/* ---------- the passcode: locks the GitHub key and the copies kept on this device ---------- */
const ROUNDS=600000;
async function lockFrom(code,salt,iter){
  if(!(iter>=100000&&iter<=5000000))throw fail('code','That setup code is not complete. Copy it again.');
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},await crypto.subtle.importKey('raw',te.encode(code.normalize('NFC')),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(k,text,label){
  const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode('jobs1/'+label)},k,te.encode(text)));
  const out=new Uint8Array(12+c.length);out.set(iv);out.set(c,12);return out;
}
const unseal=async(k,b,label)=>td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:te.encode('jobs1/'+label)},k,b.subarray(12)));
const cache=async k=>{if(lock&&data[k])try{await mem.set('f-'+k,{sha:sha[k],b:await seal(lock,JSON.stringify(data[k]),k)})}catch{}};
const good=c=>{if(c.length<8)throw fail('short','Use at least 8 characters for the passcode.')};
// Replaces everything stored on this device. `stay` keeps it unlocked after the app is closed.
async function keep(k,salt,iter,stay){
  const d={v:2,repo,salt,iter,token:await seal(k,token,'key')};
  await mem.clear();await mem.set('device',d);if(stay)await mem.set('lock',k);
  device=d;lock=k;for(const n in files)await cache(n);
}
async function protect(code,stay){const salt=crypto.getRandomValues(new Uint8Array(16));await keep(await lockFrom(code,salt,ROUNDS),salt,ROUNDS,stay)}
async function openWith(k){
  token=await unseal(k,device.token,'key');lock=k;repo=device.repo;
  for(const n in files){const f=await mem.get('f-'+n);if(f)try{data[n]=JSON.parse(await unseal(k,f.b,n));sha[n]=f.sha}catch{}}
  begin();
}

async function gh(method,path,body,raw){
  let r;
  try{r=await fetch(API+'/repos/'+repo+path,{method,cache:'no-store',signal:AbortSignal.timeout(20000),headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'},body:body&&JSON.stringify(body)})}
  catch{throw fail('offline','No connection to GitHub. Check the internet, then try again.')}
  const ex=/^(\d{4}-\d\d-\d\d)/.exec(r.headers.get('github-authentication-token-expiration')||'');if(ex)expires=ex[1];
  if(r.ok)return raw?new Uint8Array(await r.arrayBuffer()):r.json();
  if(r.status===401)throw fail('key','GitHub did not accept the key. It may have expired, or part of it is missing.');
  if(r.status===404)throw fail('missing','GitHub cannot find that repository with this key. Check that you chose job-tracker under “Only select repositories”.');
  if(r.status===409||r.status===422)throw fail('conflict','Another device saved at the same moment. Try again.');
  if(r.status===403||r.status===429)throw fail('denied',r.headers.get('x-ratelimit-remaining')==='0'?'GitHub asks for a pause. Try again in a few minutes.':'This key cannot save. It needs “Contents: Read and write”.');
  throw fail('server','GitHub had a problem ('+r.status+'). Try again.');
}
const blob=s=>gh('GET','/git/blobs/'+s,undefined,true); // the plain file: compressed on the way, a tenth of the size
const put=(path,obj,s,message)=>gh('PUT','/contents/'+path,{message,branch,content:b64(te.encode(JSON.stringify(obj,null,1))),...(s?{sha:s}:{})});
async function check(){
  const r=await gh('GET','');
  if(r.private!==true)throw fail('public','That repository is public. Make it private first: it holds your CV and applications.');
  if(r.permissions&&!r.permissions.push)throw fail('denied','This key cannot save. It needs “Contents: Read and write”.');
  branch=r.default_branch;
}
const tell=(error,changed)=>subs.forEach(f=>f({error,changed}));
async function pullNow(){
  if(!branch)await check();
  const tree=(await gh('GET','/git/trees/'+encodeURIComponent(branch)+'?recursive=1')).tree,at=p=>tree.find(f=>f.path===p&&f.type==='blob')?.sha;
  if(!at(files.state))throw fail('empty','This repository has no search results in it. Check the repository name.');
  // Your own file never disappears in normal use, so a missing one is an alarm and not an empty list.
  if(sha.mine&&!at(MINE)&&!fresh)throw fail('lost','Your saved statuses are missing on GitHub. Nothing on this device was changed. Restore “app/mine.json” from the repository history.');
  const pdf=tree.find(f=>/^[^/]+\.pdf$/i.test(f.path));cv=pdf?{name:pdf.path,sha:pdf.sha}:null;
  let changed=false;
  await Promise.all(Object.entries(files).map(async([k,p])=>{
    const s=at(p);if(!s){if(k==='ask'){delete sha.ask;data.ask=null}return}
    if(k==='mine')fresh=false;
    if(s===sha[k]||outdated(s))return;
    let j;try{j=JSON.parse(td.decode(await blob(s)))}catch(e){if(e.code)throw e;throw fail('damaged','“'+p+'” cannot be read. Restore an earlier version on GitHub.')}
    replace(k);data[k]=j;sha[k]=s;changed=true;await cache(k);
  }));
  tell(null,changed);
}
const queue=f=>{const p=chain.then(f);chain=p.catch(()=>{});return p};
const pull=()=>queue(pullNow).catch(e=>{tell(e);throw e});
const empty=()=>({v:1,jobs:{},details:{}});
// Applies `change` to the newest copy. If another device was faster, it starts again from that version.
const change=(message,f)=>queue(async()=>{
  for(let n=0;;n++){
    const next=structuredClone(data.mine||empty());f(next);
    next.saved=new Date().toISOString(); // makes every save a new version, also when a change is undone
    try{
      const r=await put(MINE,next,sha.mine,message);
      if(sha.mine)replace('mine');else fresh=true;
      data.mine=next;sha.mine=r.content.sha;await cache('mine');tell(null,true);return;
    }catch(e){
      if(e.code!=='conflict'||n>5){tell(e);throw e}
      await new Promise(r=>setTimeout(r,250*2**n));await pullNow();
    }
  }
});
let timer;
function begin(){
  if(timer)return;const again=()=>{if(!document.hidden)pull().catch(()=>{})};
  timer=setInterval(again,60000);document.addEventListener('visibilitychange',again);addEventListener('online',again);
}
window.store={
  data,pull,change,on:f=>subs.push(f),info:()=>({repo,expires,cv}),
  // 'open', 'locked' (needs the passcode), 'old' (connected before passcodes existed) or 'new'
  async status(){
    const d=await mem.get('device');if(!d)return'new';
    repo=d.repo;if(d.v!==2){token=d.token;return'old'}
    device=d;const k=await mem.get('lock');if(!k)return'locked';
    try{await openWith(k);return'open'}catch{return'locked'}
  },
  async unlock(code,stay){
    const k=await lockFrom(code,device.salt,device.iter);
    try{await openWith(k)}catch{throw fail('passcode','Wrong passcode.')}
    if(stay)await mem.set('lock',k);
  },
  // Adds a passcode to a device that was connected before passcodes existed.
  async upgrade(code,stay){good(code);await queue(pullNow);await protect(code,stay);begin()},
  // On a device that is already open, this only replaces the key and keeps the passcode.
  async connect(r,t,code,stay){
    const m=/^(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(r.trim());if(!m)throw fail('repo','Write the repository as name/job-tracker.');
    if(!lock)good(code);
    const was=[repo,token,branch];
    [repo,token,branch]=[m[1]+'/'+m[2],t.trim(),''];
    try{if(!token)throw fail('key','Paste your GitHub key.');await queue(pullNow)}catch(e){[repo,token,branch]=was;throw e}
    if(lock)await keep(lock,device.salt,device.iter,!!(await mem.get('lock')));else await protect(code,stay);
    navigator.storage?.persist?.();begin();
  },
  // The key, still locked with the passcode, for connecting another device
  code:()=>'JOBS1.'+b64(te.encode(JSON.stringify({r:device.repo,s:b64(device.salt),i:device.iter,t:b64(device.token)}))),
  async useCode(text,code,stay){
    let j,salt,sealed;try{j=JSON.parse(td.decode(unb64(/^JOBS1\.([\w+/=\s]+)$/.exec(text.trim())[1])));salt=unb64(j.s);sealed=unb64(j.t)}catch{throw fail('code','That setup code is not complete. Copy it again.')}
    const k=await lockFrom(code,salt,j.i);let t;try{t=await unseal(k,sealed,'key')}catch{throw fail('passcode','Wrong passcode. Use the one you chose on the other device.')}
    const was=[repo,token,branch];
    [repo,token,branch]=[j.r,t,''];
    try{await queue(pullNow)}catch(e){[repo,token,branch]=was;throw e}
    await keep(k,salt,j.i,stay);navigator.storage?.persist?.();begin();
  },
  // What you typed and could not save yet, locked like everything else on this device
  async draft(list){if(!lock)return[];if(list)return list.length?mem.set('draft',await seal(lock,JSON.stringify(list),'draft')):mem.del('draft');const b=await mem.get('draft');try{return b?JSON.parse(await unseal(lock,b,'draft')):[]}catch{return[]}},
  async lock(){await mem.del('lock');location.reload()},
  async cvFile(){if(!cv)throw fail('missing','There is no CV in the repository.');return new File([await blob(cv.sha)],cv.name,{type:'application/pdf'})},
  // Saving this file starts the search workflow on GitHub. `still` is asked again after looking for changes, because another device may have been faster.
  searchNow:still=>queue(async()=>{
    await pullNow();if(still&&!still())return false;const next={at:new Date().toISOString()},r=await put(ASK,next,sha.ask,'Search for jobs now');
    replace('ask');data.ask=next;sha.ask=r.content.sha;await cache('ask');tell(null,true);return true;
  }),
  async forget(){await mem.clear();location.hash='';location.reload()}
};
}
