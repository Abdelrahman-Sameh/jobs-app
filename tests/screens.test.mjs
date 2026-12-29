// The screens: sorting, filters, explanations, settings, progress and alerts.
// Run: node tests/screens.test.mjs FOLDER_WITH_state.json_AND_profile.json [folder for screenshots]
import{run,until,wait}from'./browser.mjs';
await run(process.argv[2],process.argv[3],async({gh,ok,device,cmd,connect,mine})=>{
  const S=gh.read('state.json'),ids=Object.keys(S.matches),ago=n=>new Date(Date.now()-n*864e5).toISOString(),jobs={},snap=i=>({...S.matches[ids[i]]});
  // some history, so that the progress page has something to show
  [[1,'Applied',3],[2,'Applied',1],[3,'Applied',12],[4,'Rejected',9],[5,'Interview',2],[6,'Applied',16],[7,'Interested',1]].forEach(([i,stage,n])=>{jobs[ids[i]]={stage,at:ago(n),snap:snap(i),log:stage==='Interested'?[]:[{at:ago(n+(stage==='Applied'?0:6)),what:'Applied'},...(stage==='Applied'?[]:[{at:ago(n),what:stage}])]}});
  gh.add('app/mine.json',JSON.stringify({v:1,jobs,details:{german:'None'}}));
  S.push='BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';S.targets||={Europe:'at be bg hr cy cz dk ee fi fr de gr hu is ie it lv li lt lu mt nl no pl pt ro sk si es se ch gb rs ba me mk al md ua mc ad sm'.split(' '),Gulf:['ae','sa','qa','kw','bh','om'],Egypt:['eg']};gh.add('state.json',JSON.stringify(S));
  const pc=await device('PC',1200,860,false),ph=await device('iPhone',390,844,true);await pc.dark(false);await ph.dark(false);
  await Promise.all([pc,ph].map(async d=>{await d.see('Connect this device');await connect(d,'test-key');await d.see('Interviews and offers')}));
  const text=(d,q)=>d.js(`document.querySelector(${JSON.stringify(q)})?.innerText||''`),n=async d=>+(await text(d,'#results p')).split(' ')[0],list=(d,q)=>d.js(`[...document.querySelectorAll(${JSON.stringify(q)})].map(x=>x.innerText)`);
  await ph.shot('01-today');await pc.shot('02-today-pc');for(const d of[ph,pc])ok('one tile is marked as the next thing to do, and no label is cut off',await d.js(`(()=>{const t=[...document.querySelectorAll('.tiles a')];return t.length===4&&t.filter(x=>x.className==='next').length===1&&t[0].innerText.includes('Start here')&&t.every(x=>x.scrollWidth<=x.clientWidth)})()`));ok('today shows the weekly goal',(await text(ph,'.meter')).includes('of 10'));
  // the list
  await ph.go('jobs');await pc.go('jobs');const all=await n(ph);ok('all open jobs are listed',all>=ids.length-1&&all<=ids.length,all+' of '+ids.length);await ph.shot('03-jobs');await pc.shot('04-jobs-pc');
  const menu=d=>d.js(`(()=>{const x=[...document.querySelectorAll('nav a')].map(a=>a.getBoundingClientRect()),i=document.querySelector('nav .i').getBoundingClientRect(),h=document.querySelector('main h1').getBoundingClientRect();return{left:Math.round(i.left-h.left),end:Math.round(x[4].right),wide:document.documentElement.clientWidth,bottom:Math.round(innerHeight-x[0].bottom),top:Math.round(x[0].top)}})()`);
  let m=await menu(pc);ok('PC: the menu is at the top and starts where the page starts',m.top===0&&Math.abs(m.left)<=1&&m.end<m.wide*.7,JSON.stringify(m));m=await menu(ph);ok('iPhone: the menu fills the bottom',m.bottom<=1&&m.end>=m.wide-1,JSON.stringify(m));
  const shown=d=>d.js(`[...document.querySelectorAll('#results .plate')].map(b=>b.dataset.why)`),of=k=>async d=>(await shown(d)).map(i=>S.matches[i]?.[k]??'');
  await ph.fill('[data-sort]','opened');let v=await of('posted')(ph);ok('sorts by newest posting',v.length===30&&v.every((x,i)=>!i||v[i-1]>=x),v.slice(0,5));
  await ph.fill('[data-sort]','match');v=await of('score')(ph);ok('sorts by highest match',v.every((x,i)=>!i||v[i-1]>=x),v.slice(0,5));
  await ph.click('[data-act=longer]');ok('shows more',(await shown(ph)).length===90);
  await ph.click('Strong match');ok('quick filter: strong',await n(ph)<all&&(await of('verdict')(ph)).every(x=>x==='Yes'));
  await ph.click('[data-act=panel]');await ph.fill('[data-f=where]','de');v=await of('cc')(ph);ok('filter: country',v.length>0&&v.every(c=>c.includes('de')),v[0]);ok('the button counts the filters',(await text(ph,'#more-filters'))==='Filters (1)');ok('the filters are named',/Only: Germany, Strong match|Only: Strong match, Germany/.test(await text(ph,'.on.small')),await text(ph,'.on.small'));await ph.shot('05-filters');
  await ph.go('today');await ph.go('jobs');ok('remembers sorting and filters',await ph.js(`document.querySelector('[data-sort]').value==='match'&&document.querySelector('[data-f=where]').value==='de'`)&&await n(ph)<all);
  await ph.fill('#q','zzzz qqqq');ok('says when nothing fits',await ph.see('No job fits all of these filters'));await ph.click('Clear the filters');await until(async()=>await n(ph)===all,'cleared');ok('clears the filters',true);
  await pc.fill('#q','qnx');ok('searches skills',await n(pc)>0&&await n(pc)<all);await pc.fill('#q','');
  // what the match and signs mean
  const strong=ids.find(i=>S.matches[i].verdict==='Yes'&&S.matches[i].parts&&S.matches[i].gaps?.length&&!jobs[i]),q=ids.find(i=>S.matches[i].quotes&&Object.keys(S.matches[i].quotes).length&&!jobs[i]);
  await ph.fill('#q',S.matches[strong].title);await ph.js(`document.querySelector('[data-why="${strong}"]')?.click()`);ok('tapping the number explains it',await ph.see('Skills you do not have')&&/Skills[^]*of 60[^]*Experience[^]*of 25[^]*Job title[^]*of 15/.test(await text(ph,'dialog')));await wait(250);await ph.shot('06-why');
  const p=S.matches[strong].parts;ok('the parts add up to the match',Math.abs(p[0]+p[1]+p[2]-S.matches[strong].score)<=1,p+' '+S.matches[strong].score);
  await ph.key('Escape');await until(()=>ph.js(`!document.querySelector('dialog').open`),'closed');ok('Esc closes it',true);await ph.fill('#q','');
  await ph.go('job/'+encodeURIComponent(q));ok('quotes the posting',(await text(ph,'.mean q')).length>10);await ph.shot('07-check');
  await ph.go('job/'+encodeURIComponent(strong));await ph.see('Apply in 4 steps');await ph.shot('08-job');ok('a new job shows each choice once, and "Rejected" only after applying',await ph.js(`(()=>{const n=s=>[...document.querySelectorAll('main [data-stage="'+s+'"]')].filter(b=>b.getClientRects().length).length;return[n('Interested'),n('Not interested'),n('Rejected')].join()})()`)==='2,1,0');await pc.go('job/'+encodeURIComponent(strong));await pc.see('Messages to copy');await pc.shot('09-job-pc');
  await pc.js(`[...document.querySelectorAll('summary')].find(x=>x.textContent.includes('Follow up')).click()`);ok('messages are ready to copy',/Hello, I applied for/.test(await pc.js(`document.querySelector('details[open] blockquote').innerText`)));
  for(const x of['wide','undefined','NaN','null'].slice(1))for(const d of[ph,pc])ok('no “'+x+'” on the job page',!(await d.js('document.body.innerText')).includes(x));
  await pc.pull();ok('an update does not close what you opened',await pc.js(`document.querySelectorAll('details[open]').length===1`));
  {const m=mine();m.jobs[strong]={notes:'from the phone',stage:'',at:ago(0)};gh.add('app/mine.json',JSON.stringify(m));await pc.pull();ok('also when something changed',await pc.js(`document.querySelectorAll('details[open]').length===1&&document.querySelector('[data-save=notes]').value==='from the phone'`))}
  await ph.pull();
  // applying counts towards the goal
  await ph.js(`document.querySelector('.lane [data-stage=Applied]').click()`);ok('applying counts towards the goal',await ph.see('of 10 this week'));await until(()=>mine().jobs[strong]?.stage==='Applied','applied');
  await ph.js(`document.querySelector('.lane [data-stage=Interview]').click()`);ok('an interview offers practice',await ph.see('Get ready for the interview'));await ph.click('Interview practice');ok('practice starts with this posting',await ph.see('Not named in this posting'));await ph.js(`document.querySelector('main details').open=true`);await ph.shot('10-practice');
  // hiding a company
  const other=ids.find(i=>S.matches[i].company&&!jobs[i]&&i!==strong),name=S.matches[other].company;
  await pc.go('job/'+encodeURIComponent(other));await pc.click('[data-act=block]');await until(()=>mine().settings?.block?.[0]===name,'blocked');await pc.see('Hidden: ');ok('hides a company',!(await pc.js(`!!document.querySelector('[data-why="${other}"]')`)));await pc.click('Undo');await until(()=>!mine().settings.block.length,'shown again');ok('and shows it again',true);
  // settings
  await ph.go('settings');await ph.see('What to search for');await ph.shot('11-settings');await ph.fill('[name=titles]','telematics engineer, , safety engineer');await ph.fill('[name=maxAge]','30');await ph.fill('[name=goal]','5');await ph.js(`document.querySelector('[name=know][value=Yocto]').click()`);await ph.js(`document.querySelector('[data-none=Gulf]').click()`);await ph.click('Save the settings');
  const g=await until(()=>mine().settings?.titles&&mine().settings,'settings');ok('settings are saved for the search',g.titles.join()==='telematics engineer,safety engineer'&&g.maxAge===30&&g.goal===5&&g.off.slice().sort().join()===S.targets.Gulf.slice().sort().join()&&g.know.join()==='Yocto',JSON.stringify(g));
  await pc.pull();await pc.go('today');ok('the other device uses the new goal',(await text(pc,'.meter')).includes('of 5'));
  await ph.go('settings');ok('settings come back',await ph.js(`document.querySelector('[name=titles]').value==='telematics engineer, safety engineer'&&!document.querySelector('[data-region=Gulf]').checked`));
  await ph.js(`document.querySelectorAll('[name=cc]').forEach(x=>x.checked=false)`);await ph.click('Save the settings');ok('needs at least one country',await ph.see('Choose at least one country'));
  // a job with its text asks for a search, so that it gets a match
  await pc.go('add');await pc.fill('[name=title]','Security Engineer');await pc.fill('[name=company]','Found it');await pc.fill('[name=text]','We need C++ and secure boot.');await pc.click('Add the job');await until(()=>gh.files['app/search-now.json'],'search');const own=Object.entries(mine().jobs).find(([k])=>k.startsWith('my:'));ok('an added job keeps its text for the search',own[1].snap.text.includes('secure boot')&&own[1].stage==='Interested');ok('and says that the match comes later',await pc.see('The match appears after the next search'));
  // a job without its text says so, and can get it later
  await pc.go('add');await pc.fill('[name=title]','Bare job');await pc.fill('[name=company]','No text');await pc.click('Add the job');await pc.see('Get the match');const bare=Object.entries(mine().jobs).find(([k,j])=>k.startsWith('my:')&&!j.snap.text)[0];
  await pc.js(`document.querySelector('.tags').click()`);ok('explains a job without a match',await pc.see('No match yet')&&!/undefined/.test(await text(pc,'dialog')));await pc.key('Escape');delete gh.files['app/search-now.json'];
  await pc.fill('#rate textarea','Secure boot and C++');await pc.click('Get the match');await until(()=>gh.files['app/search-now.json'],'search');ok('its text can be added later',mine().jobs[bare].snap.text==='Secure boot and C++');
  // progress and the pages under More
  await ph.go('progress');await ph.see('Your road so far');ok('progress counts',(await list(ph,'.road b')).join()==='7,2,0',await list(ph,'.road b'));await ph.shot('12-progress');await ph.js(`document.querySelectorAll('h2')[2]?.scrollIntoView()`);await ph.shot('13-market');await pc.go('progress');await pc.see('Your road so far');await pc.shot('14-progress-pc');
  await pc.js(`document.querySelector('[data-land]').click()`);await wait(200);ok('a country opens its strong jobs',await pc.js(`location.hash==='#jobs'`)&&(await of('verdict')(pc)).every(x=>x==='Yes'));
  for(const[h,t,f]of[['signs','What everything means','15-signs'],['report','Search report','16-report'],['sites','Other job sites','17-sites'],['device','This device','18-device'],['details','My details','19-details'],['more','More','20-more']]){await ph.go(h);await ph.see(t);await ph.shot(f)}
  await ph.go('sites');await ph.fill('#site-cc','de');ok('ready searches follow the country',(await ph.js(`document.querySelector('#site-list').innerHTML`)).includes('stepstone.de'));
  // alerts: the phone saves its address, and the real service worker shows what arrives
  await pc.go('alerts');await pc.see('Turn on alerts');await pc.shot('21-alerts');
  await pc.js(`{const sub={endpoint:'https://fcm.googleapis.com/x',toJSON:()=>({endpoint:'https://fcm.googleapis.com/x',keys:{p256dh:'P',auth:'A'}}),unsubscribe:async()=>{window.__sub=null}},reg={pushManager:{subscribe:async o=>{window.__opt=[o.userVisibleOnly,o.applicationServerKey.length];return window.__sub=sub},getSubscription:async()=>window.__sub||null}};Notification.requestPermission=async()=>'granted';Object.defineProperty(navigator.serviceWorker,'ready',{get:()=>Promise.resolve(reg)});navigator.serviceWorker.getRegistration=async()=>reg}`);
  await pc.click('Turn on alerts');ok('alerts turn on',await pc.see('Alerts are on for this device'));const dev=Object.values(mine().push||{})[0];ok('the address is saved for the search',dev?.p256dh==='P'&&dev.auth==='A'&&dev.name==='PC'&&(await pc.js('window.__opt.join()'))==='true,65');
  await pc.click('Turn off alerts');await until(()=>!Object.keys(mine().push).length,'off');ok('alerts turn off',await pc.see('Turn on alerts'));
  await cmd('Browser.grantPermissions',{permissions:['notifications']}).catch(()=>{});
  const sw=await device('worker',800,600,false);await sw.js(`navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)`);await wait(400);
  const cached=await sw.js(`caches.open('jobs-app').then(c=>c.keys()).then(k=>k.map(r=>new URL(r.url).pathname).sort().join())`);ok('all files are kept for offline use',['/','/app.js','/data.js','/icon.png','/index.html','/manifest.json','/store.js','/style.css','/texts.js'].every(f=>cached.split(',').includes(f)),cached);
  await sw.reload();gh.off=true;await sw.reload();ok('opens without internet',await sw.see('Connect this device'));gh.off=false;
  // every page fits, and nothing unfinished shows, light and dark
  await ph.dark(true);await pc.dark(true);await ph.go('today');await ph.shot('22-dark');await ph.go('job/'+encodeURIComponent(strong));await ph.shot('23-dark-job');await pc.go('jobs');await pc.shot('24-dark-pc');
  for(const h of['today','look','mine','jobs','progress','more','settings','alerts','details','signs','practice','sites','report','device','add','connect','code','job/'+encodeURIComponent(strong),'job/'+encodeURIComponent(q),'job/x'])for(const d of[ph,pc]){await d.go(h);const w=await d.wide(),t=await d.js('document.body.innerText');if(w>0)ok('fits: '+h,false,w);if(/undefined|NaN|\[object|null/.test(t))ok('clean text: '+h,false,/.{30}(undefined|NaN|\[object|null).{20}/.exec(t)?.[0])}
  ok('all pages fit and read well',true);
  const small=await ph.js(`(()=>{const o=[];for(const h of document.querySelectorAll('main button,main .btn')){const r=h.getBoundingClientRect();if(r.width&&r.height<40)o.push(h.textContent.trim()+' '+Math.round(r.height))}return o.join()})()`);ok('buttons are big enough to tap',!small,small);
});
