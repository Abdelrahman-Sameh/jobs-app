// Connecting, syncing, the passcode and trouble, on two devices.
// Run: node tests/app.test.mjs FOLDER_WITH_state.json_AND_profile.json [folder for screenshots]
import{run,until,wait,CODE}from'./browser.mjs';
await run(process.argv[2],process.argv[3],async({gh,ok,device,connect,mine})=>{
  const pc=await device('PC',1200,860,false),ph=await device('iPhone',390,844,true);await pc.dark(false);await ph.dark(false);
  await ph.see('First add the app to your Home Screen');await ph.shot('a-connect');
  const stored=d=>d.js(`new Promise(r=>{const q=indexedDB.open('jobs-app');q.onsuccess=()=>{const s=q.result.transaction('kv').objectStore('kv'),k=s.getAllKeys(),v=s.getAll();v.onsuccess=()=>{q.result.close();r(k.result.join()+' '+v.result.map(x=>JSON.stringify(x,(n,y)=>y instanceof Uint8Array?new TextDecoder('latin1').decode(y):y)).join())}}})`);
  const setup=async(from,to,code=CODE)=>{await from.go('device');await from.click('Copy setup code');const t=await from.js('window.__clip');await to.go('code');await to.see('Use a setup code');await to.fill('[name=text]',t);await to.fill('[name=code]',code);await to.click('Connect');return t};
  await pc.shot('i-connect-pc');await connect(pc,'test-key','short');ok('refuses a short passcode',await pc.see('at least 8 characters'));
  await connect(pc,'test-key',CODE,'something else');ok('notices two different passcodes',await pc.see('not the same'));
  gh.priv=false;await connect(pc,'test-key');ok('refuses a public repository',await pc.see('That repository is public'));gh.priv=true;
  await connect(pc,'wrong');ok('explains a wrong key',await pc.see('did not accept the key'));
  await connect(pc,'test-key');await pc.see('Applications this week');
  const text=await setup(pc,ph,'wrong passcode');ok('a setup code needs the right passcode',await ph.see('Wrong passcode'));ok('a setup code does not show the key',!Buffer.from(text.slice(6),'base64').toString('latin1').includes('test-key'));await ph.shot('j-code');
  await ph.fill('[name=text]',text.slice(0,-30));await ph.click('Connect');ok('notices an incomplete setup code',await ph.see('not complete'));
  await setup(pc,ph);await ph.see('Applications this week');ok('one key connects both devices',gh.token==='test-key');await pc.go('today');
  const raw=await stored(ph);ok('the key and jobs are not readable on the device',raw.includes('f-state')&&!raw.includes('test-key')&&!raw.includes('matches')&&!/(^|,)lock[, ]/.test(raw),raw.slice(0,120));
  const S=gh.read('state.json'),yes=(await pc.sign()).split(',').map(Number);ok('new strong matches are counted',yes.length===4&&yes[3]<=Object.values(S.matches).filter(m=>m.verdict==='Yes').length,yes);
  await ph.shot('b-today');await pc.shot('c-today-pc');
  // one device changes, the other sees it
  const pick=async d=>{await d.go('look');return d.js(`document.querySelector('.look').dataset.id`)},choose=async(d,id,s)=>{await d.go('job/'+encodeURIComponent(id));await d.click(`[data-stage="${s}"]`)},first=await pick(ph);await pc.go('today');
  await choose(ph,first,'Interested');await ph.see('Marked');ok('saved on GitHub',mine().jobs[first].stage==='Interested');
  await pc.pull();ok('the other device sees it',await until(async()=>(await pc.sign()).startsWith('0,0,1,'),'pc counts'),await pc.sign());
  await ph.click('Undo');await until(()=>mine().jobs[first].stage==='','undo');await ph.go('today');ok('undo works',true);
  await until(async()=>(await ph.sign())===yes.join(),'counts back');
  // a stale answer from GitHub must not bring back the old version
  await choose(ph,first,'Interested');await until(()=>mine().jobs[first].stage==='Interested','saved');await ph.go('today');gh.stale=gh.before;await ph.pull();ok('ignores an outdated answer',(await ph.sign()).startsWith('0,0,1,'));
  // going back to an earlier value is a change like any other
  {const goal=n=>ph.js(`store.change('t',d=>{(d.settings||={}).goal=${n}})`),seen=()=>pc.js('store.data.mine.settings.goal');await goal(5);await pc.pull();const early=gh.blobs[gh.files['app/mine.json']];await goal(7);await pc.pull();await goal(5);await pc.pull();ok('the other device follows a change that is taken back',await seen()===5,await seen());
  await pc.js(`store.change('t',d=>{d.settings.goal=9})`);ok('and can still save',mine().settings.goal===9);
  gh.add('app/mine.json',early);await pc.pull();ok('a restored file waits a minute',await seen()===9);await pc.js('{const n=Date.now;Date.now=()=>n()+61000}');await pc.pull();ok('and is then used',await seen()===5);await ph.js('{const n=Date.now;Date.now=()=>n()+61000}');await ph.pull();await ph.js(`store.change('t',d=>{delete d.settings})`);await pc.pull()}
  // both save at the same time
  await pc.pull();const other=await pick(pc);await pc.go('job/'+encodeURIComponent(other));
  gh.beforePut=()=>{const m=mine();m.jobs.x={stage:'Applied',at:'2026-12-01T00:00:00Z',snap:{title:'Old application',company:'Acme',url:'https://example.com/x'}};gh.add('app/mine.json',JSON.stringify(m))};
  await pc.click('[data-stage="Not interested"]');await until(()=>mine().jobs[other]?.stage==='Not interested','clash saved');ok('a clash keeps both changes',mine().jobs.x&&mine().jobs[first].stage==='Interested');
  await pc.go('today');ok('old application asks for follow-up',(await pc.sign()).split(',')[1]==='1',await pc.sign());ok('and it is the first thing to do',await pc.see('Follow up with Acme'));
  await pc.go('job/x');ok('a closed posting keeps its record',await pc.see('This posting has closed'));await pc.click('I followed up');await until(()=>mine().jobs.x.log?.length,'chased');await pc.go('today');ok('following up clears it',(await pc.sign()).split(',')[1]==='0');
  // letters, notes, copying
  await ph.go('job/'+encodeURIComponent(first));await ph.see('Cover letter');await ph.shot('d-job');
  ok('letter uses the profile',await ph.js(`/Dear Hiring Team[^]*since December 2022[^]*brackets|own words/.test(document.getElementById('letter').value)`));
  await ph.fill('[data-save=notes]','Spoke to <b>Anna</b> & "Tom"');await until(()=>mine().jobs[first].notes,'notes saved');await ph.go('today');await ph.go('job/'+encodeURIComponent(first));
  ok('notes are kept as plain text',await ph.js(`document.querySelector('[data-save=notes]').value==='Spoke to <b>Anna</b> & "Tom"'`));
  await ph.click('Copy the letter');ok('warns about the part in brackets',await ph.see('Replace the part in [brackets]'));
  await ph.js(`document.querySelector('.lane [data-stage=Applied]').click()`);await until(()=>mine().jobs[first].stage==='Applied','applied');ok('status and notes stay together',mine().jobs[first].notes.includes('Anna'));await ph.click('[data-part=notes]');await ph.see('History');await ph.shot('e-applied');
  await ph.go('details');await ph.fill('[name=notice]','2 months');await ph.click('Save my details');await until(()=>mine().details.notice==='2 months','details');ok('details are saved',true);
  await pc.go('add');await pc.fill('[name=title]','Security <img src=x onerror=alert(1)>');await pc.fill('[name=company]','Found on LinkedIn');await pc.fill('[name=url]','https://example.com/job');await pc.click('Add the job');ok('adds your own job',await pc.see('Security <img src=x'));ok('no injected image',await pc.js(`!document.querySelector('main img')`));
    await ph.go('more');await ph.click('Search now');await until(()=>gh.files['app/search-now.json'],'search asked');ok('asks GitHub to search',await ph.see('Searching now')&&await ph.js(`document.querySelector('[data-act=search]').disabled`));await pc.pull();await pc.go('report');ok('the other device also shows that it is searching',await pc.see('Searching now'));
  {const s=gh.read('state.json');s.at=new Date(Date.now()+1000).toISOString();gh.add('state.json',JSON.stringify(s));await ph.pull();ok('and says when it has finished',await ph.see('Searched just now')&&await ph.js(`!document.querySelector('[data-act=search]').disabled`));const old=JSON.stringify({at:new Date(Date.now()-30*6e4).toISOString()});s.at=new Date(Date.now()-60*6e4).toISOString();gh.add('state.json',JSON.stringify(s));gh.add('app/search-now.json',old);await ph.pull();ok('and when it takes too long',await ph.see('has not finished'));s.at=new Date().toISOString();gh.add('state.json',JSON.stringify(s))}
  // trouble
  gh.down=true;await ph.go('today');await ph.pull();ok('works offline for reading',await ph.see('You can still read everything'));const before=gh.puts.length,free=await pick(ph);await choose(ph,free,'Interested');ok('says when a change is not saved',await ph.see('No connection to GitHub')&&gh.puts.length===before);ok('and offers to try again',await ph.see('Try again'));
  await ph.reload();ok('asks for the passcode after a restart',await ph.see('I forgot my passcode')&&await ph.js(`!document.querySelector('.hero,.lane')&&document.querySelector('nav').hidden`));await ph.shot('k-locked');
  await ph.fill('[name=code]','not this one');await ph.click('Open');ok('refuses a wrong passcode',await ph.see('Wrong passcode'));
  await ph.fill('[name=code]',CODE);await ph.js(`document.querySelector('[name=stay]').checked=true`);await ph.click('Open');ok('opens offline with the passcode',await ph.see('Not for me'));await ph.go('today');
  await ph.reload();ok('stays unlocked if you choose that',await ph.see('Applications this week'));gh.down=false;
  gh.token='new-key';await ph.pull();ok('explains an expired key',await ph.see('Enter a new key'));await ph.go('connect');await connect(ph,'new-key');ok('a new key repairs it',await ph.see('Applications this week'));
  await pc.pull();await setup(ph,pc);ok('its setup code repairs the other device',await until(async()=>await pc.js(`location.hash==='#today'&&!document.querySelector('.note')`),'pc repaired'));
  await ph.go('more');await ph.shot('g-more');await ph.go('device');await ph.click('Lock now');ok('Lock now works',await ph.see('I forgot my passcode'));await wait(300);await ph.fill('[name=code]',CODE);await ph.click('Open');await ph.see('Copy setup code');
  // a device connected before passcodes existed keeps its key
  const was=await device('older',1200,860,false);await was.see('Connect this device');await was.js(`new Promise(r=>{const q=indexedDB.open('jobs-app');q.onsuccess=()=>{const t=q.result.transaction('kv','readwrite');t.objectStore('kv').put({repo:'me/job-tracker',token:'new-key'},'device');t.oncomplete=()=>{q.result.close();r()}}})`);
  await was.reload();await was.see('Choose a passcode');await was.fill('[name=code]',CODE);await was.fill('[name=again]',CODE);await was.click('Save the passcode');ok('an older connection only needs a passcode',await was.see('Applications this week')&&!(await stored(was)).includes('new-key'));
  const keep=gh.files['app/mine.json'];delete gh.files['app/mine.json'];await ph.pull();ok('missing file raises an alarm',await ph.see('Your saved statuses are missing'));gh.files['app/mine.json']=keep;await ph.pull();
  await ph.dark(true);await ph.go('today');await ph.shot('h-dark');
});
