{
const $=s=>document.querySelector(s),main=$('#main'),nav=$('#nav');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const LANE=['Interested','Applied','Interview','Offer'],OUT=['Rejected','Not interested'],FOLLOW=10,DAY=864e5;
const safe=u=>/^https:\/\/[^\s"'<>]+$/.test(u||'')?u:'';
const today=()=>new Date().toLocaleDateString('sv');
const ago=t=>{const h=(Date.now()-Date.parse(t))/36e5;return h<1?'less than an hour ago':h<48?Math.round(h)+' hours ago':Math.round(h/24)+' days ago'};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
let jobs=[],byId={},problem=null,dirty=null,shown={},filter={rate:'Worth a look',region:'All',stage:'Open',added:'Any time',q:''},limit=40;

/* ---------- jobs: search results plus your own statuses ---------- */
function build(){
  const s=store.data.state||{},mine=store.data.mine?.jobs||{},labels=s.labels||{},group={};
  const all=new Map;
  for(const[id,m]of Object.entries(s.matches||{}))all.set(id,{...m,id,open:true});
  for(const[id,m]of Object.entries(mine))if(!all.has(id)&&m.snap)all.set(id,{skills:[],reasons:[],verdict:'',score:0,region:'',...m.snap,id,open:id.startsWith('my:')});
  for(const j of all.values()){const m=mine[j.id]||{};const l=labels[j.id]||{};j.stage=m.stage??l.stage??'';j.at=(m.stage!=null?m.at:l.at)||'';j.mine=m;(group[j.fp||j.id]||=[]).push(j)}
  // The same posting under several company names counts once
  jobs=Object.values(group).map(g=>{g.sort((a,b)=>!!b.stage-!!a.stage||b.score-a.score||(a.id<b.id?-1:1));g[0].also=g.slice(1).map(x=>x.company);return g[0]});
  byId=Object.fromEntries(all);jobs.forEach(j=>byId[j.id]=j);
}
const latest=()=>jobs.reduce((d,j)=>j.first>d?j.first:d,'');
const visa=j=>j.region==='Egypt'?'not needed in Egypt':j.visa||'not stated';
const order={Yes:0,Check:1,Maybe:2,'':3},best=(a,b)=>order[a.verdict]-order[b.verdict]||(b.first||'').localeCompare(a.first||'')||(/mentioned|Sponsors/.test(b.visa)-/mentioned|Sponsors/.test(a.visa))||b.score-a.score;
const lists=()=>({
  talk:jobs.filter(j=>j.stage==='Interview'||j.stage==='Offer'),
  chase:jobs.filter(j=>j.stage==='Applied'&&j.at&&Date.now()-Date.parse(j.at)>=FOLLOW*DAY),
  apply:jobs.filter(j=>j.stage==='Interested'),
  look:jobs.filter(j=>!j.stage&&j.open&&j.verdict==='Yes').sort(best)
});

/* ---------- saving ---------- */
const snap=j=>({title:j.title,company:j.company,location:j.location,url:j.url,region:j.region,verdict:j.verdict,score:j.score,skills:j.skills,reasons:j.reasons,visa:j.visa,years:j.years,salary:j.salary});
const edit=(j,what,f)=>store.change('Update a job',d=>{const m=d.jobs[j.id]||={};m.snap=snap(j);const s=f(m);if(what)(m.log||=[]).push({at:new Date().toISOString(),what});return s});
async function stage(j,to){
  const was=j.stage,at=j.at;if(was===to)return;
  await edit(j,to||'Back to new',m=>{m.stage=to;m.at=new Date().toISOString()});
  toast(to?'Marked “'+to+'”':'Status cleared','Undo',()=>edit(j,'Undo: '+(was||'new'),m=>{m.stage=was;m.at=at}));
}
let tt;
function toast(text,label,act){
  clearTimeout(tt);const t=$('#toast');t.textContent='';t.append(text);
  if(label){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{t.hidden=true;run(act)};t.append(b)}
  t.hidden=false;tt=setTimeout(()=>t.hidden=true,label?7000:4000);
}
async function run(f,b){if(b)b.disabled=true;try{await f()}catch(e){toast(e.message||'That did not work. Try again.')}finally{if(b?.isConnected)b.disabled=false}}
const copy=async(t,msg)=>{await navigator.clipboard.writeText(t);toast(msg||'Copied')};

/* ---------- screens ---------- */
const card=(j,quick)=>`<li><a class="t" href="#job/${encodeURIComponent(j.id)}">${esc(j.title)}</a><div>${esc([j.company,j.location].filter(Boolean).join(', '))}</div>
<div class="small soft">${j.verdict?`<span class="v ${esc(j.verdict)}">${esc(j.verdict)} ${+j.score}</span> `:''}${j.stage?'<b>'+esc(j.stage)+'</b> ':''}${j.first&&j.first===latest()?'<b>New</b> ':''}${j.years!=null?'Asks '+plural(+j.years,'year')+'. ':''}Visa: ${esc(visa(j).toLowerCase())}.${j.open?'':' <b>Posting closed.</b>'}</div>
${quick?`<div class="row"><button data-stage="Interested" data-id="${esc(j.id)}">Interested</button><button data-stage="Not interested" data-id="${esc(j.id)}">Not for me</button></div>`:''}</li>`;
const section=(id,title,list,quick,max=5)=>{if(!list.length)return'';const n=shown[id]||max;return`<h2 id="${id}">${title}</h2><ul class="jobs">${list.slice(0,n).map(j=>card(j,quick)).join('')}</ul>${list.length>n?`<button data-more="${id}">Show more (${list.length-n} left)</button>`:''}`};
const searched=()=>{const s=store.data.state,t=s?.at||'';return t?'Jobs searched '+ago(t)+'.':'Newest jobs from '+(latest()||'the first search')+'.'};
function warning(){
  let h='';
  if(problem)h+=`<div class="note">${esc(problem.message)}${problem.code==='offline'?' You can still read everything here.':''}${problem.code==='key'?'<br><button data-go="#connect">Enter a new key</button>':''}</div>`;
  const left=store.info().expires?Math.ceil((Date.parse(store.info().expires)-Date.now())/DAY):99;
  if(left<=14)h+=`<div class="note">Your GitHub key stops working in ${plural(Math.max(left,0),'day')}.<br><button data-go="#connect">Enter a new key</button></div>`;
  const t=store.data.state?.at;if(t&&Date.now()-Date.parse(t)>30*36e5)h+=`<div class="note">The last search was ${ago(t)}.<br><button data-act="search">Search now</button></div>`;
  return h;
}
function todayView(){
  const l=lists(),rows=[['talk','Interviews and offers'],['chase','Follow up'],['apply','Apply'],['look','Look at new jobs']],next=rows.find(([k])=>l[k].length)?.[0];
  return`<section class="sign"><div><h1>Today</h1><p class="small">${esc(searched())}</p>${rows.map(([k,t])=>`<a href="#today" data-to="${k}" class="${l[k].length?k===next?'next':'':'none'}"><span>${t}</span><span>${l[k].length}</span></a>`).join('')}</div></section>${warning()}
${section('talk','Interviews and offers',l.talk)}${section('chase','Follow up',l.chase)}${l.chase.length?'<p class="small soft">These applications have not changed for '+FOLLOW+' days. Open one and tap “I followed up”.</p>':''}${section('apply','Apply',l.apply)}${section('look','Look at new jobs',l.look,true)}
${next?'':'<p class="gap">Nothing is waiting. <a href="#jobs">Browse all jobs</a> for more.</p>'}`;
}
const opts=(list,cur)=>list.map(o=>`<option${o===cur?' selected':''}>${esc(o)}</option>`).join('');
function found(){
  const f=filter,q=f.q.toLowerCase(),l=latest();
  return jobs.filter(j=>(f.rate==='Worth a look'||j.verdict===f.rate)&&(f.region==='All'||j.region===f.region)
    &&(f.stage==='Open'?!OUT.includes(j.stage):f.stage==='No status'?!j.stage:j.stage===f.stage)&&(j.open||j.stage)&&(f.added==='Any time'||j.first===l)
    &&(!q||[j.title,j.company,j.location,...(j.skills||[]),...j.also].join(' ').toLowerCase().includes(q))).sort(best);
}
const results=()=>{const r=found();return`<p class="soft">${plural(r.length,'job')}</p><ul class="jobs">${r.slice(0,limit).map(j=>card(j)).join('')}</ul>${r.length>limit?`<button data-act="longer">Show more (${r.length-limit} left)</button>`:''}`};
const jobsView=()=>`<h1>Jobs</h1><div class="filters"><input id="q" type="search" placeholder="Germany, Bosch, QNX" aria-label="Search the jobs" value="${esc(filter.q)}">
<select data-f="rate" aria-label="Rating">${opts(['Worth a look','Yes','Maybe','Check'],filter.rate)}</select><select data-f="region" aria-label="Region">${opts(['All','Europe','Gulf','Egypt','Unclear'],filter.region)}</select>
<select data-f="stage" aria-label="Status">${opts(['Open','No status',...LANE,...OUT],filter.stage)}</select><select data-f="added" aria-label="Added">${opts(['Any time','Newest search'],filter.added)}</select></div><div id="results">${results()}</div><p class="gap"><a class="btn" href="#add">Add a job you found yourself</a></p>`;
function letter(j){
  const p=store.data.profile||{},d=store.data.mine?.details||{},start=p.career_start?new Date(p.career_start+(p.career_start.length===7?'-01':'')):null;
  const did=(p.skills||[]).filter(s=>s.confirmed&&s.sentence&&(j.skills||[]).includes(s.name)).slice(0,4).map(s=>'- '+s.sentence[0].toUpperCase()+s.sentence.slice(1)+'.').join('\n')||'- [Add your most relevant experience here]';
  const role=p.current_title?`I have been an ${p.current_title} at ${p.current_employer||'my company'}${start&&!isNaN(start)?' since '+start.toLocaleDateString('en-GB',{month:'long',year:'numeric'}):''}.`:'';
  return`Dear Hiring Team,\n\nI am applying for the ${j.title} position at ${(j.company||'your company').replace(/\.$/,'')}. ${role}\n\nThe parts of my work closest to this role:\n${did}\n\n[One or two sentences in your own words: why this company and this role.]\n\nI would be glad to talk through any of this in more detail.\n\nKind regards,\n${[p.name,d.phone,d.email,p.linkedin].filter(Boolean).join('\n')}`;
}
const FIELDS=[['email','Email','email'],['phone','Phone','tel'],['notice','Notice period','text'],['salary','Salary expectation','text'],['german','German level','text'],['french','French level','text']];
function answers(){
  const p=store.data.profile||{},d=store.data.mine?.details||{};
  return[['Name',p.name],['Email',d.email],['Phone',d.phone],['LinkedIn',p.linkedin],['Where I live',p.location],['Education',p.education],['Notice period',d.notice],['Salary expectation',d.salary],['German',d.german],['French',d.french],['Needs visa sponsorship',p.needs_visa_sponsorship===true?'Yes (not for Egypt)':p.needs_visa_sponsorship===false?'No':'']];
}
function jobView(id){
  const j=byId[id];if(!j)return`<h1>Job not found</h1><p>It may have been removed. <a href="#jobs">See all jobs</a></p>`;
  const at=LANE.indexOf(j.stage),url=safe(j.url),m=j.mine;
  return`<p><a href="#jobs" data-act="back">Back</a></p><h1>${esc(j.title)}</h1><p>${esc([j.company,j.location].filter(Boolean).join(', '))}</p>${warning()}${j.open?'':'<div class="note">This posting has closed. Your notes are kept.</div>'}
<div class="lane" role="group" aria-label="Status">${LANE.map((s,i)=>`<button data-stage="${s}" data-id="${esc(id)}" aria-pressed="${i===at}" class="${i<=at?'done':''}"><i></i>${s}</button>`).join('')}</div>
<div class="row">${OUT.map(s=>`<button data-stage="${s}" data-id="${esc(id)}" aria-pressed="${s===j.stage}"${s===j.stage?' class="go"':''}>${s==='Not interested'?'Not for me':s}</button>`).join('')}${j.stage?`<button data-stage="" data-id="${esc(id)}">Clear status</button>`:''}${j.stage==='Applied'?`<button data-act="chased" data-id="${esc(id)}">I followed up</button>`:''}</div>
<dl class="gap">${[['Rating',j.verdict?`<span class="v ${esc(j.verdict)}">${esc(j.verdict)} ${+j.score}</span>`:'added by you'],['Years asked',esc(j.years??'not stated')],['Salary',esc(j.salary||'not stated')],['Visa',esc(visa(j))],['Languages',esc(j.languages||'')],['Your skills',esc((j.skills||[]).join(', '))],['Notes on fit',esc((j.reasons||[]).join('; '))],['Posted',esc(j.posted)],['Also listed by',esc((j.also||[]).join(', '))]].filter(x=>x[1]).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
<div class="row">${url?`<a class="btn go" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open the posting to apply</a>`:''}<button data-act="cv">Get my CV</button>${visa(j)==='not stated'?'<button data-act="askvisa">Copy the visa question</button>':''}</div>
<h2>Cover letter</h2><textarea id="letter" data-save="letter" data-id="${esc(id)}" rows="15" aria-label="Cover letter">${esc(m?.letter||letter(j))}</textarea><div class="row"><button data-act="letter">Copy the letter</button><span class="small soft">Your changes save by themselves.</span></div>
<h2>Notes</h2><textarea data-save="notes" data-id="${esc(id)}" rows="4" aria-label="Notes" placeholder="Contact name, dates, salary talks">${esc(m?.notes||'')}</textarea>
<h2>Answers for the form</h2>${answers().map(([k,v])=>`<div class="copy"><span><span class="soft small">${k}</span><br>${v?esc(v):'<a href="#details">Add it</a>'}</span>${v?`<button data-copy="${esc(v)}" aria-label="Copy ${k}">Copy</button>`:''}</div>`).join('')}
${m?.log?.length?`<h2>History</h2><ul class="jobs">${m.log.slice().reverse().map(x=>`<li>${esc(x.what)} <span class="soft small">${esc(new Date(x.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}))}</span></li>`).join('')}</ul>`:''}`;
}
const addView=()=>`<h1>Add a job</h1><p>For jobs you found on LinkedIn or anywhere else.</p><form id="add"><label>Job title<input name="title" required></label><label>Company<input name="company" required></label><label>Location<input name="location"></label><label>Link<input name="url" type="url" placeholder="https://"></label><button class="go">Add the job</button></form>`;
const detailsView=()=>{const d=store.data.mine?.details||{};return`<h1>My details</h1><p>Shown next to each job, ready to copy into application forms. They are saved in your private repository.</p><form id="details">${FIELDS.map(([k,l,t])=>`<label>${l}<input name="${k}" type="${t}" value="${esc(d[k])}"></label>`).join('')}<button class="go">Save my details</button></form>`};
function moreView(){
  const s=store.data.state||{},i=store.info();
  return`<h1>More</h1>${warning()}<h2>Search</h2><p>${esc(searched())} It runs by itself every morning.</p><button data-act="search">Search now</button>${s.problems?.length?`<p class="small soft">Not fully searched last time: ${esc(s.problems.join(', '))}. The next search tries them again.</p>`:''}
<h2>My details</h2><p>Email, phone, notice period, salary and languages.</p><a class="btn" href="#details">Edit my details</a>
<h2>How to use it</h2><ol><li><b>Morning:</b> open Today. For each new job, tap Interested or Not for me.</li><li><b>Evening:</b> open a job under Apply, tap “Open the posting to apply” and send your application.</li><li>Then tap <b>Applied</b> on the job. After ${FOLLOW} days without a change it appears under Follow up.</li></ol>
<p><b>Yes</b> is a good match. <b>Maybe</b> is a partial match. <b>Check</b> means a possible blocker, such as visa or clearance.</p>
<h2>This device</h2><p>Connected to ${esc(i.repo)}.${i.expires?' The key works until '+esc(i.expires)+'.':''}</p><div class="row"><button data-act="setup">Copy setup code</button><button data-act="lock">Lock now</button><button data-go="#connect">Enter a new key</button><button data-act="forget">Disconnect this device</button></div>
<p class="small soft">To add your iPhone or another PC, copy the setup code, send it to yourself and paste it in the app there. It opens only with your passcode.</p>`;
}
const STAY='<label class="tick"><input name="stay" type="checkbox"> Keep this device unlocked</label>',ERR='<p id="err" class="note" role="alert" hidden></p>';
const pass=(name,label,auto)=>`<label>${label}<input name="${name}" type="password" autocomplete="${auto}" required></label>`;
const choose=()=>`<p>Use at least 8 characters; a few words are best. Use the same passcode on all your devices.</p>${pass('code','Passcode','new-password')}${pass('again','Passcode again','new-password')}${STAY}`;
const homeFirst=()=>/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone?'<div class="note"><b>First add the app to your Home Screen.</b> Tap Share, then Add to Home Screen. Open it from there and connect inside it.</div>':'';
function connectView(){
  const m=/^([\w-]+)\.github\.io$/.exec(location.hostname),repo=store.info().repo||(m?m[1]+'/job-tracker':''),owner=repo.split('/')[0];
  const link='https://github.com/settings/personal-access-tokens/new?'+new URLSearchParams({name:'Jobs app',description:'Lets the Jobs app read and save in job-tracker',expires_in:'366',contents:'write',...(owner?{target_name:owner}:{})});
  return`<h1>${ready?'Enter a new key':'Connect this device'}</h1>${homeFirst()}
<p>Does the app already work on your other device? You do not need another key.</p><a class="btn${ready?'':' go'}" href="#code">I have a setup code</a>
<h2>${ready?'Or create a new key':'First device: create a key'}</h2><ol><li><a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open the key page on GitHub</a>. Sign in if it asks. Most of the page is filled in for you.</li><li>Under <b>Repository access</b>, choose <b>Only select repositories</b>, then pick <b>job-tracker</b>.</li><li>Under <b>Permissions</b>, check that <b>Contents</b> says <b>Read and write</b>.</li><li>Tap <b>Generate token</b> and copy the key.</li><li>Paste it here${ready?'':' and choose a passcode'}.</li></ol>
<form id="connect"><label>Repository<input name="repo" value="${esc(repo)}" placeholder="name/job-tracker" autocapitalize="off" autocorrect="off" spellcheck="false" required></label><label>Key<input name="key" type="password" autocomplete="off" placeholder="github_pat_…" required></label>${ready?'':choose()}${ERR}<button class="go">Connect</button></form><p class="small soft">The key opens only job-tracker, and you can cancel it on GitHub at any time.${ready?' Your passcode stays the same.':''}</p>`;
}
const codeView=()=>`<h1>Use a setup code</h1>${homeFirst()}<p>On the device that already works, open <b>More</b> and tap <b>Copy setup code</b>. Send it to yourself, then paste it here.</p>
<form id="code"><label>Setup code<input name="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="JOBS1.…" required></label>${pass('code','Passcode from the other device','current-password')}${STAY}${ERR}<div class="row"><button class="go">Connect</button><a class="btn" href="#connect">Back</a></div></form>`;
const lockedView=()=>`<h1>Jobs</h1><form id="unlock">${pass('code','Passcode','current-password')}${STAY}${ERR}<div class="row"><button class="go">Open</button><button type="button" data-act="forget">I forgot my passcode</button></div></form>`;
const upgradeView=()=>`<h1>Choose a passcode</h1><p>This device is already connected. The app now locks your key and jobs with a passcode.</p><form id="upgrade">${choose()}${ERR}<div class="row"><button class="go">Save the passcode</button><button type="button" data-act="forget">Disconnect this device</button></div></form>`;
let ready=false,where='',gate='new';
function draw(keep){
  const h=location.hash.slice(1)||'today',[v,arg]=[h.split('/')[0],h.slice(h.indexOf('/')+1)];
  nav.hidden=!ready;
  if(!ready||v==='connect'||v==='code'){main.innerHTML=!ready&&gate==='locked'?lockedView():!ready&&gate==='old'?upgradeView():v==='code'?codeView():connectView();scrollTo(0,0);where='connect';return}
  build();const y=scrollY;
  let id=arg;try{id=decodeURIComponent(arg)}catch{}
  main.innerHTML=v==='jobs'?jobsView():v==='job'?jobView(id):v==='more'?moreView():v==='details'?detailsView():v==='add'?addView():todayView();
  nav.querySelectorAll('a').forEach(a=>a.hash==='#'+({job:'jobs',add:'jobs',details:'more'}[v]||(['jobs','more'].includes(v)?v:'today'))?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  scrollTo(0,keep&&where===h?y:0);where=h;
}
// Do not redraw under someone's fingers
const typing=()=>dirty||['connect','details','add'].includes(where)||main.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);

/* ---------- actions ---------- */
let cvFile=null;
const acts={
  search:async()=>{await store.searchNow();toast('Search started. New jobs appear here in about 5 to 15 minutes.')},
  longer:()=>{limit+=60;$('#results').innerHTML=results()},
  back:null,
  askvisa:()=>{const l=store.data.profile?.location;return copy('Hello, I am interested in this role.'+(l?' I live in '+l+' and':' I')+' would need visa sponsorship. Is that possible for this position?','Visa question copied')},
  letter:()=>{const t=$('#letter').value;return copy(t,/\[[^\]]+\]/.test(t)?'Copied. Replace the part in [brackets] before you send it.':'Letter copied')},
  async cv(b){
    cvFile||=await store.cvFile();
    if(/iPhone|iPad/.test(navigator.userAgent)&&navigator.canShare?.({files:[cvFile]})){try{await navigator.share({files:[cvFile]})}catch(e){if(e.name==='NotAllowedError')toast('Your CV is ready. Tap “Get my CV” again.')}return}
    const a=document.createElement('a');a.href=URL.createObjectURL(cvFile);a.download=cvFile.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast('CV downloaded');
  },
  chased:async b=>{const j=byId[b.dataset.id];await edit(j,'Followed up',m=>{m.stage='Applied';m.at=new Date().toISOString()});toast('Saved. It comes back in '+FOLLOW+' days.')},
  setup:()=>copy(store.code(),'Setup code copied. Send it to yourself, then paste it in the app on the other device.'),
  lock:async()=>{await flush();await store.lock()},
  forget:async()=>{if(confirm(gate==='locked'&&!ready?'Nobody can reset the passcode, but your jobs are safe on GitHub. Disconnect this device, then connect it again with a setup code or a new key?':'Disconnect this device? Your jobs stay safe on GitHub.'))await store.forget()}
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button,a');if(!b)return;const d=b.dataset;
  if(d.to){e.preventDefault();document.getElementById(d.to)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
  else if(d.go)location.hash=d.go;
  else if(d.more){shown[d.more]=(shown[d.more]||5)+15;draw(true)}
  else if('copy' in d)run(()=>copy(d.copy));
  else if('stage' in d)run(async()=>{await flush();await stage(byId[d.id],d.stage)},b);
  else if(d.act==='back'){if(history.length>1){e.preventDefault();history.back()}}
  else if(d.act)run(()=>acts[d.act](b),b.tagName==='BUTTON'?b:null);
});
// Letters and notes save when you pause or leave the box
let wait;
async function flush(){
  clearTimeout(wait);if(!dirty)return;const x=dirty;
  await edit(byId[x.id],'',m=>{m[x.field]=x.value});if(dirty===x)dirty=null;
}
document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset;
  if(d.save){if(dirty&&(dirty.id!==d.id||dirty.field!==d.save))run(flush);dirty={id:d.id,field:d.save,value:t.value};clearTimeout(wait);wait=setTimeout(()=>run(flush),2500)}
  if(t.id==='q'){filter.q=t.value;limit=40;$('#results').innerHTML=results()}
});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.f){filter[t.dataset.f]=t.value;limit=40;$('#results').innerHTML=results()}else if(t.dataset.save)run(flush)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)run(flush)});
addEventListener('beforeunload',e=>{if(dirty)e.preventDefault()});
document.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target,b=f.querySelector('button'),v=Object.fromEntries([...new FormData(f)].map(([k,x])=>[k,x.trim()]));
  run(async()=>{
    if(['connect','code','unlock','upgrade'].includes(f.id)){
      const err=$('#err'),name=b.textContent,stay=!!v.stay,raw=n=>f.elements[n]?.value||'';err.hidden=true;b.textContent='One moment…';
      try{
        if(f.elements.again&&raw('code')!==raw('again'))throw Error('The two passcodes are not the same.');
        if(f.id==='connect')await store.connect(v.repo,v.key,raw('code'),stay);
        else if(f.id==='code')await store.useCode(v.text,raw('code'),stay);
        else await store[f.id](raw('code'),stay);
      }catch(x){err.textContent=x.message;err.hidden=false;return}finally{b.textContent=name}
      const at=f.id==='unlock'&&!/^#(connect|code)?$/.test(location.hash)?location.hash:'#today';
      ready=true;problem=null;cvFile=null;where='';if(location.hash&&location.hash!==at)location.hash=at;else draw();
      if(f.id==='unlock')store.pull().catch(()=>{});else toast('Connected');
    }else if(f.id==='details'){await store.change('Update my details',d=>{d.details={...d.details,...v}});where='';location.hash='#more';toast('Details saved')}
    else if(f.id==='add'){
      if(v.url&&!safe(v.url)){toast('The link must start with https://');return}
      const id='my:'+crypto.randomUUID(),j={id,...v,region:'',verdict:'',score:0,skills:[],reasons:[]};
      await edit(j,'Added by you',m=>{m.stage='Interested';m.at=new Date().toISOString()});where='';location.hash='#job/'+encodeURIComponent(id);
    }
  },b);
});
addEventListener('hashchange',()=>{run(flush);draw()});
store.on(({error})=>{problem=error||null;if(error?.code!=='offline'&&error)console.warn(error.message);if(ready&&!typing())draw(true)});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
run(async()=>{gate=await store.status();ready=gate==='open';draw();if(ready)store.pull().catch(()=>{})});
}
