// Clicks and types at random on two devices, and checks that nothing breaks and both end up the same.
// Run: node tests/random.test.mjs FOLDER_WITH_state.json_AND_profile.json [seed] [steps]
import{run,until,wait}from'./browser.mjs';
const[,,folder,seed='1',steps='260']=process.argv;let x=+seed*7919+17;const rnd=n=>(x=(x*48271)%2147483647)%n;
await run(folder,'',async({gh,ok,device,connect,mine})=>{
  const all=[await device('PC',1200,860,false),await device('iPhone',390,844,true)],log=[];for(const d of all){await d.see('Connect this device');await connect(d,'test-key');await d.see('Applications this week')}
  const act=(a,b,c)=>`(()=>{const top=document.querySelector('dialog[open]')||document,skip='[data-act=forget],[data-act=lock],[data-act=cv],[data-go="#connect"],[href="#connect"],[href="#code"],a[target=_blank]';
    let l=[...top.querySelectorAll('button,a,summary,select,input,textarea')].filter(e=>e.getClientRects().length&&!e.disabled&&!e.matches(skip));if(!l.length)return'nothing';const e=l[${a}%l.length],name=e.tagName+' '+(e.id||e.name||e.dataset.f||e.dataset.act||e.textContent.trim().slice(0,30));
    if(e.tagName==='SELECT'){e.focus();e.value=e.options[${b}%e.options.length].value;e.dispatchEvent(new Event('change',{bubbles:true}));e.blur()}
    else if(e.tagName==='TEXTAREA'||e.tagName==='INPUT'&&e.type!=='checkbox'){e.focus();e.value=['','germany','<b>x</b> & "y"','12','https://example.com/a','ä ö 日本'][${c}%6];e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur()}
    else e.click();return location.hash+' '+name})()`;
  for(let i=0;i<+steps;i++){
    const d=all[rnd(2)];
    if(rnd(12)===0)await d.go(['today','jobs','look','mine','progress','more','settings','add','report','signs','practice'][rnd(11)]);else log.push(await d.js(act(rnd(9973),rnd(997),rnd(991))));
    if(rnd(25)===0)await d.key('Escape');if(rnd(30)===0)await d.pull();await wait(20);
    const t=await d.js(`document.body.innerText`),m=/.{0,40}(undefined|NaN|\[object|is not a function|Cannot read|\bnull\b).{0,40}/.exec(t);if(m)throw Error('step '+i+': '+m[0]+'\n'+log.slice(-6).join('\n'));
    if(!t.trim())throw Error('empty page at step '+i+'\n'+log.slice(-6).join('\n'));
  }
  ok(steps+' random actions without an error',true);
  for(const d of all){await d.key('Escape');await d.go('today')}await wait(3000);for(const d of all)await d.pull();
  const seen=d=>d.js(`JSON.stringify(store.data.mine)`),a=await until(async()=>{for(const d of all)await d.pull();const[p,q]=[await seen(all[0]),await seen(all[1])];return p===q&&p===JSON.stringify(mine())&&p},'both devices the same as GitHub');
  const M=JSON.parse(a),n=s=>Object.values(M.jobs).filter(j=>j.stage===s).length;ok('both devices and GitHub agree',true);console.log('     ',Object.keys(M.jobs).length,'jobs touched,',n('Interested'),'interested,',n('Applied'),'applied,',gh.puts.length,'saves');
  ok('statuses are valid',Object.values(M.jobs).every(j=>['','Interested','Applied','Interview','Offer','Rejected','Not interested',undefined].includes(j.stage)));
  await all[1].go('today');const counts=await Promise.all(all.map(d=>d.sign()));ok('and show the same numbers',counts[0]===counts[1],counts.join(' / '));
});
