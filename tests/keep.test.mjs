// Nothing that you typed is lost, every page has a way back, and the keyboard keeps its place.
// Run: node tests/keep.test.mjs FOLDER_WITH_state.json_AND_profile.json [folder for screenshots]
import{run,until,wait,CODE}from'./browser.mjs';
await run(process.argv[2],process.argv[3],async({gh,ok,device,connect,mine})=>{
  const S=gh.read('state.json').matches,[a,b]=Object.keys(S).filter(i=>S[i].verdict==='Yes'&&S[i].parts),J=i=>'job/'+encodeURIComponent(i);
  const d=await device('iPhone',390,844,true);await d.dark(false);await d.see('Connect this device');await connect(d,'test-key');await d.see('Applications this week');
  const val=q=>d.js(`document.querySelector(${JSON.stringify(q)})?.value`),notes=i=>mine()?.jobs[i]?.notes;
  // without internet: another page, another job, a restart
  gh.down=true;await d.go(J(a));await d.click('[data-part=notes]');await d.fill('[data-save=notes]','call Anna on Monday');await d.see('Kept on this device');await d.go('today');await d.go(J(a));ok('a note written offline is still there after another page',await val('[data-save=notes]')==='call Anna on Monday');
  await d.go(J(b));await d.fill('[data-save=letter]','Dear Bob');await wait(400);await d.reload();await d.see('I forgot my passcode');
  const raw=await d.js(`new Promise(r=>{const q=indexedDB.open('jobs-app');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('draft');g.onsuccess=()=>{q.result.close();r(new TextDecoder('latin1').decode(g.result||new Uint8Array))}}})`);ok('it is kept on the device, and cannot be read there',raw.length>40&&!/Anna|Dear/.test(raw));
  await d.fill('[name=code]',CODE);await d.click('Open');await d.see('What the posting tells you');ok('and after a restart',await val('[data-save=letter]')==='Dear Bob');
  gh.down=false;await d.pull();await until(()=>notes(a)&&mine().jobs[b]?.letter,'saved');ok('both are saved when the internet is back',notes(a)==='call Anna on Monday'&&mine().jobs[b].letter==='Dear Bob'&&!!mine().jobs[a].snap.title);
  await until(()=>d.js(`document.querySelector('[data-saved]').textContent.startsWith('Your changes save')`),'says saved');await wait(400);const puts=gh.puts.length;await d.pull();await wait(300);ok('and only once',gh.puts.length===puts);
  // forms
  for(const[h,q,v]of[['settings','[name=titles]','telematics'],['details','[name=email]','me@example.com'],['add','[name=title]','Found this']]){await d.go(h);await d.fill(q,v);await d.go('today');await d.go(h);ok(h+': what you typed is still there, and it says so',await val(q)===v&&await d.see('not saved yet'))}
  await d.click('Discard them');ok('it can be thrown away',await val('[name=title]')===''&&!(await d.js('document.body.innerText')).includes('not saved yet'));
  await d.go('settings');await d.js(`document.querySelector('[data-none=Gulf],[name=cc]').click()`);await d.js(`store.change('x',m=>{(m.settings||={}).goal=17})`);await d.go('today');await d.go('settings');ok('a newer choice from another device is not undone',await val('[name=goal]')==='17'&&await val('[name=titles]')==='telematics');
  await d.click('Save the settings');await until(()=>mine().settings.titles?.[0]==='telematics','settings');await d.go('settings');ok('after saving there is nothing left to keep',!(await d.js('document.body.innerText')).includes('not saved yet')&&mine().settings.goal===17);
  // a message at the field
  await d.go('add');await d.click('Add the job');ok('says what is missing, at the field',await d.see('Fill in “Job title”.')&&await d.js(`document.activeElement.name==='title'&&document.activeElement.getAttribute('aria-describedby')==='err-title'`));
  await d.fill('[name=title]','T');ok('the message goes when you type',!(await d.js('document.body.innerText')).includes('Fill in “Job title”'));await d.fill('[name=company]','C');await d.fill('[name=url]','http://x.com');await d.click('Add the job');ok('explains a wrong link',await d.see('must start with https://'));await d.shot('n1-form');
  await d.fill('[name=url]','');await d.click('Add the job');await d.see('Get the match');gh.down=true;await d.fill('#rate textarea','long pasted text');await d.click('Get the match');await d.see('No connection');ok('a pasted posting stays when saving fails',await val('#rate textarea')==='long pasted text');gh.down=false;await d.pull();
  await d.go('details');await d.fill('[name=email]','anna');await d.click('Save my details');ok('explains a wrong email',await d.see('name@example.com'));await d.fill('[name=email]','');await d.go('today');
  // finding your way
  const where=()=>d.js(`[location.hash,document.querySelector('nav [aria-current]')?.textContent,document.activeElement.tagName,document.title].join(' | ')`),up=()=>d.js(`document.querySelector('.back').innerText.trim()`);
  await d.js(`document.querySelector('nav [href="#more"]').click()`);await wait(150);await d.click('[href="#device"]');await wait(150);ok('a page names itself, its section, and takes the focus',await where()==='#device | Profile | H1 | This device – Jobs',await where());
  await d.click('[data-go="#connect"]');await wait(150);ok('a new key has a way back',/This device$/.test(await up()),await up());await d.click('[data-act=back]');await wait(200);await d.click('[data-act=back]');await wait(200);ok('Back goes step by step',(await where()).startsWith('#more | Profile'),await where());
  for(const h of['settings','alerts','details','signs','practice','report','sites','add','look','device',J(a)]){await d.go(h);if(!await d.js(`!!document.querySelector('.back a')`))ok('way back: '+h,false)}ok('every page below a section has a way back',true);
  await d.go('nonsense');ok('an unknown address opens Today',(await where()).startsWith('#today | Today'),await where());
  await d.go('jobs');await d.js('scrollTo(0,2000)');await wait(120);await d.js(`document.querySelectorAll('.job a.t')[12].click()`);await wait(250);ok('Back names the list',/Find jobs$/.test(await up()));await d.click('[data-act=back]');await wait(300);ok('and returns to the same place in it',await d.js('scrollY')===2000,await d.js('scrollY'));
  await d.go(J(a));await d.js(`document.querySelector('main .plate').click()`);await wait(200);await d.click('Open the job');await wait(300);ok('“Open the job” on its own page closes the explanation',!await d.js(`document.querySelector('dialog').open`));
  await d.js(`{const x=document.querySelector('.lane [data-stage=Applied]');x.focus();x.click()}`);await until(()=>mine().jobs[a].stage==='Applied','applied');await wait(200);ok('the keyboard stays on the step you chose',await d.js(`document.activeElement.dataset.stage`)==='Applied');
  // a damaged record must not leave an empty app
  await d.js(`store.data.state.matches[${JSON.stringify(b)}].skills=5`);await d.go('jobs');await d.go(J(b));const t=await d.js('document.body.innerText');ok('a damaged job leaves a message and the menu',/could not be shown|Find jobs/.test(t)&&t.includes('Profile'),t.slice(0,200));
});
