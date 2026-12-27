// Reads the search results from a private GitHub repository and saves your own changes there.
// The key stays on this device and is sent only to api.github.com.
{
const API='https://api.github.com',MINE='app/mine.json',ASK='app/search-now.json';
const te=new TextEncoder(),td=new TextDecoder(),fail=(code,msg)=>Object.assign(Error(msg),{code});
const files={state:'state.json',profile:'profile.json',mine:MINE},data={state:null,profile:null,mine:null},sha={},old={state:new Set,profile:new Set,mine:new Set};
let repo='',token='',branch='',cv=null,expires=null,fresh=false,chain=Promise.resolve(),subs=[];

const idb=new Promise((ok,no)=>{const r=indexedDB.open('jobs-app',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const kv=async(mode,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('kv',mode),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)})};
const mem={get:k=>kv('readonly',s=>s.get(k)),set:(k,v)=>kv('readwrite',s=>s.put(v,k)),clear:()=>kv('readwrite',s=>s.clear())};
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0));

async function gh(method,path,body){
  let r;
  try{r=await fetch(API+'/repos/'+repo+path,{method,cache:'no-store',signal:AbortSignal.timeout(20000),headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'},body:body&&JSON.stringify(body)})}
  catch{throw fail('offline','No connection to GitHub. Check the internet, then try again.')}
  const ex=/^(\d{4}-\d\d-\d\d)/.exec(r.headers.get('github-authentication-token-expiration')||'');if(ex)expires=ex[1];
  if(r.ok)return r.json();
  if(r.status===401)throw fail('key','GitHub did not accept the key. It may have expired, or part of it is missing.');
  if(r.status===404)throw fail('missing','GitHub cannot find that repository with this key. Check that you chose job-tracker under “Only select repositories”.');
  if(r.status===409||r.status===422)throw fail('conflict','Another device saved at the same moment. Try again.');
  if(r.status===403||r.status===429)throw fail('denied',r.headers.get('x-ratelimit-remaining')==='0'?'GitHub asks for a pause. Try again in a few minutes.':'This key cannot save. It needs “Contents: Read and write”.');
  throw fail('server','GitHub had a problem ('+r.status+'). Try again.');
}
const blob=async s=>unb64((await gh('GET','/git/blobs/'+s)).content);
const put=(path,obj,s,message)=>gh('PUT','/contents/'+path,{message,branch,content:b64(te.encode(JSON.stringify(obj,null,1))),...(s?{sha:s}:{})});
async function check(){
  const r=await gh('GET','');
  if(r.private!==true)throw fail('public','That repository is public. Make it private first: it holds your CV and applications.');
  if(r.permissions&&!r.permissions.push)throw fail('denied','This key cannot save. It needs “Contents: Read and write”.');
  branch=r.default_branch;
}
const tell=error=>subs.forEach(f=>f({error,expires}));
async function pullNow(){
  if(!branch)await check();
  const tree=(await gh('GET','/git/trees/'+encodeURIComponent(branch)+'?recursive=1')).tree,at=p=>tree.find(f=>f.path===p&&f.type==='blob')?.sha;
  if(!at(files.state))throw fail('empty','This repository has no search results in it. Check the repository name.');
  // Your own file never disappears in normal use, so a missing one is an alarm and not an empty list.
  if(sha.mine&&!at(MINE)&&!fresh)throw fail('lost','Your saved statuses are missing on GitHub. Nothing on this device was changed. Restore “app/mine.json” from the repository history.');
  const pdf=tree.find(f=>/^[^/]+\.pdf$/i.test(f.path));cv=pdf?{name:pdf.path,sha:pdf.sha}:null;
  await Promise.all(Object.entries(files).map(async([k,p])=>{
    const s=at(p);if(!s)return;
    if(k==='mine')fresh=false;
    if(s===sha[k]||old[k].has(s))return; // GitHub can briefly answer with the version before our own save
    let j;try{j=JSON.parse(td.decode(await blob(s)))}catch(e){if(e.code)throw e;throw fail('damaged','“'+p+'” cannot be read. Restore an earlier version on GitHub.')}
    if(sha[k])old[k].add(sha[k]);data[k]=j;sha[k]=s;mem.set('f-'+k,{sha:s,j}).catch(()=>{});
  }));
  tell();
}
const queue=f=>{const p=chain.then(f);chain=p.catch(()=>{});return p};
const pull=()=>queue(pullNow).catch(e=>{tell(e);throw e});
const empty=()=>({v:1,jobs:{},details:{}});
// Applies `change` to the newest copy. If another device was faster, it starts again from that version.
const change=(message,f)=>queue(async()=>{
  for(let n=0;;n++){
    const next=structuredClone(data.mine||empty());f(next);
    try{
      const r=await put(MINE,next,sha.mine,message);
      if(sha.mine)old.mine.add(sha.mine);else fresh=true;
      data.mine=next;sha.mine=r.content.sha;mem.set('f-mine',{sha:sha.mine,j:next}).catch(()=>{});tell();return;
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
  async open(){
    const d=await mem.get('device');if(!d)return false;repo=d.repo;token=d.token;
    for(const k in files){const f=await mem.get('f-'+k);if(f){data[k]=f.j;sha[k]=f.sha}}
    begin();return true;
  },
  async connect(r,t){
    const m=/^(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(r.trim());if(!m)throw fail('repo','Write the repository as name/job-tracker.');
    const was=[repo,token,branch];
    [repo,token,branch]=[m[1]+'/'+m[2],t.trim(),''];
    try{if(!token)throw fail('key','Paste your GitHub key.');await queue(pullNow)}catch(e){[repo,token,branch]=was;throw e}
    await mem.set('device',{repo,token});navigator.storage?.persist?.();begin();
  },
  async cvFile(){if(!cv)throw fail('missing','There is no CV in the repository.');return new File([await blob(cv.sha)],cv.name,{type:'application/pdf'})},
  // Saving this file starts the search workflow on GitHub.
  searchNow:()=>queue(async()=>{await pullNow();const t=(await gh('GET','/git/trees/'+encodeURIComponent(branch)+'?recursive=1')).tree.find(f=>f.path===ASK);await put(ASK,{at:new Date().toISOString()},t?.sha,'Search for jobs now')}),
  async forget(){await mem.clear();location.hash='';location.reload()}
};
}
