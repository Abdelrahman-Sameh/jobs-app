// The screens and buttons. data.js works things out, texts.js holds the words, store.js reads and saves.
import*as D from'./data.js';import*as T from'./texts.js';
const $=s=>document.querySelector(s),main=$('#main'),nav=$('#nav'),dialog=$('#sheet');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const{DAY,LANE,OUT,plural,days,daysSince,country}=D,safe=u=>/^https:\/\/[^\s"'<>]+$/.test(u||'')?u:'',icon=id=>`<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const ago=t=>{const m=(Date.now()-Date.parse(t))/6e4;return m<2?'just now':m<60?Math.round(m)+' minutes ago':m<48*60?plural(Math.round(m/60),'hour')+' ago':Math.round(m/1440)+' days ago'};
const opts=(list,cur)=>list.map(o=>{const[v,t]=Array.isArray(o)?o:[o,o];return`<option value="${esc(v)}"${String(v)===String(cur)?' selected':''}>${esc(t)}</option>`}).join('');
const own=()=>store.data.mine||{},state=()=>store.data.state||{},profile=()=>store.data.profile||{},details=()=>own().details||{};
const settings=()=>({...D.DEFAULTS,maxAge:state().limits?.age||D.DEFAULTS.maxAge,least:state().limits?.least||D.DEFAULTS.least,...own().settings});
const phone=()=>/iPhone|iPad/.test(navigator.userAgent),named=s=>({'Not interested':'Not for me',Interested:'To apply'})[s]||s;
// How this device likes to look at the list. Not private, so it is kept outside the locked storage.
const view={f:{...D.NOFILTER},sort:'chance',site:{title:'embedded security engineer',cc:'de'}};
try{const v=JSON.parse(localStorage.getItem('jobs-app.view')||'{}');Object.assign(view.f,v.f,{q:''});if(D.SORTS[v.sort])view.sort=v.sort;Object.assign(view.site,v.site)}catch{}
const remember=()=>{try{localStorage.setItem('jobs-app.view',JSON.stringify({...view,f:{...view.f,q:''}}))}catch{}};
let jobs=[],byId={},problem=null,limit=30,cvFile=null,lane='';

/* ---------- saving ---------- */
const KEEP=['title','company','location','url','region','verdict','score','skills','reasons','visa','years','salary','posted','cc','kind','parts','gaps','v','flags','unmet','written','mode','contract','site'];
const snap=j=>({...j.mine.snap,...Object.fromEntries(KEEP.filter(k=>j[k]!=null&&j[k]!=='').map(k=>[k,j[k]]))});
const edit=(j,what,f)=>store.change('Update a job',d=>{const m=d.jobs[j.key]||={};m.snap=snap(j);const s=f(m);if(what)(m.log||=[]).push({at:new Date().toISOString(),what});return s});
const change=(message,f)=>store.change(message,d=>f(d.settings||={}));
async function stage(j,to){
  const was=j.stage,at=j.at;if(was===to)return;
  await edit(j,to||'Back to new',m=>{m.stage=to;m.at=new Date().toISOString()});
  const p=to==='Applied'?D.progress(jobs):null;
  toast(to?`Marked “${named(to)}”.`+(p?` ${p.week} of ${settings().goal} this week.`:''):'Status cleared','Undo',()=>edit(j,'',m=>{m.stage=was;m.at=at;m.log?.pop()}));
}
let tt;
function toast(text,label,act){
  clearTimeout(tt);const t=$('#toast');t.textContent='';t.append(text);
  if(label){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{t.hidden=true;run(act)};t.append(b)}
  t.hidden=false;tt=setTimeout(()=>t.hidden=true,label?7000:4500);
}
async function run(f,b){const held=b&&holding(),on=where;if(b)b.disabled=true;try{await f()}catch(e){e.code==='offline'?toast(e.message,'Try again',f):toast(e.message||'That did not work. Try again.')}finally{if(b?.isConnected)b.disabled=false;if(held&&where===on&&!main.contains(document.activeElement)&&!dialog.open){const e=main.querySelector(held);e?e.focus({preventScroll:true}):toTitle()}}}
const copy=async(t,msg)=>{await navigator.clipboard.writeText(t);toast(msg||'Copied')};

/* ---------- pieces ---------- */
const plate=(j,big)=>j.verdict?`<button class="plate ${esc(j.verdict)}" data-why="${esc(j.id)}" aria-label="${D.MATCH[j.verdict]}, ${+j.score} percent. Why?">${+j.score}<small>%</small></button>`:`<span class="plate btn none" title="No match rating">?</span>`;
const place=(j,where=D.place(j))=>`${j.company?`<b class="firm">${esc(j.company)}</b>${where?', ':''}`:''}<span class="where">${esc(where)}</span>`;
const badge=j=>j.stage?`<span class="stage${OUT.includes(j.stage)?' out':''}">${esc(named(j.stage))}</span> `:'';
const tags=j=>`<button class="tags" data-why="${esc(j.id)}">${D.isNew(j)?'<span class="stage new">New</span>':''}${D.cardSigns(j).map(x=>`<span class="${x.tone}">${icon(x.id)}${esc(x.short)}</span>`).join('')}</button>`;
const step=j=>{const[t,tone]=D.next(j,settings().follow);return t?`<p class="step ${tone}">${esc(t)}</p>`:''};
const card=j=>`<li class="job">${plate(j)}<div><a class="t" href="#job/${encodeURIComponent(j.id)}">${esc(j.title)}</a><div>${badge(j)}${place(j)}</div>${j.stage==='Interview'||j.stage==='Offer'?step(j):''}${tags(j)}${j.open?'':'<b>Posting closed.</b>'}</div></li>`;
const track=(part,cls='')=>`<svg class="track" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="bg" width="100" height="10"/><rect class="fg ${cls}" width="${Math.max(0,Math.min(100,part*100)).toFixed(1)}" height="10"/></svg>`;
const legend='<a class="small" href="#signs">Signs explained</a>';
// Every page below the four sections starts with the way back, and says where it leads
const NAMES={today:'Today',jobs:'Find jobs',mine:'Applications',progress:'Progress',more:'Profile',look:'Review jobs',job:'Job',add:'Add a job',sites:'Other job sites',practice:'Interview practice',settings:'Settings',alerts:'Alerts',details:'My details',signs:'Help',report:'Search report',device:'This device',connect:'Enter a new key',code:'Use a setup code'};
const PARENT={job:'jobs',add:'jobs',sites:'jobs',look:'jobs',connect:'device',code:'connect'},page=h=>(h||'today').split('/')[0],trail=[];
const back=()=>{const to=trail.at(-2)||PARENT[page(trail.at(-1))]||'more';return`<p class="back"><a href="#${esc(to)}" data-act="back">${icon('back')}<span class="off">Back to </span>${NAMES[page(to)]}</a></p>`};
const last=()=>(state().runs||[]).at(-1);
// Minutes since a search was asked for on any device, or null when it has finished
const waiting=()=>{const a=Date.parse(store.data.ask?.at),t=Date.parse(state().at)||0;return a>t?(Date.now()-a)/6e4:null};
// What left the list in one search. Before 30 December 2026, `old` also counted jobs that were never in it, so it is left out there
const left=r=>[[r.closed,'closed'],...(r.same==null?[]:[[r.old,'too old'],[r.same,r.same===1?'repeat':'repeats'],[r.other,'no longer fitting']])].filter(x=>x[0]).map(([n,w])=>n+' '+w);
const searched=()=>{const t=state().at,r=last(),w=waiting();if(w!=null&&w<20)return'Searching now. New jobs appear here by themselves in a few minutes.';return t?`Searched ${ago(t)}`+(r?`: ${[r.new+' new',...left(r)].join(', ')}`:'')+'.':'Waiting for the first search.'};
const meters=j=>D.why(j).map(([n,got,most,text])=>`<div class="meter"><b>${n}</b><span>${got} of ${most}</span>${track(got/most)}<p>${esc(text)}</p></div>`).join('');
const skills=j=>(j.skills.length?`<h3>Skills you have</h3><ul class="pick have">${j.skills.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`:'')+(j.gaps.length?`<h3>Skills you do not have</h3><ul class="pick miss">${j.gaps.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><p class="small soft">Did you work with one of these? Add it to your CV and letter, and tick it in <a href="#settings">Settings</a>. Leave it out if you did not.</p>`:'');
const meaning=j=>`<ul class="mean">${D.signs(j).map(x=>`<li><span class="${x.tone}">${icon(x.id)}</span><div><b class="${x.tone==='info'?'':x.tone}">${esc(x.short)}</b><p>${esc(x.text)}</p>${x.quote?`<q>${esc(x.quote)}</q>`:''}</div></li>`).join('')}</ul>`;
function warning(){
  let h='';
  if(problem)h+=`<div class="note">${esc(problem.message)}${problem.code==='offline'?' You can still read everything here.<br><button data-act="retry">Try again</button>':''}${problem.code==='key'?'<br><button data-go="#connect">Enter a new key</button>':''}</div>`;
  const left=store.info().expires?Math.ceil((Date.parse(store.info().expires)-Date.now())/DAY):99;
  if(left<=14)h+=`<div class="note">Your GitHub key stops working in ${plural(Math.max(left,0),'day')}.<br><button data-go="#connect">Enter a new key</button></div>`;
  const t=state().at,w=waiting();if(w>=20&&w<600)h+=`<div class="note">The search that started ${ago(store.data.ask.at)} has not finished. GitHub may be busy.</div>`;
  else if(w==null&&t&&Date.now()-Date.parse(t)>26*36e5)h+=`<div class="note">The last search was ${ago(t)}.<br><button data-act="search">Search now</button></div>`;
  return h;
}

/* ---------- Today: the one thing to do next, then what else is waiting ---------- */
const jobLink=j=>'#job/'+encodeURIComponent(j.id),menuRow=(attrs,id,title,hint='',n='')=>`<li><a ${attrs}>${id?icon(id):''}<div><b>${title}</b>${hint?`<span>${hint}</span>`:''}</div>${n===''?'':`<span class="n">${n}</span>`}</a></li>`;
function first(l,s){
  const j=l.talk[0]||l.chase[0]||l.apply[0],n=l.fresh.length;
  if(!j)return n+l.look.length?[`Review ${n?plural(n,'new job'):plural(l.look.length,'strong match','es')}`,'One at a time: say which ones interest you.','Start','#look']:['Nothing is waiting','New jobs come with the next search.','Browse all jobs','#jobs'];
  const who=esc(j.company||j.title),step=esc(D.next(j,s.follow)[0]),w=D.when(j.mine.when),name=esc(j.title);
  if(j.stage==='Interview')return[`Interview with ${who}`,`${step}. ${name}`,...!w?['Add the date',jobLink(j)]:w.past?['Write down how it went',jobLink(j)]:['Prepare for it','#practice/'+encodeURIComponent(j.id)]];
  if(j.stage==='Offer')return[`Offer from ${who}`,`${step}. ${name}`,'Open the offer',jobLink(j)];
  if(j.stage==='Applied')return[`Follow up with ${who}`,`${step}. ${name}`,'Open the follow-up message',jobLink(j)];
  return j.open?[`Apply to ${who}`,name,'Start the application',jobLink(j)]:[`${who} closed this posting`,name,'Open the job',jobLink(j)];
}
function todayView(){
  const s=settings(),l=D.lists(jobs,s.follow),p=D.progress(jobs),[title,text,label,to]=first(l,s);
  const rows=[['talk','lang','Interviews and offers','Prepare, and add the dates',l.talk[0]?.stage],['chase','age','Follow up',`No change for ${s.follow} days or more`,'Applied'],['apply','send','To apply','You chose these','Interested'],['fresh','seen','New jobs to review','Found since yesterday'],['look','find',l.fresh.length?'More strong matches':'Strong matches to review','From earlier searches']].filter(([k])=>l[k].length);
  return`<h1>Today</h1><p class="small soft">${esc(searched())} <a href="#report">Report</a></p>${warning()}
<section class="hero"><h2>${title}</h2><p>${text}</p><a class="btn go" href="${to}">${label}</a></section>
${rows.length?`<h2>Waiting for you</h2><ul class="menu">${rows.map(([k,i,t,h,lane])=>menuRow(lane?`href="#mine" data-list="${k}" data-open="${lane}"`:`href="#look" data-list="${k}"`,i,t,h,l[k].length)).join('')}</ul>`:''}
<div class="head"><h2>Applications this week</h2><a href="#progress">Progress</a></div><div class="sheet"><div class="meter"><b>${p.week} of ${s.goal} sent</b><span></span>${track(p.week/s.goal,p.week>=s.goal?'good':'')}</div></div>`;
}

/* ---------- Jobs ---------- */
const count=(k,get)=>{const n={};for(const j of jobs)if(j.open)for(const v of get(j))if(v)n[v]=(n[v]||0)+1;return Object.entries(n).sort((a,b)=>b[1]-a[1])};
// The filters in words, so that a short list never looks like the whole list
const filters=()=>{const f=view.f,w={match:D.MATCH[f.match],least:'at least '+f.least+'%',where:f.where.length===2?country(f.where):f.where,kind:f.kind,age:f.age==='1'?'since yesterday':'last '+f.age+' days',stage:{none:'no status yet',all:'every status'}[f.stage]||named(f.stage),site:f.site};return D.active(f).map(k=>D.QUICK.find(q=>q[0]===k)?.[1]||w[k]).join(', ')};
const results=()=>{const r=D.sorted(jobs.filter(j=>D.matches(j,view.f)),view.sort);return`<div class="head"><p class="soft">${plural(r.length,'job')}, ${D.SORTS[view.sort][0].toLowerCase()} first</p>${legend}</div>${D.active(view.f).length&&r.length?`<p class="small on">Only: <b>${esc(filters())}</b>. <button class="plain" data-act="clear">Show all</button></p>`:''}${view.sort==='chance'?'<p class="small soft why pc">Best chance counts the match, visa help and how new the posting is.</p>':''}<ul class="jobs">${r.slice(0,limit).map(j=>card(j)).join('')}</ul>${r.length>limit?`<button data-act="longer">Show more (${r.length-limit} left)</button>`:r.length?'':'<p>No job fits all of these filters. <button class="plain" data-act="clear">Clear the filters</button></p>'}`};
const quick=()=>`<div class="quick" role="group" aria-label="Show only">${D.QUICK.map(([k,t])=>`<button data-quick="${k}" aria-pressed="${!!view.f[k]}">${t}</button>`).join('')}</div>`;
function fields(){
  const f=view.f,sel=(k,label,list)=>`<label>${label}<select data-f="${k}">${opts(list,f[k])}</select></label>`,n=k=>([v,c])=>[v,`${k?k(v):v} (${c})`];
  const regions=count('region',j=>[j.region]).filter(([r])=>r);
  return`<div class="fields"><label>Sort by<select data-sort>${opts(Object.entries(D.SORTS).map(([k,v])=>[k,v[0]]),view.sort)}</select></label>${sel('match','Match',[['','All'],...Object.entries(D.MATCH)])}${sel('least','At least',[['','Any match'],...[60,70,80,90].map(x=>[x,x+'%'])])}${sel('where','Where',[['','Everywhere'],...regions.map(n()),...count('cc',j=>j.cc).filter(([c])=>c.length===2).map(n(country))])}
${sel('kind','Kind of job',[['','All kinds'],...count('kind',j=>[j.kind]).map(n())])}${sel('age','First posted',[['','Any time'],['1','Since yesterday'],['3','Last 3 days'],['7','Last 7 days'],['14','Last 14 days'],['30','Last 30 days']])}${sel('stage','Status',[['open','Open jobs'],['none','No status yet'],...[...LANE,...OUT].map(o=>[o,named(o)]),['all','Everything']])}
${sel('site','Found on',[['','All sites'],...count('site',j=>[j.site]).map(n())])}</div>`;
}
const hits=()=>jobs.filter(j=>D.matches(j,view.f)).length,filterLabel=()=>{const n=D.active(view.f).length;return'Filter and sort'+(n?` (${n})`:'')};
const filterSheet=()=>`<h2 id="sheet-title" tabindex="-1" autofocus>Filter and sort</h2><h3>Show only</h3>${quick()}${fields()}<div class="end row"><button data-act="clear">Clear all</button><button class="go" data-act="close" id="hits">Show ${plural(hits(),'job')}</button></div>`;
// On a phone the filters open in a sheet; on a computer they stand beside the list
function jobsView(){
  const n=D.lists(jobs,settings().follow).fresh.length;
  return`<div class="cols"><div class="side"><h1>Find jobs</h1><p class="find"><input id="q" type="search" placeholder="Title, company, country or skill" aria-label="Search the jobs" value="${esc(view.f.q)}"></p><div class="bar"><button class="phone" id="more-filters" data-act="filters" aria-haspopup="dialog">${filterLabel()}</button><a class="btn go" href="#look">${n?`Review ${n} new`:'Review one by one'}</a></div>
<div class="panel pc">${fields()}<p><button data-act="clear">Clear the filters</button></p></div></div>
<div>${warning()}<div class="pc">${quick()}</div><div id="results">${results()}</div>
<h2>Not in the list?</h2><ul class="menu">${menuRow('href="#add"','','Add a job you found yourself','From LinkedIn or anywhere else')}${menuRow('href="#sites"','','Search other job sites','LinkedIn, StepStone, Indeed, Bayt and more')}</ul></div></div>`;
}

/* ---------- one job ---------- */
const LEVELS=['','None','A1','A2','B1','B2','C1','C2'];
const FIELDS=[['email','Email','email'],['phone','Phone','tel'],['notice','Notice period','text'],['salary','Salary expectation','text'],['german','German level','level'],['french','French level','level'],['languages','Other languages','text','For example: Italian B1, Swedish A2']];
function answers(){
  const p=profile(),d=details();
  return[['Name',p.name],['Email',d.email],['Phone',d.phone],['LinkedIn',p.linkedin],['Where I live',p.location],['Education',p.education],['Notice period',d.notice],['Salary expectation',d.salary],['German',d.german],['French',d.french],['Needs visa sponsorship',p.needs_visa_sponsorship===true?'Yes (not for Egypt)':p.needs_visa_sponsorship===false?'No':'']];
}
const years=()=>{const p=profile();return p.career_start?Math.floor((Date.now()-Date.parse(p.career_start+'-01'))/(365.25*DAY)+.02):0};
const toCopy=(name,hint,text)=>`<details><summary>${esc(name)}</summary><p class="small soft">${esc(hint)}</p><blockquote>${esc(text)}</blockquote><button data-copy="${esc(text)}">Copy</button></details>`;
// A job has three parts. A phone shows one at a time: first what decides, later what you need to apply. A computer shows all
const PARTS=[['about','About'],['apply','Apply'],['notes','Notes']],parts={},partOf=j=>parts[j.id]||(LANE.includes(j.stage)&&(j.verdict||!j.id.startsWith('my:'))?'apply':'about');
function jobView(id){
  const j=byId[id];if(!j)return`${back()}<h1>Job not found</h1><p>It may have been removed. <a href="#jobs">See all jobs</a></p>`;
  const at=LANE.indexOf(j.stage),url=safe(j.url),m=j.mine,p=profile(),ID=`data-id="${esc(j.id)}"`,page=j.id.startsWith('fh::')&&j.open?'https://freehire.me/jobs/'+encodeURIComponent(j.id.slice(4)):'',stop=D.signs(j).filter(x=>x.tone==='bad').map(x=>x.short),ways=j.cc.map(c=>[c,T.permit(c)]).filter(x=>x[1]).slice(0,2);
  const applying=at<=0&&!OUT.includes(j.stage),open=(go,label)=>url?`<a class="btn${go?' go':''}"${applying?` data-out="${esc(j.id)}"`:''} href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:'',cv='<button data-act="cv">Get my CV</button>',messages=T.messages(j,p,years()),chase=messages.find(x=>/^Follow up/.test(x[0]))[2];
  const status=(s,label,cls='')=>`<button${cls} data-stage="${s}" ${ID}>${label}</button>`;
  // The one thing to do next with this job
  const main_=!j.stage&&j.open?status('Not interested','Not for me')+status('Interested','Interested',' class="go"'):at===0?open(true,'Open the posting')+status('Applied','Applied',url?'':' class="go"'):at===1?`<button data-act="chased" ${ID}>I followed up</button><button class="go" data-copy="${esc(chase)}">Copy the follow-up</button>`:at===2?`<a class="btn go" href="#practice/${encodeURIComponent(j.id)}">Interview practice</a>`:'';
  const rest=OUT.filter(s=>s===j.stage||(s==='Rejected'?at>0:!!j.stage||!j.open)).map(s=>s===j.stage?`<span class="stage out">${named(s)}</span>`:status(s,named(s))).join('')+(j.stage?status('','Clear status'):'');
  const part=(k,html)=>`<section class="part${partOf(j)===k?' on':''}" aria-label="${PARTS.find(x=>x[0]===k)[1]}">${html}</section>`;
  const letter=`<h2 id="letter-head">Cover letter</h2><textarea id="letter" data-save="letter" ${ID} rows="15" aria-label="Cover letter">${esc((typed(j,'letter')??m.letter)||T.letter(j,p,details()))}</textarea><div class="row"><button data-act="letter">Copy the letter</button><span class="small soft" data-saved>${savedText()}</span></div>`,copies=`<h2>Messages to copy</h2><div class="sheet">${messages.map(x=>toCopy(...x)).join('')}</div>`;
  const apply=`${at===2?`<h2>Get ready for the interview</h2><p>Questions about the skills in this posting come first in <a href="#practice/${encodeURIComponent(j.id)}">Interview practice</a>.</p>`:''}
${applying?`<h2>Apply in 4 steps</h2><div class="sheet"><ol class="steps"><li><div>Read the posting, and check that it is still open.${stop.length?` <b class="bad">${esc(stop.join(', '))}.</b> Read that part first.`:''}<div class="row">${open(false,'Open the posting to apply')}</div></div></li><li><div>Write your own reason into the <a href="#letter" data-to="letter-head">cover letter</a> and copy it.</div></li><li><div>Attach your CV and fill in the form with the <a href="#answers" data-to="answers">answers below</a>.<div class="row">${cv}</div></div></li><li><div>Send it. When you come back, the app asks about it: tap <b>Yes, I applied</b>.</div></li></ol></div>`:`<h2>The posting</h2><div class="row">${open(false,'Open the posting')}${cv}</div>`}
${page?`<p class="small soft">Link not working? <a href="${esc(page)}" target="_blank" rel="noopener noreferrer">See the copy on freehire.me</a></p>`:''}
${at>0?copies+letter:letter+copies}
<h2 id="answers">Answers for the form</h2><div class="sheet">${answers().map(([k,v])=>`<div class="copy"><span><span class="soft small">${k}</span><br>${v?esc(v):'<a href="#details">Add it</a>'}</span>${v?`<button data-copy="${esc(v)}" aria-label="Copy ${k}">Copy</button>`:''}</div>`).join('')}</div>`;
  const about=`<h2>What the posting tells you</h2><div class="sheet">${meaning(j)}</div>${ways.length&&j.region!=='Egypt'?`<p class="small">The permit: ${ways.map(([c,[n,u]])=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(country(c))}</a> (${esc(n)})`).join(', ')}</p>`:''}
<h2>Why ${j.verdict?+j.score+'%':'there is no match yet'}</h2>${j.parts?`<div class="sheet">${meters(j)}${skills(j)}</div>`:j.verdict?`<p>${esc(j.reasons.join('. '))}</p>`:m.snap?.text||!j.id.startsWith('my:')?`<p>${noMatch(j)}</p>`:`<form id="rate" class="sheet" ${ID}><label>Text of the posting<span class="hint">Paste it to get a match and the visa signs.</span><textarea name="text" rows="5"></textarea></label><button class="go">Get the match</button></form>`}
${j.also?.length?`<h2>Also posted on</h2><ul>${j.also.filter(a=>safe(a[3])).map(a=>`<li><a href="${esc(a[3])}" target="_blank" rel="noopener noreferrer">${esc(a[0])}</a>: ${esc([a[1],a[2]].filter(Boolean).join(', '))}</li>`).join('')}</ul>`:''}`;
  const notes=`<h2>Notes</h2><textarea data-save="notes" ${ID} rows="4" aria-label="Notes" placeholder="Contact name, dates, salary talks">${esc((typed(j,'notes')??m.notes)||'')}</textarea><p class="small soft" data-saved>${savedText()}</p>
${m.log?.length?`<h2>History</h2><ul>${m.log.slice().reverse().map(x=>`<li>${esc(named(x.what))} <span class="soft small">${esc(new Date(x.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}))}</span></li>`).join('')}</ul>`:''}
<p class="small soft gap">${[j.site&&'Found on '+esc(j.site),j.first&&'in your list since '+esc(new Date(j.first).toLocaleDateString('en-GB',{day:'numeric',month:'long'}))].filter(Boolean).join(', ')}${j.site||j.first?'.':''}</p>${j.company&&!j.stage?`<button data-act="block" ${ID}>Hide all jobs from ${esc(j.company)}</button>`:''}`;
  return`${back()}<div class="title">${plate(j)}<div><h1>${esc(j.title)}</h1><div>${place(j,j.cc.length===1&&j.location||D.place(j))}</div></div></div>${tags(j)}${warning()}${j.open?'':'<div class="note">This posting has closed. Your notes are kept.</div>'}
<div class="cols right"><div>
<div class="lane" role="group" aria-label="Status">${LANE.map((s,i)=>`<button data-stage="${s}" ${ID} aria-pressed="${i===at}" class="${i<=at?'done':''}"><i>${icon('check')}</i>${named(s)}</button>`).join('')}</div>
${main_?`<div class="dock">${main_}</div>`:''}${rest?`<div class="row">${rest}</div>`:''}
${at>1?`<label class="date">${at===2?'Interview date and time':'Answer the offer by'}<span class="hint">In your own time zone. It shows on Today and in Applications.</span><input type="datetime-local" data-save="when" ${ID} value="${esc((typed(j,'when')??m.when)||'')}"></label>`:''}
<div class="seg phone" role="group" aria-label="Parts of this job">${PARTS.map(([k,t])=>`<button data-part="${k}" ${ID} aria-pressed="${partOf(j)===k}">${t}</button>`).join('')}</div>
${part('apply',apply)}${part('notes',notes)}</div>${part('about',about)}</div>`;
}
// Opens behind the posting, so that it waits here when you come back
const sentSheet=j=>`<h2 id="sheet-title" tabindex="-1" autofocus>Did you send your application?</h2><p>${esc(j.title)}${j.company?', '+esc(j.company):''}</p><div class="stack"><button class="go" data-stage="Applied" data-id="${esc(j.id)}">Yes, I applied</button><button ${j.stage?'data-act="close"':`data-stage="Interested" data-id="${esc(j.id)}"`}>Not yet, keep it under To apply</button><button data-stage="Not interested" data-id="${esc(j.id)}">It is closed or not for me</button>${j.stage?'':'<button class="plain" data-act="close">Decide later</button>'}</div>`;
const noMatch=j=>j.mine.snap?.text?'The match appears after the next search.':'The match is worked out from the text of the posting. Paste it on the page of this job.';
function whySheet(j){return`<div class="title">${plate(j).replace('<button','<span').replace('</button>','</span>').replace(/ data-why="[^"]*"/,'')}<h2 id="sheet-title" tabindex="-1" autofocus>${D.MATCH[j.verdict]||'No match yet'}</h2></div><p>${j.verdict?esc(T.MATCHES.find(x=>x[0]===j.verdict)?.[3]):noMatch(j)}</p>${meters(j)}${skills(j)}<h3>What the posting tells you</h3>${meaning(j)}<div class="row gap"><a class="btn go" href="#job/${encodeURIComponent(j.id)}">Open the job</a><button data-act="close">Close</button></div>`}
const addView=()=>`${back()}<h1>Add a job</h1><p>For jobs you found on LinkedIn or anywhere else.</p><form id="add" class="sheet"><label>Job title<input name="title" required></label><label>Company<input name="company" required></label><label>Location<span class="hint">City and country</span><input name="location"></label><label>Link<input name="url" type="url" placeholder="https://"></label><label>Text of the posting<span class="hint">Paste it to get a match, the visa signs and a better letter. It takes a few minutes.</span><textarea name="text" rows="6"></textarea></label><button class="go">Add the job</button></form>`;

/* ---------- Review jobs: one at a time ---------- */
// Choices are saved together after a short pause, because GitHub does not like a save for every swipe.
const later=new Set,unsaved=new Map;let top='',chosen=[],lookWait,leaving=false;
const queue=()=>{const l=D.lists(jobs,settings().follow),free=j=>!later.has(j.key);return{fresh:l.fresh.filter(free),look:l.look.filter(free)}};
function lookView(){
  const{fresh,look}=queue(),list=[...fresh,...look],j=list.find(x=>x.id===top)||list[0],liked=chosen.filter(c=>c.to==='Interested').length;top=j?.id||'';
  const head=`${back()}<div class="head"><h1>Review jobs</h1><button data-act="unlook"${chosen.length?'':' disabled'}>Undo</button></div>`,wait=problem&&unsaved.size?`<p class="small bad">${plural(unsaved.size,'choice')} not saved yet. Keep the app open.</p>`:'';
  if(!j)return`${head}${warning()}${wait}<section class="hero"><h2>${later.size?'Only the ones for later are left':'You have seen them all'}</h2><p>${liked?`You kept ${plural(liked,'job')}. Apply for one of them next.`:'New jobs come with the next search.'}</p><div class="stack">${liked?'<a class="btn go" href="#mine" data-open="Interested">Open Applications</a>':''}${later.size?`<button data-act="again">Look at ${plural(later.size,'job')} again</button>`:''}<a class="btn" href="#today">Back to Today</a></div></section>`;
  const signs=D.signs(j).filter(x=>x.id!=='seen'),url=safe(j.url),some=(l,n)=>l.slice(0,n).map(s=>`<li>${esc(s)}</li>`).join('')+(l.length>n?`<li class="more">${l.length-n} more</li>`:'');
  return`${head}<p class="soft">${fresh.length?plural(fresh.length,'new job')+' left':plural(look.length,'strong match','es')+' left'}</p>${warning()}${wait}
<article class="look" data-id="${esc(j.id)}"><span class="stamp yes" aria-hidden="true">Interested</span><span class="stamp no" aria-hidden="true">Not for me</span>
<div class="title">${plate(j)}<div><h2>${esc(j.title)}</h2><div>${place(j)}</div></div></div>
<ul class="facts">${signs.map(x=>`<li class="${x.tone}">${icon(x.id)}${esc(x.short)}</li>`).join('')}</ul>
${j.skills.length?`<h3>Skills you have</h3><ul class="pick have">${some(j.skills,8)}</ul>`:''}${j.gaps.length?`<h3>Skills you do not have</h3><ul class="pick miss">${some(j.gaps,5)}</ul>`:''}
<p class="links"><a href="#job/${encodeURIComponent(j.id)}" draggable="false">All details</a>${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" draggable="false">Read the posting</a>`:''}</p></article>
<div class="dock"><button data-look="Not interested">Not for me</button><button data-look="later">Later</button><button class="go" data-look="Interested">Interested</button></div>
<p class="small soft hint">${phone()?'Swipe right for Interested, left for Not for me.':'Keys: ← Not for me, → Interested, L Later, Z Undo.'} This only sorts your list. Nothing is sent to the employer.</p>`;
}
function look(to){
  const j=byId[top],c=$('.look');if(!j||!c||leaving)return;
  if(to==='later')later.add(j.key);else{unsaved.set(j.key,{to,at:new Date().toISOString(),snap:snap(j)});clearTimeout(lookWait);lookWait=setTimeout(()=>run(saveLooks),1500)}
  chosen.push({key:j.key,id:j.id,to,was:j.at});const had=document.activeElement?.dataset?.look;
  const go=()=>{leaving=false;top='';if(where!=='look')return;draw(true);scrollTo(0,0);if(had)$(`[data-look="${had}"]`)?.focus()};
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return go();
  leaving=true;c.classList.add('gone');c.style.transform=to==='later'?'translateY(40px)':`translateX(${to==='Interested'?'':'-'}110%) rotate(${to==='Interested'?'':'-'}8deg)`;c.style.opacity=0;setTimeout(go,170);
}
async function saveLooks(){
  clearTimeout(lookWait);const batch=[...unsaved].filter(([,x])=>!x.sent);if(!batch.length)return;batch.forEach(([,x])=>x.sent=true);
  try{
    await store.change(batch.length===1?'Update a job':'Choose '+batch.length+' jobs',d=>{for(const[k,x]of batch){const m=d.jobs[k]||={};m.snap=x.snap;m.stage=x.to;m.at=x.at;if(x.undo)m.log?.pop();else(m.log||=[]).push({at:x.at,what:x.to})}});
    for(const[k,x]of batch)if(unsaved.get(k)===x)unsaved.delete(k);
  }catch(e){batch.forEach(([,x])=>x.sent=false);throw e}
}
function unlook(){
  if(leaving)return;const c=chosen.pop();if(!c)return;const x=unsaved.get(c.key);
  if(c.to!=='later'&&byId[c.key]?.stage!==c.to){draw(true);toast('That job was changed since. Open it to change its status.');return}
  if(c.to==='later')later.delete(c.key);
  else if(x&&!x.sent)unsaved.delete(c.key);
  else{unsaved.set(c.key,{to:'',at:c.was||'',snap:snap(byId[c.key]),undo:true});clearTimeout(lookWait);lookWait=setTimeout(()=>run(saveLooks),1500)}
  top=c.id;draw(true);
}
// Swiping the card. The buttons do the same, for the PC, a screen reader or one thumb.
let held=null,swiped=false;
main.addEventListener('pointerdown',e=>{const c=e.target.closest('.look');swiped=false;if(c&&!e.button&&!leaving&&e.clientX>24&&!e.target.closest('button'))held={c,x:e.clientX,y:e.clientY,dx:0,on:false}});
main.addEventListener('pointermove',e=>{
  if(!held)return;const dx=e.clientX-held.x,dy=e.clientY-held.y;
  if(!held.on){if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy))return;held.on=swiped=true;held.c.setPointerCapture(e.pointerId);held.c.classList.add('held')}
  held.dx=dx;held.c.style.transform=`translateX(${dx}px) rotate(${(dx/28).toFixed(1)}deg)`;held.c.dataset.way=dx>70?'yes':dx<-70?'no':'';
});
const drop=e=>{const h=held;held=null;if(!h?.on)return;h.c.classList.remove('held');if(e.type==='pointerup'&&Math.abs(h.dx)>90)look(h.dx>0?'Interested':'Not interested');else{h.c.style.transform='';h.c.dataset.way=''}};
addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
main.addEventListener('click',e=>{if(swiped&&e.target.closest('.look')){e.preventDefault();e.stopPropagation()}swiped=false},true);
document.addEventListener('keydown',e=>{
  if(where!=='look'||dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  const to={ArrowRight:'Interested',ArrowLeft:'Not interested',l:'later',L:'later'}[e.key];if(to){e.preventDefault();look(to)}else if(/^z$/i.test(e.key))unlook();
});

/* ---------- Applications: every job you chose, by step, and how it is going ---------- */
const MOVES={Interested:['Applied','Not interested'],Applied:['Interview','Rejected'],Interview:['Offer','Rejected'],Offer:[]};
const appsHead=on=>`<h1>Applications</h1><div class="seg" role="group" aria-label="View">${[['mine','List'],['progress','Progress']].map(([h,t])=>`<a class="btn" href="#${h}"${h===on?' aria-current="page"':''}>${t}</a>`).join('')}</div>${warning()}`;
function mineView(){
  const b=D.board(jobs),out=OUT.map(s=>[s,jobs.filter(j=>j.stage===s).length]).filter(x=>x[1]).map(([s,n])=>`<li><button data-show="${s}"><div><b>${named(s)}</b></div><span class="n">${n}</span></button></li>`).join(''),all=LANE.reduce((n,s)=>n+b[s].length,0),on=lane||LANE.find(s=>b[s].length)||LANE[0],past=out?`<h2>Finished</h2><ul class="menu">${out}</ul>`:'';
  if(!all)return`${appsHead('mine')}<section class="hero"><h2>Nothing here yet</h2><p>Mark jobs as <b>Interested</b> and they appear here. Then you can follow each one from the application to the offer.</p><a class="btn go" href="#look">Review jobs</a></section>${past}`;
  const one=j=>`<li class="job" draggable="true" data-card="${esc(j.id)}">${plate(j)}<div><a class="t" href="#job/${encodeURIComponent(j.id)}">${esc(j.title)}</a><div>${place(j)}</div>${step(j)}<div class="row">${MOVES[j.stage].map(s=>`<button data-stage="${s}" data-id="${esc(j.id)}">${named(s)}</button>`).join('')}</div></div></li>`;
  return`${appsHead('mine')}<div class="tabs" role="group" aria-label="Step">${LANE.map(s=>`<button data-lane="${s}" aria-pressed="${s===on}"><b>${b[s].length}</b>${named(s)}</button>`).join('')}</div>
<div class="board">${LANE.map(s=>`<section class="${s===on?'on':''}" data-drop="${s}" aria-label="${named(s)}"><h2>${named(s)} <span>${b[s].length}</span></h2>${b[s].length?`<ul class="jobs">${b[s].map(one).join('')}</ul>`:`<p class="soft none">${T.EMPTY[s]}</p>`}</section>`).join('')}</div>
<p class="small soft hint">${phone()?'':'You can drag a job to another column. '}Open a job for its letter, messages and notes.</p>${past}`;
}
let dragged='';
document.addEventListener('dragstart',e=>{const c=e.target.closest?.('[data-card]');dragged=c?.dataset.card||'';if(c){e.dataTransfer.setData('text/plain','');e.dataTransfer.effectAllowed='move'}});
document.addEventListener('dragend',()=>{dragged='';main.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))});
document.addEventListener('dragover',e=>{const s=dragged&&e.target.closest?.('[data-drop]');main.querySelectorAll('.over').forEach(x=>x!==s&&x.classList.remove('over'));if(s){e.preventDefault();s.classList.add('over')}});
document.addEventListener('drop',e=>{const s=dragged&&e.target.closest?.('[data-drop]'),j=byId[dragged];if(!s||!j)return;e.preventDefault();dragged='';s.classList.remove('over');run(async()=>{await flush();await stage(j,s.dataset.drop)})});

/* ---------- Progress ---------- */
function progressView(){
  const s=settings(),l=D.lists(jobs,s.follow),p=D.progress(jobs),m=D.market(jobs),top=Math.max(s.goal,...p.weeks.map(w=>w.n),1),pc=n=>p.sent?Math.round(100*n/p.sent)+'%':'',Y=n=>100-n/top*78,col=(x,n)=>{const y=Y(n),r=Math.min(4,100-y);return`M${x} 100V${y+r}q0 ${-r} ${r} ${-r}h${22-2*r}q${r} 0 ${r} ${r}V100z`};
  const bars=(list,all)=>list.slice(0,8).map(([k,n])=>`<div class="meter"><b>${esc(k)}</b><span>${Math.round(100*n/all)}%</span>${track(n/all)}</div>`).join('');
  return`${appsHead('progress')}<div class="sheet"><div class="meter"><b>Applications this week</b><span>${p.week} of ${s.goal}</span>${track(p.week/s.goal,p.week>=s.goal?'good':'')}</div></div>
<h2>What to do next</h2><ul>${D.advice(p,l,s.goal).map(([t,h,n])=>`<li>${esc(t)}${h?` <a href="${h}">${esc(n)}</a>`:''}</li>`).join('')}</ul>
<h2>Your road so far</h2><div class="sheet"><ul class="road"><li><b>${p.sent}</b>sent</li><li><b>${p.talks}</b>${p.talks===1?'interview':'interviews'}${p.talks?` <span class="soft small">${pc(p.talks)}</span>`:''}</li><li><b>${p.offers}</b>${p.offers===1?'offer':'offers'}</li></ul></div><p class="small soft">${p.waiting} waiting for an answer, ${p.rejected} rejected.</p>
<h2>Applications per week</h2><div class="sheet"><svg class="weeks" viewBox="0 0 372 124" role="img" aria-label="${p.weeks.map(w=>w.from+': '+w.n).join(', ')}">${p.weeks.map((w,i)=>`<g><title>Week of ${new Date(w.from).toLocaleDateString('en-GB',{day:'numeric',month:'long'})}: ${plural(w.n,'application')}</title><rect class="hit" x="${i*42}" y="0" width="42" height="124"/>${w.n?`<path d="${col(i*42+10,w.n)}"/><text class="n" x="${i*42+21}" y="${Y(w.n)-5}">${w.n}</text>`:''}<text x="${i*42+21}" y="118">${i%2?new Date(w.from).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):''}</text></g>`).join('')}<line class="base" x1="0" x2="336" y1="100" y2="100"/><line x1="0" x2="336" y1="${Y(s.goal)}" y2="${Y(s.goal)}"/><text class="end" x="340" y="${Y(s.goal)+4}">Goal ${s.goal}</text></svg></div><p class="small"><a href="#settings">Change your goal</a></p>
${p.where.length?`<h2>By country</h2><div class="sheet"><table><tr><th>Country</th><th class="n">Sent</th><th class="n">Interviews</th></tr>${p.where.map(([c,w])=>`<tr><td>${esc(c)}</td><td class="n">${w.sent}</td><td class="n">${w.talks}</td></tr>`).join('')}</table></div>`:''}
${m.n?`<h2>What employers ask for</h2><p>From the ${m.n} open jobs in your list.</p><h3>Skills you have</h3><p class="small soft">Name the top ones early in your CV and letters.</p><div class="sheet">${bars(m.have,m.n)}</div><h3>Skills you do not have</h3><p class="small soft">Learning one of the first two helps with the most jobs.</p><div class="sheet">${bars(m.miss,m.n)}</div>
<h2>Where the strong matches are</h2><div class="sheet"><table><tr><th>Country</th><th class="n">Strong</th><th class="n">With visa help</th></tr>${m.where.slice(0,15).map(([c,w])=>`<tr><td><a href="#jobs" data-land="${esc(c)}">${esc(country(c))}</a></td><td class="n">${w.n}</td><td class="n">${w.visa||''}</td></tr>`).join('')}</table></div>`:''}`;
}

/* ---------- Profile: you, the search, the app ---------- */
const busy=()=>waiting()!=null&&waiting()<20,searchButton=c=>`<button class="${c}" data-act="search"${busy()?' disabled':''}>${busy()?'Searching…':'Search now'}</button>`;
const moreView=()=>`<h1>Profile</h1>${warning()}<h2>For your applications</h2><ul class="menu"><li><button data-act="cv">${icon('contract')}<div><b>My CV</b><span>${phone()?'Share it or open it':'Download it'}</span></div></button></li>${menuRow('href="#details"','me','My details','Email, phone, notice period, salary, languages')}${menuRow('href="#practice"','lang','Interview practice','Questions by topic, and what to prepare')}</ul>
<h2>The search</h2><section class="hero"><p>${esc(searched())}</p>${searchButton('go')}</section><ul class="menu">${menuRow('href="#settings"','find','Settings','Countries, job titles, skills, age limit, weekly goal')}${menuRow('href="#alerts"','send','Alerts','A message on this device when a strong match appears')}${menuRow('href="#report"','thin','Search report','What the last searches found, removed and hid')}</ul>
<h2>The app</h2><ul class="menu">${menuRow('href="#device"','clearance','This device','Connect your iPhone, lock the app, change the key')}${menuRow('href="#signs"','seen','Help','What the numbers, signs and steps mean')}</ul>`;
const deviceView=()=>{const i=store.info();return`${back()}<h1>This device</h1>${warning()}<p>Connected to ${esc(i.repo)}.${i.expires?' The key works until '+esc(i.expires)+'.':''}</p><h2>Add your iPhone or another PC</h2><ol><li>Tap <b>Copy setup code</b> and send it to yourself.</li><li>On the other device, open the app and tap <b>I have a setup code</b>.</li><li>Paste the code and type your passcode.</li></ol><button class="go" data-act="setup">Copy setup code</button><p class="small soft">The code opens only with your passcode.</p>
<h2>Lock and key</h2><div class="row"><button data-act="lock">Lock now</button><button data-go="#connect">Enter a new key</button><button data-act="forget">Disconnect this device</button></div>`};
const detailsView=()=>{const d=details();return`${back()}<h1>My details</h1><p>Shown next to each job, ready to copy into application forms. The languages also change the match. They are saved in your private repository.</p><form id="details" class="sheet">${FIELDS.map(([k,l,t,hint])=>`<label>${l}${hint?`<span class="hint">${hint}</span>`:''}${t==='level'?`<select name="${k}">${opts([...LEVELS,...(d[k]&&!LEVELS.includes(d[k])?[d[k]]:[])].map(x=>[x,x||'Not filled in']),d[k]||'')}</select>`:`<input name="${k}" type="${t}" value="${esc(d[k])}">`}</label>`).join('')}<button class="go">Save my details</button></form>`};
function settingsView(){
  const s=settings(),off=new Set(s.off||[]),know=new Set(s.know||[]),more=[...Object.keys(profile().gap_checks||{}),...Object.keys(profile().far_checks||{})].sort((a,b)=>a.localeCompare(b)),T_=state().targets||{},list=v=>esc(Array.isArray(v)?v.join(', '):v||'');
  return`${back()}<h1>Settings</h1><p>They count for all your devices. Changes to the search start with the next one.</p><form id="settings"><h2>What to search for</h2><div class="sheet form"><label>Extra job titles<span class="hint">Separate them with commas. The search already covers embedded, firmware, AUTOSAR, product and vehicle security, HSM and cryptography.</span><input name="titles" value="${list(s.titles)}" placeholder="telematics engineer, functional safety engineer"></label>
<label>Leave out titles with these words<input name="skip" value="${list(s.skip)}" placeholder="test, railway"></label>
<div class="two"><label>Oldest posting<select name="maxAge">${opts([[14,'2 weeks'],[21,'3 weeks'],[30,'1 month'],[45,'6 weeks'],[60,'2 months'],[90,'3 months'],[180,'6 months']],s.maxAge)}</select></label><label>Lowest match<select name="least">${opts([40,50,55,60,65].map(x=>[x,x+'%']),s.least)}</select></label></div></div>
<h2>Where</h2><div class="sheet form">${Object.entries(T_).map(([r,cs])=>`<fieldset><legend>${esc(r)}</legend>${cs.length>3?`<p class="row small"><button type="button" class="plain" data-all="${esc(r)}">Choose all</button><button type="button" class="plain" data-none="${esc(r)}">Choose none</button></p>`:''}<div class="two">${cs.map(c=>[c,country(c)]).sort((a,b)=>a[1].localeCompare(b[1])).map(([c,n])=>`<label class="tick"><input type="checkbox" name="cc" value="${esc(c)}" data-region="${esc(r)}"${off.has(c)?'':' checked'}> ${esc(n)}</label>`).join('')}</div></fieldset>`).join('')||'<p class="soft">The list of countries appears after the next search.</p>'}</div>
${more.length?`<h2>More skills</h2><div class="sheet form"><details><summary>Skills you have that are not in your CV</summary><p class="small soft">Tick only what you could explain in an interview. It raises the match of jobs that ask for it. Your CV and letters stay as they are.</p><div class="two">${more.map(k=>`<label class="tick"><input type="checkbox" name="know" value="${esc(k)}"${know.has(k)?' checked':''}> ${esc(k)}</label>`).join('')}</div></details></div>`:''}
<h2>When to search</h2><div class="sheet form"><label class="tick"><input type="checkbox" name="auto"${s.auto===false?'':' checked'}> Search by itself when I open the app</label><p class="small soft">Only if the last search is more than ${D.STALE} hours old. GitHub’s own searches often start late.</p></div>
<h2>Your goals</h2><div class="sheet form"><div class="two"><label>Applications per week<input name="goal" type="number" min="1" max="70" value="${+s.goal}"></label><label>Follow up after<select name="follow">${opts([5,7,10,14,21].map(x=>[x,x+' days']),s.follow)}</select></label></div></div>
${s.block?.length?`<h2>Hidden companies</h2><div class="sheet">${s.block.map(b=>`<div class="copy"><span>${esc(b)}</span><button type="button" data-act="unblock" data-name="${esc(b)}">Show again</button></div>`).join('')}</div>`:''}
<div class="dock"><button class="go">Save the settings</button></div></form>`;
}
function reportView(){
  const s=state(),h=s.hidden,runs=(s.runs||[]).slice(-14).reverse(),sites=count('site',j=>[j.site]),t=x=>new Date(x).toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'}),n=x=>x.toLocaleString('en-GB');
  return`${back()}<h1>Search report</h1>${warning()}<p>${esc(searched())}</p>${searchButton('')}
<h2>When it searches</h2><p>Every morning, then about every 3 hours until the evening. Each search also checks whether the jobs in your list are still open. GitHub often starts these hours late.${settings().auto===false?'':` So the app also starts one when you open it and the last is more than ${D.STALE} hours old.`}</p>
${s.problems?.length?`<div class="note">Not fully searched last time: ${esc(s.problems.join(', '))}. The next search tries again.</div>`:''}
${runs.length?`<div class="sheet"><table><tr><th>When</th><th class="n">Read</th><th class="n">New</th><th class="n">Left your list</th><th class="n">In your list</th></tr>${runs.map(r=>`<tr><td>${esc(t(r.at))}</td><td class="n">${n(r.read)}</td><td class="n">${r.new}${r.strong?`<br><span class="good">${r.strong} strong</span>`:''}</td><td class="n">${left(r).join('<br>')||0}</td><td class="n">${n(r.total)}</td></tr>`).join('')}</table></div><p class="small soft"><b>Closed:</b> the posting is no longer online. Some job sites cannot be asked, so a closed job can stay for a while: look for “Not seen open”. <b>Too old:</b> posted more than ${settings().maxAge} days ago. <a href="#settings">Change it</a>. <b>Repeats:</b> the same job is still in your list from another site. Jobs with a status stay in Applications.</p>`:''}
${h?`<h2>Why jobs are hidden</h2><p>The last search read ${n(h.read)} postings. ${n(h.fit)} had a fitting title. These were left out:</p><ul>${h.same?`<li>${n(h.same)} were the same job on another site</li>`:''}${Object.entries(T.HIDDEN).filter(([k])=>h[k]).map(([k,w])=>`<li>${n(h[k])} ${w}</li>`).join('')}</ul><p><a href="#settings">Change the limits</a></p>`:''}
<h2>Where your jobs come from</h2><p>The search reads freehire.me, an open database that gathers hundreds of job sites and the career pages of employers. The jobs in your list were found on:</p><ul class="pick">${sites.slice(0,24).map(([k,c])=>`<li>${esc(k)} ${c}</li>`).join('')}</ul><p>Some sites are not in it, such as StepStone and Glassdoor. <a href="#sites">Search other sites</a></p>`;
}
const signsView=()=>`${back()}<h1>Help</h1><h2>The match</h2><div class="sheet"><ul class="mean plates">${T.MATCHES.map(([v,n,t,d])=>`<li><span class="plate btn ${v}">${n}<small>%</small></span><div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ul></div><p>The number compares the posting with your CV: up to 60 points for skills, 25 for experience and 15 for the job title. <b>Tap a number</b> on any job to see how it was made. Fixed rules count words, so read the posting before you decide.</p>
<h2>The signs</h2><p class="small soft">Green helps you, grey is neutral, amber needs care, red can stop you.</p><div class="sheet"><ul class="mean">${T.SIGNS.map(([i,c,t,d])=>`<li><span class="${c}">${icon(i)}</span><div><b class="${c==='info'?'':c}">${t}</b><p>${d}</p></div></li>`).join('')}</ul></div>
<h2>The steps</h2><ul>${T.STEPS.map(([a,b])=>`<li><b>${a}.</b> ${b}</li>`).join('')}</ul>
<h2>Sorting</h2><ul><li><b>Best chance.</b> Strong matches first, then partial ones, then “Check first”. Inside each group, a high match, visa help and a recent posting move a job up. Contract work, and UK employers without a licence, move down.</li><li><b>Highest match.</b> Only the number counts.</li><li><b>Newest posting.</b> The day the job was first posted.</li><li><b>Newest found.</b> The day the search found it.</li></ul>
<h2>New</h2><p>“New” marks jobs that were found since yesterday and posted within a week.</p><h2>Purple titles</h2><p>You have already opened that job in this browser.</p>`;
function practiceView(id){
  const j=byId[id],fits=x=>j&&x[1].some(s=>j.skills.includes(s)),list=j?[...T.PRACTICE.filter(fits),...T.PRACTICE.filter(x=>!x[1].length)]:T.PRACTICE,rest=j?T.PRACTICE.filter(x=>x[1].length&&!fits(x)):[];
  const part=x=>`<details><summary>${x[0]}</summary><ol>${x[2].map(q=>`<li>${q}</li>`).join('')}</ol></details>`;
  return`${back()}<h1>Interview practice</h1>${j?`<p>For ${esc(j.title)}, ${esc(j.company)}.</p>`:''}<h2>Before the interview</h2><ol>${T.BEFORE.map(x=>`<li>${x}</li>`).join('')}</ol><h2>Questions to practise</h2><p>Answer out loud, in about two minutes each. Use only what you really did.</p>${`<div class="sheet">${list.map(part).join('')}</div>`}${rest.length?`<h2>Not named in this posting</h2><div class="sheet">${rest.map(part).join('')}</div>`:''}`;
}
function sitesView(){
  const v=view.site,all=[...new Set(Object.values(state().targets||{}).flat())];if(!all.includes(v.cc))all.push(v.cc);
  return`${back()}<h1>Other job sites</h1><p>These open the site with the search filled in. Some of them do not allow other apps to read their jobs, so a look once a week is worth it. When you find a good job, <a href="#add">add it here</a>.</p><label>Job title<input id="site-title" value="${esc(v.title)}"></label><label>Country<select id="site-cc">${opts(all.map(c=>[c,country(c)]).sort((a,b)=>a[1].localeCompare(b[1])),v.cc)}</select></label><div id="site-list">${siteList()}</div>`;
}
const siteList=()=>`<ul class="menu">${T.sites(view.site.title||'embedded security engineer',view.site.cc).map(([n,d,u])=>`<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${n}</b><span>${d}</span></a></li>`).join('')}</ul>`;

/* ---------- alerts on this device ---------- */
const deviceId=()=>{try{let i=localStorage.getItem('jobs-app.id');if(!i)localStorage.setItem('jobs-app.id',i=crypto.randomUUID().slice(0,8));return i}catch{return'device'}};
let alertsOn=null;
async function alertState(){try{const r=await navigator.serviceWorker?.getRegistration(),s=await r?.pushManager?.getSubscription();alertsOn=!!s&&own().push?.[deviceId()]?.endpoint===s.endpoint}catch{alertsOn=false}}
function alertsView(){
  const can='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window,home=phone()&&!navigator.standalone;
  return`${back()}<h1>Alerts</h1><p>This device gets one message when a search finds new strong matches, and one each morning with what is waiting. Never at night.</p>${home?'<div class="note">On an iPhone, alerts work only in the app on your Home Screen. Open it from there.</div>':!can?'<div class="note">This browser cannot show alerts.</div>':!state().push?'<div class="note">Alerts are ready after the next search.</div>':Notification.permission==='denied'?`<div class="note">Alerts are blocked for this app. ${phone()?'Open Settings, Notifications, Jobs, and allow them.':'Click the icon left of the address, and allow notifications.'} Then come back.</div>`:alertsOn?'<p><b class="good">Alerts are on for this device.</b></p><div class="row"><button data-act="testalert">Show a test alert</button><button data-act="alertsoff">Turn off alerts</button></div>':'<button class="go" data-act="alertson">Turn on alerts</button>'}`;
}

/* ---------- connecting ---------- */
const STAY='<label class="tick"><input name="stay" type="checkbox"> Keep this device unlocked</label>',ERR='<p id="err" class="note" role="alert" hidden></p>';
const pass=(name,label,auto)=>`<label>${label}<input name="${name}" type="password" autocomplete="${auto}" required></label>`;
const choose=()=>`<p>Use at least 8 characters; a few words are best. Use the same passcode on all your devices.</p>${pass('code','Passcode','new-password')}${pass('again','Passcode again','new-password')}${STAY}`;
const homeFirst=()=>phone()&&!navigator.standalone?'<div class="note"><b>First add the app to your Home Screen.</b> Tap Share, then Add to Home Screen. Open it from there and connect inside it.</div>':'';
function connectView(){
  const m=/^([\w-]+)\.github\.io$/.exec(location.hostname),repo=store.info().repo||(m?m[1]+'/job-tracker':''),owner=repo.split('/')[0];
  const link='https://github.com/settings/personal-access-tokens/new?'+new URLSearchParams({name:'Jobs app',description:'Lets the Jobs app read and save in job-tracker',expires_in:'366',contents:'write',...(owner?{target_name:owner}:{})});
  return`${ready?back():''}<h1>${ready?'Enter a new key':'Connect this device'}</h1>${homeFirst()}
<p>Does the app already work on your other device? You do not need another key.</p><a class="btn${ready?'':' go'}" href="#code">I have a setup code</a>
<h2>${ready?'Or create a new key':'First device: create a key'}</h2><ol><li><a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open the key page on GitHub</a>. Sign in if it asks. Most of the page is filled in for you.</li><li>Under <b>Repository access</b>, choose <b>Only select repositories</b>, then pick <b>job-tracker</b>.</li><li>Under <b>Permissions</b>, check that <b>Contents</b> says <b>Read and write</b>.</li><li>Tap <b>Generate token</b> and copy the key.</li><li>Paste it here${ready?'':' and choose a passcode'}.</li></ol>
<form id="connect" class="sheet"><label>Repository<input name="repo" value="${esc(repo)}" placeholder="name/job-tracker" autocapitalize="off" autocorrect="off" spellcheck="false" required></label><label>Key<input name="key" type="password" autocomplete="off" placeholder="github_pat_…" required></label>${ready?'':choose()}${ERR}<button class="go">Connect</button></form><p class="small soft">The key opens only job-tracker, and you can cancel it on GitHub at any time.${ready?' Your passcode stays the same.':''}</p>`;
}
const codeView=()=>`${ready?back():''}<h1>Use a setup code</h1>${homeFirst()}<p>On the device that already works, open <b>Profile</b>, then <b>This device</b>, and tap <b>Copy setup code</b>. Send it to yourself, then paste it here.</p>
<form id="code" class="sheet"><label>Setup code<input name="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="JOBS1.…" required></label>${pass('code','Passcode from the other device','current-password')}${STAY}${ERR}<div class="row"><button class="go">Connect</button><a class="btn" href="#connect">Back</a></div></form>`;
const lockedView=()=>`<h1>Jobs</h1><form id="unlock" class="sheet gap">${pass('code','Passcode','current-password')}${STAY}${ERR}<div class="row"><button class="go">Open</button><button type="button" data-act="forget">I forgot my passcode</button></div></form>`;
const upgradeView=()=>`<h1>Choose a passcode</h1><p>This device is already connected. The app now locks your key and jobs with a passcode.</p><form id="upgrade" class="sheet">${choose()}${ERR}<div class="row"><button class="go">Save the passcode</button><button type="button" data-act="forget">Disconnect this device</button></div></form>`;

/* ---------- drawing ---------- */
const VIEWS={look:lookView,mine:mineView,today:todayView,jobs:jobsView,job:jobView,progress:progressView,more:moreView,settings:settingsView,alerts:alertsView,details:detailsView,signs:signsView,practice:practiceView,sites:sitesView,report:reportView,device:deviceView,add:addView},TAB={job:'jobs',add:'jobs',look:'jobs',sites:'jobs',mine:'mine',today:'today',jobs:'jobs',progress:'mine'};
let ready=false,where='',gate='new';const pos={};
const brokenView=()=>`<h1>This page could not be shown</h1><p>Your jobs are safe on GitHub. Load the app again, or choose another section.</p><button class="go" data-act="reload">Load again</button>`;
const loadingView=()=>`<h1>Getting your jobs…</h1>${warning()}${problem?'':'<div class="wait" aria-hidden="true"><i></i><i></i><i></i></div>'}`;
// After a redraw, the keyboard stays on the same button
const holding=()=>{const e=document.activeElement;if(!main.contains(e)||e===main)return'';return e.id?'#'+CSS.escape(e.id):e.tagName+['name','href',...Object.keys(e.dataset).map(k=>'data-'+k)].filter(a=>e.hasAttribute(a)).map(a=>`[${a}="${CSS.escape(e.getAttribute(a))}"]`).join('')};
const toTitle=()=>{const t=main.querySelector('h1');if(t){t.tabIndex=-1;t.focus({preventScroll:true})}};
function draw(keep){
  let h=location.hash.slice(1)||'today';const v=page(h),gateway=!ready||v==='connect'||v==='code';
  if(ready&&!gateway&&!VIEWS[v]){history.replaceState(null,'','#today');return draw(keep)}
  nav.hidden=!ready;if(!keep&&dialog.open)dialog.close();
  if(ready&&trail.at(-1)!==h){if(trail.at(-2)===h)trail.pop();else trail.push(h)}
  const same=keep&&where===(gateway?'connect':h),y=scrollY,held=same&&holding(),was=where;if(!same)pos[where]=y;
  let id=h.slice(h.indexOf('/')+1);try{id=decodeURIComponent(id)}catch{}
  const opened=same?[...main.querySelectorAll('details')].map(d=>d.open):[];
  if(gateway){main.className='';main.innerHTML=!ready&&gate==='locked'?lockedView():!ready&&gate==='old'?upgradeView():v==='code'?codeView():connectView()}
  else{
    const b=D.build(store.data.state,store.data.mine);jobs=b.jobs;byId=b.byId;
    for(const[k,x]of unsaved)if(byId[k]){byId[k].stage=x.to;byId[k].at=x.at}
    main.className=['jobs','job','mine'].includes(v)?'wide':'';if(v!=='look'&&v!=='job')later.clear(),chosen=[],top='';
    try{main.innerHTML=store.data.state||v==='device'?VIEWS[v](id):loadingView()}catch(e){console.error(e);main.innerHTML=brokenView()}
  }
  if(opened.length)main.querySelectorAll('details').forEach((d,i)=>d.open=!!opened[i]);
  main.querySelectorAll('form').forEach(refill);
  const tab=v==='job'&&LANE.includes(byId[id]?.stage)||v==='practice'&&byId[id]?'mine':TAB[v]||'more';
  nav.querySelectorAll('a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  document.title=(ready?v==='job'&&byId[id]?.title||NAMES[v]:'Connect')+' – Jobs';
  scrollTo(0,same?y:page(was)!==v&&['jobs','mine','today','more','report'].includes(v)&&trail.at(-1)===h&&returning?pos[h]||0:0);returning=false;where=gateway?'connect':h;
  if(held){const e=main.querySelector(held);if(e)e.focus({preventScroll:true});else toTitle()}else if(!same&&was)toTitle();
  if(!ready||gateway)return;
  const l=D.lists(jobs,settings().follow),n=l.talk.length+l.chase.length+l.apply.length;try{(n?navigator.setAppBadge?.(n):navigator.clearAppBadge?.())?.catch?.(()=>{})}catch{}
  if(v==='alerts'&&alertsOn===null)alertState().then(()=>{if(where==='alerts')draw(true)});
}
// Going back opens the page where you left it; tapping a section opens it at the top
let returning=false;addEventListener('popstate',()=>{returning=trail.at(-2)===(location.hash.slice(1)||'today')});
// Do not redraw under someone's fingers
const typing=()=>dialog.open||held||leaving||dragged||main.querySelector('#rate textarea')?.value||['connect','details','add','settings','sites'].includes(where)||main.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
const show=()=>{limit=30;$('#results').innerHTML=results();$('#more-filters').textContent=filterLabel();if(dialog.open&&$('#hits'))$('#hits').textContent='Show '+plural(hits(),'job');remember()};

/* ---------- actions ---------- */
const acts={
  search:async()=>{await store.searchNow();toast('Search started. New jobs appear here in a few minutes.')},
  longer:()=>{limit+=60;$('#results').innerHTML=results()},
  filters:()=>{$('#sheet-body').innerHTML=filterSheet();dialog.showModal();dialog.scrollTop=0},
  clear:()=>{view.f={...D.NOFILTER};limit=30;remember();draw(true);if(dialog.open)$('#sheet-body').innerHTML=filterSheet()},
  reload:()=>location.reload(),retry:()=>store.pull().catch(()=>{}),discard:()=>{drafts.delete(formKey(main.querySelector('form')));keepDrafts();draw()},
  back:null,close:null,unlook,again:()=>{later.clear();draw(true)},
  letter:()=>{const t=$('#letter').value;return copy(t,/\[[^\]]+\]/.test(t)?'Copied. Replace the part in [brackets] before you send it.':'Letter copied')},
  async cv(){
    cvFile||=await store.cvFile();
    if(phone()&&navigator.canShare?.({files:[cvFile]})){try{await navigator.share({files:[cvFile]})}catch(e){if(e.name==='NotAllowedError')toast('Your CV is ready. Tap “Get my CV” again.')}return}
    const a=document.createElement('a');a.href=URL.createObjectURL(cvFile);a.download=cvFile.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast('CV downloaded');
  },
  chased:async b=>{await edit(byId[b.dataset.id],'Followed up',m=>{m.stage='Applied';m.at=new Date().toISOString()});toast('Saved. It comes back in '+settings().follow+' days.')},
  block:async b=>{const c=byId[b.dataset.id].company,out=l=>(l||[]).filter(x=>x.toLowerCase()!==c.toLowerCase());await change('Hide a company',s=>{s.block=[...out(s.block),c]});location.hash='#jobs';toast('Hidden: '+c,'Undo',()=>change('Show a company again',s=>{s.block=out(s.block)}))},
  unblock:async b=>{await change('Show a company again',s=>{s.block=(s.block||[]).filter(x=>x!==b.dataset.name)});b.closest('.copy').remove();toast('Shown again: '+b.dataset.name)},
  async alertson(){
    if(await Notification.requestPermission()!=='granted'){draw(true);return}
    const r=await navigator.serviceWorker.ready,k=state().push,key=Uint8Array.from(atob(k.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),s=(await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})).toJSON();
    await store.change('Turn on alerts',d=>{(d.push||={})[deviceId()]={endpoint:s.endpoint,p256dh:s.keys.p256dh,auth:s.keys.auth,name:phone()?'iPhone':'PC',at:new Date().toISOString()}});alertsOn=true;draw(true);toast('Alerts are on. The next one comes after a search.');
  },
  async alertsoff(){const r=await navigator.serviceWorker.getRegistration();await(await r?.pushManager.getSubscription())?.unsubscribe();await store.change('Turn off alerts',d=>{delete d.push?.[deviceId()]});alertsOn=false;draw(true);toast('Alerts are off')},
  testalert:async()=>{const r=await navigator.serviceWorker.ready;await r.showNotification('Jobs',{body:'This is how an alert looks.',icon:'icon.png',tag:'jobs'})},
  setup:()=>copy(store.code(),'Setup code copied. Send it to yourself, then paste it in the app on the other device.'),
  lock:async()=>{await flush().catch(e=>{if(unsaved.size)throw e});await store.draft(kept());await store.lock()},
  forget:async()=>{if(confirm(gate==='locked'&&!ready?'Nobody can reset the passcode, but your jobs are safe on GitHub. Disconnect this device, then connect it again with a setup code or a new key?':'Disconnect this device? Your jobs stay safe on GitHub.'))await store.forget()}
};
const glide=id=>document.getElementById(id)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
document.addEventListener('click',e=>{
  if(e.target===dialog)return dialog.close();
  const b=e.target.closest('button,a');if(!b)return;const d=b.dataset;
  if(dialog.open&&b.hash)dialog.close();   // also when the link leads to the page behind it
  if(d.out)setTimeout(()=>{if(dialog.open)return;$('#sheet-body').innerHTML=sentSheet(byId[d.out]);dialog.showModal()},500);
  if(d.open)lane=d.open;
  if(d.to){e.preventDefault();glide(d.to)}
  else if(d.why){$('#sheet-body').innerHTML=whySheet(byId[d.why]);dialog.showModal();dialog.scrollTop=0}
  else if(d.quick){view.f[d.quick]=!view.f[d.quick];b.setAttribute('aria-pressed',view.f[d.quick]);show()}
  else if(d.land){view.f={...D.NOFILTER,strong:true,where:d.land};remember()}
  else if(d.all||d.none){document.querySelectorAll(`[data-region="${d.all||d.none}"]`).forEach(x=>x.checked=!!d.all);keepForm(b.form)}
  else if(d.go)location.hash=d.go;
  else if('copy'in d)run(()=>copy(d.copy));
  else if(d.look)look(d.look);
  else if(d.lane){lane=d.lane;draw(true)}
  else if(d.part){parts[d.id]=d.part;draw(true)}
  else if(d.show){view.f={...D.NOFILTER,stage:d.show};remember();location.hash='#jobs'}
  else if('stage'in d)run(async()=>{if(dialog.open)dialog.close();await flush();await stage(byId[d.id],d.stage)},b);
  else if(d.act==='back'){if(trail.length>1){e.preventDefault();history.back()}}
  else if(d.act==='close')dialog.close();
  else if(d.act)run(()=>acts[d.act](b),b.tagName==='BUTTON'?b:null);
});
// What you type is kept on this device at once, and on GitHub when you pause or leave the box.
// Text that could not be saved comes back after a lost connection, another page or a restart.
let wait,keeping;const drafts=new Map,FORMS=['settings','details','add','rate'];
const kept=()=>[...drafts].map(([k,{sent,...x}])=>[k,x]),keepDrafts=()=>{clearTimeout(keeping);keeping=setTimeout(()=>store.draft(kept()).catch(()=>{}),250)};
async function loadDrafts(){for(const[k,x]of await store.draft())if(!drafts.has(k))drafts.set(k,x);if(drafts.size)keepDrafts()}
const typed=(j,field)=>drafts.get(j.id+'|'+field)?.value,savedText=()=>[...drafts.values()].some(x=>x.field)?'Kept on this device. It is saved on GitHub in a moment, or when the internet is back.':'Your changes save by themselves.';
const showSaved=()=>main.querySelectorAll('[data-saved]').forEach(x=>x.textContent=savedText());
async function flush(){
  clearTimeout(wait);const list=[...drafts].filter(([,x])=>x.field&&!x.sent);
  if(list.length){
    list.forEach(([,x])=>x.sent=true);
    try{
      await store.change('Update a job',d=>{for(const[,x]of list){const m=d.jobs[x.key]||={};m.snap={...m.snap,...x.snap};m[x.field]=x.value}});
      for(const[k,x]of list)if(drafts.get(k)===x)drafts.delete(k);
    }catch(e){list.forEach(([,x])=>x.sent=false);throw e}finally{keepDrafts();showSaved()}
  }
  await saveLooks();
}
// Forms: only the fields that you changed are kept, so that newer choices from another device stay
const formKey=f=>f.id==='rate'?'rate/'+f.dataset.id:f.id;
const touched=e=>e.type==='checkbox'?e.checked!==e.defaultChecked:e.tagName==='SELECT'?e.selectedIndex!==Math.max(0,[...e.options].findIndex(o=>o.defaultSelected)):e.value!==e.defaultValue;
function keepForm(f){
  if(!FORMS.includes(f.id))return;const list=[...f.elements].filter(e=>e.name&&touched(e)).map(e=>e.type==='checkbox'?[e.name,e.value,e.checked]:[e.name,e.value]);
  if(list.length)drafts.set(formKey(f),{form:list});else drafts.delete(formKey(f));keepDrafts();
}
function refill(f){
  f.noValidate=true;const x=FORMS.includes(f.id)&&drafts.get(formKey(f));if(!x)return;
  for(const[name,value,on]of x.form)for(const e of f.querySelectorAll(`[name="${name}"]`))if(on===undefined)e.value=value;else if(e.value===value)e.checked=on;
  f.insertAdjacentHTML('afterbegin','<p class="note calm">Your changes from before are still here. They are not saved yet. <button type="button" data-act="discard">Discard them</button></p>');
}
const sent=f=>{drafts.delete(formKey(f));keepDrafts()};
// One clear message below each field that needs something
function mark(e,text){
  const id='err-'+e.name;document.getElementById(id)?.remove();
  if(!text){e.removeAttribute('aria-invalid');e.removeAttribute('aria-describedby');return}
  e.setAttribute('aria-invalid','true');e.setAttribute('aria-describedby',id);e.insertAdjacentHTML('afterend',`<span class="err" id="${id}" role="alert">${esc(text)}</span>`);
}
function validate(f){
  let first=null;
  for(const e of f.elements){
    if(!e.name||e.type==='checkbox')continue;const v=e.value.trim(),label=e.closest('label')?.firstChild.textContent.trim()||'this field';
    const text=e.required&&!v?`Fill in “${label}”.`:v&&e.type==='email'&&!/^\S+@\S+\.\S+$/.test(v)?'Write it like name@example.com.':v&&e.type==='url'&&!safe(v)?'The link must start with https://':e.type==='number'&&!(v&&+v>=+e.min&&+v<=+e.max)?`Choose a number from ${e.min} to ${e.max}.`:'';
    mark(e,text);if(text)first||=e;
  }
  first?.focus();return!first;
}
document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset;if(t.getAttribute('aria-invalid'))mark(t,'');
  if(d.save){const j=byId[d.id];drafts.set(d.id+'|'+d.save,{key:j.key,snap:snap(j),field:d.save,value:t.value});keepDrafts();clearTimeout(wait);wait=setTimeout(()=>run(flush),2500)}
  if(t.form)keepForm(t.form);
  if(t.id==='q'){view.f.q=t.value;show()}
  if(t.id==='site-title'||t.id==='site-cc'){view.site={title:$('#site-title').value,cc:$('#site-cc').value};remember();$('#site-list').innerHTML=siteList()}
});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;if(d.f){view.f[d.f]=t.value;show()}else if('sort'in d){view.sort=t.value;show()}else if(d.save)run(flush);else if(t.form)keepForm(t.form)});
dialog.addEventListener('close',()=>{if(where==='jobs')draw(true)});   // the filters beside the list follow the sheet
document.addEventListener('visibilitychange',()=>{if(document.hidden)run(flush);else if(ready&&!typing())draw(true)});
addEventListener('beforeunload',e=>{if(unsaved.size)e.preventDefault()});
document.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target,b=f.querySelector('button.go'),v=Object.fromEntries([...new FormData(f)].map(([k,x])=>[k,x.trim()]));
  if(!validate(f))return;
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
      ready=true;problem=null;cvFile=null;where='';await loadDrafts();if(location.hash&&location.hash!==at)location.hash=at;else draw();auto();
      if(f.id==='unlock')store.pull().catch(()=>{});else toast('Connected');
    }else if(f.id==='details'){await store.change('Update my details',d=>{d.details={...d.details,...v}});sent(f);where='';location.hash='#more';toast('Details saved')}
    else if(f.id==='settings'){
      const words=x=>(x||'').split(',').map(s=>s.trim()).filter(Boolean),boxes=[...f.querySelectorAll('[name=cc]')],off=boxes.filter(x=>!x.checked).map(x=>x.value);
      if(boxes.length&&off.length===boxes.length){toast('Choose at least one country.');return}
      await change('Change the settings',s=>Object.assign(s,{titles:words(v.titles),skip:words(v.skip),maxAge:+v.maxAge,least:+v.least,goal:Math.min(70,Math.max(1,+v.goal||D.DEFAULTS.goal)),follow:+v.follow,auto:f.elements.auto.checked},boxes.length?{off}:{},f.elements.know?{know:[...f.querySelectorAll('[name=know]:checked')].map(x=>x.value)}:{}));
      sent(f);where='';location.hash='#more';toast('Settings saved','Search now',acts.search);
    }else if(f.id==='rate'){
      if(!v.text){toast('Paste the text of the posting first.');return}
      await edit(byId[f.dataset.id],'',m=>{m.snap.text=v.text.slice(0,20000)});sent(f);f.reset();await store.searchNow();toast('Searching. The match appears in a few minutes.');
    }else if(f.id==='add'){
      const id='my:'+crypto.randomUUID(),text=(v.text||'').slice(0,20000);delete v.text;
      const j={id,key:id,mine:{},...v,region:'',verdict:'',score:0,skills:[],reasons:[]};
      await edit(j,'Added by you',m=>{m.stage='Interested';m.at=new Date().toISOString();if(text)m.snap.text=text});sent(f);where='';location.hash='#job/'+encodeURIComponent(id);
      if(text)await store.searchNow().then(()=>toast('Added. The match appears in a few minutes.'),()=>{});
    }
  },b);
});
addEventListener('hashchange',()=>{run(flush);draw()});
// Starts a search when the last one is old. It never shows an error: the next look for changes tries again.
let tried=0;
function auto(){
  const old=()=>D.due(state(),store.data.ask,settings());if(!ready||document.hidden||Date.now()-tried<6e5||!old())return;
  tried=Date.now();const when=ago(state().at);store.searchNow(old).then(started=>started&&toast(`The last search was ${when}, so a new one has started.`),()=>{});
}
store.on(({error,changed})=>{const was=problem?.message;problem=error||null;if(error?.code!=='offline'&&error)console.warn(error.message);if(ready&&!typing()&&(changed||was!==problem?.message))draw(true);if(!error){auto();if(unsaved.size||[...drafts.values()].some(x=>x.field&&!x.sent))run(flush)}});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
run(async()=>{gate=await store.status();ready=gate==='open';if(ready)await loadDrafts();draw();if(ready)store.pull().catch(()=>{})});
