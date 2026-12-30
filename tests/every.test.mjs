// Opens every job, in the explanation and on its page, and looks for broken text and links.
// Run: node tests/every.test.mjs FOLDER_WITH_state.json_AND_profile.json
import{run}from'./browser.mjs';
await run(process.argv[2],'',async({gh,ok,device,connect})=>{
  const ids=Object.keys(gh.read('state.json').matches),all=[await device('PC',1200,860,false),await device('iPhone',390,844,true)];
  const bad=(await Promise.all(all.map(async(d,n)=>{
    await d.see('Connect this device');await connect(d,'test-key');await d.see('Applications this week');
    return d.js(`(async()=>{const bad=[],ids=${JSON.stringify(ids.filter((_,i)=>i%2===n))},b=document.createElement('button'),box=document.querySelector('dialog');document.body.append(b);
      const check=(w,id,e)=>{const m=/.{0,30}(undefined|NaN|\\[object|\\bnull\\b).{0,20}/.exec(e.textContent);if(m)bad.push(w+' '+id+': '+m[0]);if(/(href|src)="(undefined|null|)"/.test(e.innerHTML))bad.push(w+' '+id+': empty link')};
      for(const id of ids){b.dataset.why=id;b.click();check('sheet',id,box);box.close();const next=new Promise(r=>addEventListener('hashchange',()=>setTimeout(r),{once:true}));location.hash='#job/'+encodeURIComponent(id);await next;check('page',id,document.querySelector('main'));if(!document.querySelector('.lane'))bad.push('not opened '+id)}return bad})()`);
  }))).flat();
  ok('all '+ids.length+' jobs open cleanly',!bad.length,bad.length+' problems\n'+bad.slice(0,8).join('\n'));
});
