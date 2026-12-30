// The app starts a search by itself when the last one is old, and never more than one.
// Run: node tests/search.test.mjs FOLDER_WITH_state.json_AND_profile.json [folder for screenshots]
import{run,until,wait}from'./browser.mjs';
await run(process.argv[2],process.argv[3],async({gh,ok,device,connect,mine})=>{
  const ASK='app/search-now.json',asked=()=>gh.puts.filter(p=>p===ASK).length,h=n=>new Date(Date.now()-n*36e5).toISOString();
  const last=n=>gh.add('state.json',JSON.stringify({...gh.read('state.json'),at:h(n)})),request=n=>gh.add(ASK,JSON.stringify({at:h(n)}));
  const pc=await device('PC',1200,860,false),ph=await device('iPhone',390,844,true),all=[pc,ph];
  for(const d of all){await d.see('Connect this device');await d.js(`document.querySelector('[name=stay]').checked=true`);await connect(d,'test-key');await d.see('Applications this week')}
  await wait(600);ok('no search while the last one is new',asked()===0);
  last(2.9);for(const d of all){await d.reload();await d.see('Searched')}await wait(600);ok('none before 3 hours have passed',asked()===0);

  last(5);await Promise.all(all.map(d=>d.pull()));await until(()=>asked(),'a search');await wait(1200);
  ok('two devices together start one search',asked()===1,asked());ok('one of them says why',(await Promise.all(all.map(d=>d.js(`document.getElementById('toast').innerText`)))).filter(t=>/The last search was 5 hours ago, so a new one has started/.test(t)).length===1);
  for(const d of all)await d.pull();ok('both show that it is running',await pc.see('Searching now')&&await ph.see('Searching now'));await ph.shot('s1-running');
  for(const d of all){await d.reload();await d.see('Searching now');await d.pull()}ok('opening again starts no second one',asked()===1,asked());
  last(0);await ph.pull();ok('the result ends it',await ph.see('Searched just now')&&asked()===1);

  last(9);request(1);for(const d of all){await d.reload();await d.see('has not finished')}await wait(600);ok('a search that failed is not repeated at once',asked()===1,asked());
  request(4);await pc.reload();await until(()=>asked()===2,'the next try');ok('but it is tried again after 3 hours',true);

  last(9);request(8);gh.down=true;await ph.reload();await ph.see('You can still read everything');await wait(600);ok('without internet nothing is asked',asked()===2);
  gh.down=false;await ph.pull();await until(()=>asked()===3,'after the internet is back');ok('and it starts when the internet is back',true);

  last(0);await pc.pull();await pc.go('settings');await pc.see('When to search');ok('the setting is on at first',await pc.js(`document.querySelector('[name=auto]').checked`));await pc.js(`document.querySelector('[name=auto]').scrollIntoView({block:'center'})`);await pc.shot('s2-setting');
  await pc.js(`document.querySelector('[name=auto]').click()`);await pc.click('Save the settings');await until(()=>mine().settings?.auto===false,'switched off');
  last(9);request(8);for(const d of all){await d.reload();await d.see('Searched 9 hours ago');await d.pull()}await wait(600);ok('switched off, no device starts one',asked()===3,asked());
  await ph.go('report');ok('the report says so too',!(await ph.js('document.body.innerText')).includes('also starts one'));
  await ph.go('more');await ph.click('Search now');await until(()=>asked()===4,'by hand');ok('Search now still works',true);
  last(0);await pc.pull();await pc.go('settings');await pc.see('When to search');await pc.js(`document.querySelector('[name=auto]').click()`);await pc.click('Save the settings');await until(()=>mine().settings.auto===true,'on again');await pc.see('Interview practice');   // saving goes back to More a moment later
  await pc.go('report');ok('it can be switched on again',await pc.see('also starts one when you open it'));await pc.shot('s3-report');
});
