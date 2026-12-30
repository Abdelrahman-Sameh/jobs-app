// Quick look, with real swipes on a phone and a mouse and keys on a PC.
// Run: node tests/look.test.mjs FOLDER_WITH_state.json_AND_profile.json [folder for screenshots]
import{run,until,wait}from'./browser.mjs';
await run(process.argv[2],process.argv[3],async({gh,ok,device,connect,mine})=>{
  const pc=await device('PC',1200,860,false),ph=await device('iPhone',390,844,true);await pc.dark(false);await ph.dark(false);await ph.cdp('Emulation.setTouchEmulationEnabled',{enabled:true});
  await Promise.all([pc,ph].map(async d=>{await d.see('Connect this device');await connect(d,'test-key');await d.see('Applications this week')}));
  const card=d=>d.js(`document.querySelector('.look')?.dataset.id`),left=async d=>+/(\d+) (new|strong)/.exec(await d.js('document.body.innerText'))[1],changed=(d,was)=>until(async()=>await card(d)!==was,'next card'),stage=i=>mine()?.jobs[i]?.stage;
  const swipe=async(dx,dy=0)=>{const p=(type,x,y)=>ph.cdp('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});await p('touchStart',200,330);for(let i=1;i<=6;i++)await p('touchMove',200+dx*i/6,330+dy*i/6);await p('touchEnd')};
  // first use
  await ph.go('mine');ok('an empty board says what to do',await ph.see('Nothing here yet'));await ph.click('Review jobs');ok('and opens them one by one',await ph.see('Nothing is sent to the employer'));
  const saves=()=>gh.puts.filter(x=>x==='app/mine.json').length,n0=await left(ph),a=await card(ph);
  await swipe(150);await changed(ph,a);const b=await card(ph);ok('a swipe right moves on',await left(ph)===n0-1);
  await swipe(-150);await changed(ph,b);const c=await card(ph);await swipe(40);await wait(250);ok('a short swipe changes nothing',await card(ph)===c);await swipe(20,-160);await wait(250);ok('scrolling changes nothing',await card(ph)===c);
  ok('nothing was opened by a swipe',await ph.js(`location.hash==='#look'`));
  await until(()=>stage(b),'saved');ok('right is Interested, left is Not for me',stage(a)==='Interested'&&stage(b)==='Not interested'&&!stage(c));ok('each choice is in the history',mine().jobs[a].log.length===1&&mine().jobs[a].log[0].what==='Interested'&&!!mine().jobs[a].snap.title);
  await pc.pull();await pc.go('mine');ok('the other device shows it',await pc.js(`!!document.querySelector('[data-drop=Interested] [data-card="${a}"]')`));
  // undo, before and after saving
  await ph.click('[data-look=Interested]');await changed(ph,c);await ph.click('Undo');ok('undo brings the job back',await card(ph)===c);await wait(1900);ok('and it was never saved',!mine().jobs[c]);
  await ph.click('[data-look=Interested]');await until(()=>stage(c)==='Interested','c saved');await ph.click('Undo');await until(()=>stage(c)==='','c undone');ok('undo after saving works too',await card(ph)===c&&!mine().jobs[c].log.length);
  await ph.click('Undo');ok('undo goes back further',await card(ph)===b);await until(()=>stage(b)==='','b undone');await ph.click('[data-look="Not interested"]');await changed(ph,b);
  await until(()=>stage(b)==='Not interested','b chosen');
  {const was=saves();await ph.js(`(async()=>{for(const x of['Interested','Not interested','Interested']){const c=document.querySelector('.look').dataset.id;document.querySelector('[data-look="'+x+'"]').click();while(document.querySelector('.look').dataset.id===c)await new Promise(r=>setTimeout(r,20))}})()`);await until(()=>saves()>was,'three saved');await wait(400);ok('three quick choices are one save',saves()===was+1,saves()-was);for(let i=0;i<3;i++){await ph.click('Undo');await wait(60)}await until(()=>!Object.entries(mine().jobs).some(([k,x])=>x.stage==='Interested'&&k!==a),'three undone');ok('and can be undone one by one',await card(ph)===c)}
  // Later, and a change from the other device while you are looking
  await ph.click('[data-look=later]');await changed(ph,c);const d=await card(ph);ok('Later saves nothing',!stage(c));
  await pc.go('look');await pc.pull();const free=await pc.js(`store.change('x',m=>{(m.settings||={}).goal=12})`);await ph.pull();ok('an update keeps the job you are reading',await card(ph)===d,free);
  await ph.go('today');await ph.go('look');ok('jobs for later come back next time',await until(async()=>await card(ph)===c,'c again'));
  // details and back keep the place, and undo leaves a job alone that was changed since
  await ph.click('[data-look=later]');await changed(ph,c);const d2=await card(ph);await ph.click('All details');await ph.see('What the posting tells you');await ph.click('[data-act=back]');ok('Back returns to the same job',await until(async()=>await card(ph)===d2,'same card'));
  await ph.click('[data-look=Interested]');await until(()=>stage(d2)==='Interested','d2');await ph.go('job/'+encodeURIComponent(d2));await ph.js(`document.querySelector('.lane [data-stage=Applied]').click()`);await until(()=>stage(d2)==='Applied','d2 applied');await ph.js('history.back()');await until(()=>card(ph),'review');await ph.click('Undo');ok('undo does not touch a job that moved on',await ph.see('changed since')&&stage(d2)==='Applied');
  // the PC: keys and mouse
  const e=await card(pc);await pc.cdp('Page.bringToFront');const key=async(k,v)=>{await pc.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:k,windowsVirtualKeyCode:v});await pc.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:k,code:k,windowsVirtualKeyCode:v})};
  await key('ArrowRight',39);await changed(pc,e);const f=await card(pc);await key('ArrowLeft',37);await changed(pc,f);await key('z',90);ok('keys choose and undo',await card(pc)===f);
  const m=(type,x)=>pc.cdp('Input.dispatchMouseEvent',{type,x,y:300,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});await m('mousePressed',560);for(const x of[600,660,720])await m('mouseMoved',x);await m('mouseReleased',720);await changed(pc,f);await until(()=>stage(f)==='Interested'&&stage(e)==='Interested','mouse saved');ok('a mouse can drag the card',true);
  // leaving at once must still save
  const g=await card(pc);await pc.click('[data-look=Interested]');await pc.go('mine');ok('the board shows a choice before it is saved',await pc.js(`!!document.querySelector('[data-card="${g}"]')`));await until(()=>stage(g)==='Interested','g saved',1200);ok('leaving saves at once',true);
  // no internet
  await ph.pull();const h=await card(ph);gh.down=true;await ph.click('[data-look=Interested]');await changed(ph,h);ok('says what is not saved',await ph.see('1 choice not saved yet'));const i=await card(ph);await ph.click('[data-look="Not interested"]');await changed(ph,i);await wait(1700);gh.down=false;await ph.pull();await until(()=>stage(h)==='Interested'&&stage(i)==='Not interested','saved later');ok('and saves it when the internet is back',mine().jobs[h].log.length===1&&mine().jobs[i].log.length===1);await until(async()=>!(await ph.js('document.body.innerText')).includes('not saved yet'),'message gone');
  // both devices choose at the same moment
  const j=await card(ph);await pc.pull();await pc.go('look');await pc.click('[data-look=later]');await wait(300);const k=await card(pc);await Promise.all([ph.click('[data-look=Interested]'),pc.click('[data-look=Interested]')]);await until(()=>stage(j)==='Interested'&&(k===j||stage(k)==='Interested'),'both saved');ok('two devices at once lose nothing',stage(a)==='Interested');
  // the end of the pile
  await ph.pull();await ph.go('look');await ph.js(`(async()=>{const s=ms=>new Promise(r=>setTimeout(r,ms));matchMedia=()=>({matches:true});for(let i=0;i<600&&document.querySelector('.look');i++){document.querySelector('[data-look=later]').click()}})()`);ok('the end offers the ones for later',await ph.see('Only the ones for later are left'));await ph.shot('m4-end');await ph.js(`document.querySelector('[data-act=again]').click()`);ok('and shows them again',!!await card(ph));
  for(const d of[ph,pc])for(const h of['look','mine']){await d.go(h);if(await d.wide()>0)ok('fits: '+h,false,await d.wide());const s=await d.js(`[...document.querySelectorAll('main button,main .btn')].filter(x=>x.getClientRects().length&&x.getBoundingClientRect().height<40).map(x=>x.textContent).join()`);if(s)ok('big enough: '+h,false,s)}ok('both pages fit',true);
});
