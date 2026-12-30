// Turns the search results and your own changes into what the screens show. No page access here, so it can be tested alone.
export const DAY=864e5,LANE=['Interested','Applied','Interview','Offer'],OUT=['Rejected','Not interested'];
export const MATCH={Yes:'Strong match',Maybe:'Partial match',Check:'Check first'};
export const DEFAULTS={maxAge:30,least:50,goal:10,follow:10,auto:true},STALE=3; // hours
// GitHub often starts its planned searches hours late, so the app starts one when it is open and the last is old.
// The last request counts too: a search that fails is not asked for again and again.
export const due=(state,ask,settings,now=Date.now())=>{const at=Date.parse(state?.at);return settings?.auto!==false&&at>0&&now-Math.max(at,Date.parse(ask?.at)||0)>STALE*36e5};
export const plural=(n,w,s='s')=>n+' '+w+(n===1?'':s);
export const localDay=(t=Date.now())=>new Date(t).toLocaleDateString('sv');
// Asked thousands of times for one screen, so the day is worked out once a minute
let minute,today;const dayStart=now=>{const m=Math.floor(now/6e4);if(m!==minute){minute=m;today=Date.parse(localDay(now))}return today};
export const daysSince=(d,now=Date.now())=>d?Math.max(0,Math.round((dayStart(now)-Date.parse(d.length>10?localDay(Date.parse(d)):d))/DAY)):null;
export const days=n=>n===0?'today':n===1?'yesterday':n<14?n+' days ago':n<60?Math.round(n/7)+' weeks ago':Math.round(n/30)+' months ago';
let names;try{names=new Intl.DisplayNames(['en'],{type:'region'})}catch{}
export const country=c=>{try{return names?.of(c.toUpperCase())||c.toUpperCase()}catch{return c.toUpperCase()}};
const firm=c=>(c||'').trim().toLowerCase();

/* ---------- places and dates in few words ---------- */
// Job sites write the same place in many ways ("Köln, DE", "Gdańsk, Pomeranian Voivodeship, PL"), so cards show town and country.
const LANDS=new Set(['uk','u.k.','great britain','uae','deutschland','sverige','polska','italia','españa','österreich','schweiz','danmark','norge','suomi','czech republic','the netherlands','holland']);
export function place(j){
  const cc=[...new Set(j.cc)].filter(c=>c.length===2),raw=(j.location||'').trim();
  if(cc.length!==1)return raw&&!(cc.length>3&&raw.includes(';'))?raw:(cc.length>3?cc.length+' countries':cc.map(country).join(', '));
  const land=country(cc[0]),parts=raw.split(/[,;|(]|\s+[-–]\s*|\s*[-–]\s+/).map(x=>x.replace(/\)/g,'').trim()).filter(x=>x&&x.toLowerCase()!==cc[0]&&x.toLowerCase()!==land.toLowerCase()&&!LANDS.has(x.toLowerCase()));
  // a part with numbers is a street or a post code, so another part is the better name
  let town=(parts.find(x=>!/\d/.test(x))||(parts[0]||'').replace(/\S*\d\S*/g,'')).replace(/\s+(HQ|Headquarters)$/i,'').trim();
  if(town.length>3&&town===town.toUpperCase())town=town.toLowerCase().replace(/(^|[\s-])\p{L}/gu,x=>x.toUpperCase());
  return town?town+', '+land:land;
}
// An interview or answer date, in the time of this device
export function when(at,now=Date.now()){
  const t=Date.parse(at||'');if(!at||isNaN(t))return null;
  const d=new Date(t),n=Math.round((Date.parse(localDay(t))-Date.parse(localDay(now)))/DAY);
  return{n,past:t<now,text:(n===0?'Today':n===1?'Tomorrow':n===-1?'Yesterday':d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'}))+', '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})};
}

/* ---------- jobs: search results plus your statuses ---------- */
export function build(state,mine){
  const s=state||{},own=mine?.jobs||{},labels=s.labels||{},block=new Set((mine?.settings?.block||[]).map(firm)),byId={},used=new Set;
  const add=(id,key,r,open)=>{
    const m=own[key]||{},l=labels[id]||{},j={...r,id,key,open,mine:m,stage:m.stage??l.stage??'',at:(m.stage!=null?m.at:l.at)||''};
    for(const k of['skills','reasons','gaps','flags','cc'])if(!Array.isArray(j[k]))j[k]=[];
    if(!j.stage&&block.has(firm(j.company)))return;
    byId[id]=byId[key]=j;return j;
  };
  const jobs=[];
  for(const[id,r]of Object.entries(s.matches||{})){
    const key=own[id]?id:(r.was||[]).find(w=>own[w])||id;   // the same job may now be listed under another id
    if(used.has(key))continue;used.add(key);const j=add(id,key,r,true);if(j)jobs.push(j);
  }
  for(const[id,m]of Object.entries(own))if(!used.has(id)&&m?.snap){const j=add(id,id,{verdict:'',score:0,region:'',...m.snap,...s.added?.[id]},id.startsWith('my:'));if(j)jobs.push(j)}
  return{jobs,byId};
}
export const newest=jobs=>jobs.reduce((d,j)=>j.first>d?j.first:d,'');
export const isNew=(j,now)=>j.open&&!j.stage&&daysSince(j.first,now)!=null&&daysSince(j.first,now)<=1&&(daysSince(j.posted,now)??0)<=7;

/* ---------- signs: what a posting tells you, each with its meaning ---------- */
const yrs=n=>plural(+n,'year');
export function visaSign(j){
  const v=j.v??(j.region==='Egypt'?'free':/no sponsor/i.test(j.visa||'')?'no':/mentioned|sponsors/i.test(j.visa||'')?'yes':''),q=j.quotes||{},uk=j.cc.includes('gb');
  return{
    free:{tone:'good',short:'No visa needed',text:'The job is in Egypt.'},
    yes:{tone:'good',short:'Visa help offered',text:'The posting says that the employer helps with a visa.',quote:q.visa},
    list:{tone:'good',short:'Licensed visa sponsor',text:'The employer is on this country’s public list of licensed sponsors, according to freehire.me. It can sponsor you, but ask whether it will for this job.'},
    move:{tone:'good',short:'Relocation help',text:'The posting offers help with moving. It does not mention a visa, so ask.',quote:q.visa},
    no:{tone:'bad',short:'No visa sponsorship',text:'The posting says that the employer does not sponsor visas. Skip it unless you find out otherwise.',quote:q.nosponsor},
    permit:{tone:'bad',short:'Work permit asked for',text:'The posting asks for people who may already work in that country. Ask before you spend time on it.',quote:q.permit}
  }[v]||(uk?{tone:'warn',short:'No UK licence found',text:'In the UK only licensed employers can sponsor a visa. This one was not found on the public list. If a recruiter posted the job, ask who the employer is.'}:{tone:'info',short:'Visa not stated',text:'The posting says nothing about visas. Send the visa question before or right after you apply.'});
}
export function signs(j,now){
  const out=[],push=(id,tone,short,text,quote)=>out.push({id,tone,short,text,quote}),q=j.quotes||{},age=daysSince(j.posted,now);
  if(age!=null)push('age',age<=7?'good':age<=30?'info':'warn',(age<=1?'Posted ':'')+days(age),age<=7?'Fresh posting. Apply soon.':age<=30?'Still recent.':'Older posting. Check on the employer’s site that it is still open before you write a letter.');
  const v=visaSign(j);push('visa',v.tone,v.short,v.text,v.quote);
  if(j.flags.includes('clearance'))push('clearance','bad','Security clearance','Clearance is often limited to citizens or long-term residents. Read this part of the posting first.',q.clearance);
  if(j.flags.includes('nationals'))push('nationals','bad','Citizenship rule','The posting limits who can apply by citizenship.',q.nationals);
  const lang=j.unmet??(j.languages&&/not in your profile/.test(j.reasons.join())?[j.languages.split(',')[0].replace(/ \(.*/,'')]:[]);
  if(lang.length)push('lang','warn','Needs '+lang.join(', '),j.written&&j.written!=='English'?'The posting is written in '+j.written+', so the job probably uses it every day.':'The posting asks for this language at working level.');
  else push('lang','good',j.written&&j.written!=='English'?j.written:'English','No language beyond the ones in your details was found.');
  if(j.years!=null){const more=/you have ([\d.]+)/.exec(j.reasons.join())?.[1],d=more?j.years-more:0;push('years',d<=.5?'good':d<=1.5?'info':'warn','Asks '+yrs(j.years),more?'You have '+(+more)+'.'+(d>.5&&d<=1.5?' A gap of about a year is normal. Apply.':d>1.5?' That is a clear gap. Apply only if the rest fits very well.':''):'')}
  else push('years','info','Years not stated','The posting does not say how much experience it wants.');
  if(j.contract)push('contract','warn','Contract work','Limited-time work. A visa is less likely than with a permanent job.');
  if(j.mode)push('mode','info',{remote:'Remote',hybrid:'Hybrid',onsite:'On site'}[j.mode]||j.mode,{remote:'Ask from which countries you may work.',hybrid:'Partly at home, partly at the office.',onsite:'At the employer’s office.'}[j.mode]||'');
  if(j.salary)push('salary','info',j.salary,'Salary, as written in the posting or the job site.');
  if(j.again>=4)push('again','warn','Posted '+j.again+' times','The same job keeps coming back. It may be hard to fill, or a standing advert.');
  if(j.thin)push('thin','info','Short text','Only part of the posting was available, so the match is less certain. Open the posting.');
  if(j.open&&j.seen&&!j.id.startsWith('my:')){const n=daysSince(j.seen,now);n>14?push('seen','warn','Not seen open for '+(n<60?Math.round(n/7)+' weeks':Math.round(n/30)+' months'),'The job site has not shown it for over two weeks, so it may have closed. Open the posting before you write a letter.'):push('seen','info','Seen open '+days(n),'The last time that the job site was found to still show it.')}
  return out;
}
// The few signs that fit on a card, most important first
export const cardSigns=(j,now)=>{const s=signs(j,now),pick=id=>s.find(x=>x.id===id),l=pick('lang');return[pick('age'),pick('seen')?.tone==='warn'?pick('seen'):null,pick('visa'),pick('clearance'),pick('nationals'),l?.tone==='warn'?l:null,pick('contract'),j.mode==='remote'?pick('mode'):null].filter(Boolean).slice(0,5)};
// Why the match is what it is: [part, points, most, words]
export function why(j){
  if(!j.parts)return[];const[a,b,c]=j.parts,have=j.skills.length,miss=j.gaps.length;
  return[['Skills',a,60,have?`It names ${plural(have,'skill')} that you have${miss?', and '+miss+' that you do not':''}.`:'It names none of your skills.'],
    ['Experience',b,25,j.years==null?'Years not stated.':'It asks for '+yrs(j.years)+'.'],['Job title',c,15,j.kind?j.kind+'.':'']];
}

/* ---------- sorting and filtering ---------- */
const GROUP={Yes:0,Maybe:1,Check:2,'':1};
export const chance=(j,now)=>{const v=visaSign(j),age=daysSince(j.posted,now)??30;return j.score+({good:8,info:0,warn:-6,bad:-15}[v.tone])-Math.min(20,Math.max(0,age-3)*.6)-(j.contract?8:0)-(j.thin?4:0)};
export const SORTS={
  chance:['Best chance',(a,b,c)=>GROUP[a.verdict]-GROUP[b.verdict]||c.get(b)-c.get(a)],
  match:['Highest match',(a,b)=>b.score-a.score||(b.posted||'').localeCompare(a.posted||'')],
  opened:['Newest posting',(a,b)=>(b.posted||'').localeCompare(a.posted||'')||b.score-a.score],
  found:['Newest found',(a,b)=>(b.first||'').localeCompare(a.first||'')||(b.posted||'').localeCompare(a.posted||'')||b.score-a.score]
};
export const sorted=(list,how,now)=>{const s=SORTS[how]||SORTS.chance,c=s===SORTS.chance&&new Map(list.map(j=>[j,chance(j,now)]));return list.slice().sort((a,b)=>s[1](a,b,c)||(a.id<b.id?-1:1))};
export const NOFILTER={q:'',match:'',where:'',kind:'',stage:'open',age:'',site:'',least:'',strong:false,fresh:false,week:false,visa:false,english:false,remote:false};
export const QUICK=[['strong','Strong match'],['fresh','New'],['week','Posted this week'],['visa','Visa help'],['english','English is enough'],['remote','Remote']];
export function matches(j,f,now){
  const age=daysSince(j.posted,now);
  if(f.stage==='open'?OUT.includes(j.stage)||!j.open&&!j.stage:f.stage==='none'?j.stage||!j.open:f.stage&&f.stage!=='all'&&j.stage!==f.stage)return false;
  if(f.match&&j.verdict!==f.match||f.strong&&j.verdict!=='Yes'||f.kind&&j.kind!==f.kind||f.site&&j.site!==f.site||f.least&&j.score<+f.least)return false;
  if(f.where&&(f.where.length===2?!j.cc.includes(f.where):j.region!==f.where))return false;
  if(f.age&&(age==null||age>+f.age)||f.week&&(age==null||age>7)||f.fresh&&!isNew(j,now))return false;
  if(f.visa&&visaSign(j).tone!=='good'||f.english&&signs(j,now).find(x=>x.id==='lang').tone!=='good'||f.remote&&j.mode!=='remote')return false;
  const q=f.q.trim().toLowerCase();if(!q)return true;
  const text=[j.title,j.company,j.location,j.kind,j.site,...j.cc.map(country),...j.skills,...j.gaps,...(j.also||[]).map(a=>a[1])].join(' ').toLowerCase();
  return q.split(/\s+/).every(w=>text.includes(w));
}
export const active=f=>Object.keys(NOFILTER).filter(k=>k!=='q'&&f[k]!==NOFILTER[k]);

/* ---------- today, your board, and how the search is going ---------- */
// The next date first, then jobs without a date, then dates that have passed
const soonest=now=>(a,b)=>{const k=j=>{const w=when(j.mine.when,now);return!w?1:w.past?2:0};return k(a)-k(b)||(a.mine.when||'').localeCompare(b.mine.when||'')||(a.at||'').localeCompare(b.at||'')};
export function board(jobs,now=Date.now()){
  const of=s=>jobs.filter(j=>j.stage===s),by=(a,b)=>(a.at||'').localeCompare(b.at||'');
  return{Interested:sorted(of('Interested'),'chance',now).sort((a,b)=>b.open-a.open),Applied:of('Applied').sort(by),Interview:of('Interview').sort(soonest(now)),Offer:of('Offer').sort(soonest(now))};
}
// What to do next with a job on the board: [words, tone]
export function next(j,follow,now=Date.now()){
  const w=when(j.mine.when,now);
  if(j.stage==='Interested')return j.open?['Apply next','info']:['The posting has closed','warn'];
  if(j.stage==='Applied'){const left=Math.ceil(follow-(now-Date.parse(j.at))/DAY),sent='Sent '+days(daysSince(appliedOn(j),now))+'. ';return!j.at?['Applied','info']:left<=0?[sent+'Follow up now','warn']:[sent+'Follow up in '+plural(left,'day'),'info']}
  if(j.stage==='Interview')return!w?['Add the date','warn']:w.past?[w.text+'. Write down how it went','warn']:[w.text,'good'];
  if(j.stage==='Offer')return!w?['Add the date to answer by','warn']:['Answer by '+w.text.replace(/^T/,'t').replace(/^Y/,'y'),w.past||w.n<3?'warn':'good'];
  return['','info'];
}
export function lists(jobs,follow,now=Date.now()){
  const by=(a,b)=>(a.at||'').localeCompare(b.at||''),strong=sorted(jobs.filter(j=>!j.stage&&j.open&&j.verdict==='Yes'),'chance',now);
  return{talk:jobs.filter(j=>j.stage==='Interview'||j.stage==='Offer').sort(soonest(now)),chase:jobs.filter(j=>j.stage==='Applied'&&j.at&&now-Date.parse(j.at)>=follow*DAY).sort(by),
    apply:board(jobs,now).Interested,fresh:strong.filter(j=>isNew(j,now)),look:strong.filter(j=>!isNew(j,now))};
}
const reached=j=>{const seen=new Set([j.stage,...(j.mine.log||[]).map(x=>x.what)]),top=Math.max(...LANE.map((s,i)=>seen.has(s)?i:-1));return j.stage==='Rejected'?Math.max(top,1):top};
export const appliedOn=j=>(j.mine.log||[]).find(x=>x.what==='Applied')?.at||(reached(j)>=1?j.at:'')||'';
export const monday=t=>{const d=new Date(t);d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d.getTime()};
export function progress(jobs,now=Date.now()){
  const sent=jobs.filter(j=>reached(j)>=1),talks=sent.filter(j=>reached(j)>=2),offers=sent.filter(j=>reached(j)>=3),weeks=[];
  for(let i=7,m=monday(now);i>=0;i--){const d=new Date(m);d.setDate(d.getDate()-7*i);const e=new Date(d);e.setDate(e.getDate()+7);weeks.push({from:localDay(d),n:sent.filter(j=>{const t=Date.parse(appliedOn(j));return t>=d&&t<e}).length})}
  const where={};for(const j of sent){const c=j.cc[0]?country(j.cc[0]):j.region||'Unknown',w=where[c]||={sent:0,talks:0};w.sent++;if(talks.includes(j))w.talks++}
  return{sent:sent.length,talks:talks.length,offers:offers.length,rejected:jobs.filter(j=>j.stage==='Rejected').length,waiting:jobs.filter(j=>j.stage==='Applied').length,week:weeks[7].n,weeks,where:Object.entries(where).sort((a,b)=>b[1].sent-a[1].sent),blocked:sent.filter(j=>visaSign(j).tone==='bad').length};
}
export function advice(p,l,goal){
  const out=[];
  if(l.talk.length)out.push(['Prepare for your '+(l.talk.length===1?'interview':l.talk.length+' interviews')+'.','#practice','Interview practice']);
  if(l.chase.length)out.push([plural(l.chase.length,'application')+' had no change for a while. Write a short follow-up.','#today','Open Today']);
  if(p.sent>=20&&!p.talks)out.push(['No interview after '+p.sent+' applications. Change something before you send more: choose strong matches with visa help, and write your own reason in each letter. Then have your CV reviewed.','#jobs','Choose better jobs']);
  else if(p.talks>=4&&!p.offers)out.push(['You get interviews, so your CV works. Spend this week’s time on practising answers.','#practice','Interview practice']);
  if(p.sent>=5&&p.blocked/p.sent>.25)out.push([p.blocked+' of your '+p.sent+' applications went to jobs that rule out visa sponsorship. Use the “Visa help” filter.','#jobs','Find jobs']);
  if(p.week<goal)out.push([p.week?plural(goal-p.week,'more application')+' to reach this week’s goal.':'Nothing sent yet this week. Start with one job.','#today','Open Today']);else out.push(['You reached this week’s goal.','','']);
  if(p.sent&&p.sent<20)out.push(['It is too early to judge your results. Look at them again after about 20 applications.','','']);
  return out;
}
export function market(jobs){
  const list=jobs.filter(j=>j.open&&j.parts&&j.verdict!=='Check'&&!j.id.startsWith('my:')),count=k=>{const n={};for(const j of list)for(const s of j[k])n[s]=(n[s]||0)+1;return Object.entries(n).sort((a,b)=>b[1]-a[1])};
  const where={};for(const j of jobs)if(j.open&&j.verdict==='Yes')for(const c of j.cc.slice(0,1)){const w=where[c]||={n:0,visa:0};w.n++;if(visaSign(j).tone==='good')w.visa++}
  return{n:list.length,have:count('skills'),miss:count('gaps'),where:Object.entries(where).sort((a,b)=>b[1].n-a[1].n)};
}
