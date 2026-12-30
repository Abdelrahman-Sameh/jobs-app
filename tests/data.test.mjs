// Checks the rules behind the screens. Run: node tests/data.test.mjs
import assert from'node:assert/strict';import{readFileSync}from'node:fs';import*as D from'../data.js';import*as T from'../texts.js';
const NOW=Date.parse('2026-12-28T10:00:00'),at=n=>new Date(NOW-n*D.DAY).toISOString(),day=n=>at(n).slice(0,10);
const rec=(o={})=>({title:'Embedded Engineer',company:'Acme',location:'Lund',region:'Europe',cc:['se'],verdict:'Yes',score:80,parts:[40,25,15],skills:['C / C++'],posted:day(2),first:day(0),...o});
const make=(m,jobs={},rest={})=>D.build({matches:m,...rest},{jobs,settings:rest.settings});
const test=(n,f)=>{try{f();console.log('ok  ',n)}catch(e){process.exitCode=1;console.log('FAIL',n,'\n',e.message)}};

test('your status follows a job that is listed again under another id',()=>{
  const{jobs,byId}=make({'fh::new':rec({was:['fh::old']})},{'fh::old':{stage:'Applied',at:at(12),snap:{title:'Embedded Engineer'}}});
  assert.equal(jobs.length,1);assert.deepEqual([jobs[0].stage,jobs[0].id,jobs[0].key],['Applied','fh::new','fh::old']);assert.equal(byId['fh::old'],jobs[0]);
});
test('a closed posting stays only if you worked on it',()=>{
  const{jobs}=make({},{a:{stage:'Interview',at:at(1),snap:rec({title:'Kept'})},b:{stage:'Not interested',at:at(1),snap:rec()},c:{notes:'x'}});
  assert.deepEqual(jobs.map(j=>[j.id,j.open]),[['a',false],['b',false]]);assert.equal(D.matches(jobs[1],D.NOFILTER,NOW),false);assert.equal(D.matches(jobs[0],D.NOFILTER,NOW),true);
});
test('labels set on old GitHub cards still count, your own status wins',()=>{
  const labels={a:{stage:'Applied',at:at(3)},b:{stage:'Interested',at:at(3)}},{byId}=make({a:rec(),b:rec()},{b:{stage:'',at:at(1)}},{labels});assert.deepEqual([byId.a.stage,byId.b.stage],['Applied','']);
});
test('a job you added gets its match from the search',()=>{
  const{byId}=make({},{'my:1':{stage:'Interested',at:at(0),snap:{title:'Mine',company:'B'}}},{added:{'my:1':{verdict:'Yes',score:77,parts:[40,22,15],skills:['QNX']}}});assert.deepEqual([byId['my:1'].score,byId['my:1'].title,byId['my:1'].open],[77,'Mine',true]);
});
test('hidden companies disappear, but not where you already applied',()=>{
  const{jobs}=make({a:rec(),b:rec({company:'ACME '}),c:rec({company:'Other'})},{b:{stage:'Applied',at:at(1)}},{settings:{block:['acme']}});assert.deepEqual(jobs.map(j=>j.id),['b','c']);
});
test('New means found since yesterday and posted within a week',()=>{
  const n=o=>D.isNew(make({a:rec(o)}).jobs[0],NOW);assert.deepEqual([n(),n({first:day(1)}),n({first:day(2)}),n({posted:day(8)}),n({posted:''})],[true,true,false,false,true]);
});
test('every visa answer has a sign, also in results from the older search',()=>{
  const v=o=>{const s=D.visaSign(make({a:rec(o)}).jobs[0]);return[s.tone,s.short]};
  assert.deepEqual(['yes','list','move','no','permit','free'].map(x=>v({v:x})[0]),['good','good','good','bad','bad','good']);
  assert.deepEqual(v({}),['info','Visa not stated']);assert.deepEqual(v({cc:['gb']}),['warn','No UK licence found']);assert.deepEqual(v({cc:undefined,visa:'Says no sponsorship'})[0],'bad');assert.deepEqual(v({cc:undefined,region:'Egypt'})[1],'No visa needed');
});
test('signs explain age, language, years and quotes',()=>{
  const j=make({a:rec({posted:day(45),unmet:['German'],written:'German',years:6,reasons:['Asks for 6 years, you have 4.0'],flags:['clearance'],quotes:{clearance:'Must hold SC'},again:5,contract:true,mode:'remote',thin:true,seen:day(0)})}).jobs[0],s=Object.fromEntries(D.signs(j,NOW).map(x=>[x.id,x]));
  assert.equal(s.age.tone,'warn');assert.equal(s.lang.short,'Needs German');assert.equal(s.years.tone,'warn');assert.equal(s.clearance.quote,'Must hold SC');assert.ok(s.again&&s.contract&&s.mode&&s.thin&&s.seen);assert.ok(D.cardSigns(j,NOW).length<=5);
  assert.equal(D.signs(make({a:rec({years:5,reasons:['Asks for 5 years, you have 4.0']})}).jobs[0],NOW).find(x=>x.id==='years').tone,'info');
  for(const x of D.signs(j,NOW))assert.ok(x.short&&['good','info','warn','bad'].includes(x.tone),x.id);
});
test('a job that was not seen open for over two weeks says so on its card',()=>{
  const card=n=>D.cardSigns(make({a:rec({seen:day(n)})}).jobs[0],NOW).find(x=>x.id==='seen')?.short;assert.deepEqual([0,14,15,22].map(card),[undefined,undefined,'Not seen open for 2 weeks','Not seen open for 3 weeks']);
  assert.equal(D.cardSigns(make({a:rec({seen:day(30)})}).jobs[0],NOW)[1].id,'seen','right after the date, so that it is never the one left out');
});
test('sorting: best chance, match, newest posting, newest found',()=>{
  const{jobs}=make({old:rec({score:95,posted:day(50),first:day(9)}),visa:rec({score:85,v:'yes',posted:day(1),first:day(1)}),part:rec({verdict:'Maybe',score:64,posted:day(0),first:day(3)}),stop:rec({verdict:'Check',score:99,v:'no',posted:day(3)})}),o=k=>D.sorted(jobs,k,NOW).map(j=>j.id).join();
  assert.deepEqual([o('chance'),o('match'),o('opened'),o('found')],['visa,old,part,stop','stop,old,visa,part','part,visa,stop,old','stop,visa,part,old']);
});
test('filters',()=>{
  const{jobs}=make({a:rec({v:'yes',mode:'remote',kind:'Embedded security',site:'LinkedIn'}),b:rec({verdict:'Maybe',score:60,cc:['de'],unmet:['German'],posted:day(20),company:'Bosch'}),c:rec({region:'Gulf',cc:['ae'],first:day(5)})},{c:{stage:'Not interested',at:at(1)}}),f=o=>jobs.filter(j=>D.matches(j,{...D.NOFILTER,...o},NOW)).map(j=>j.id).join();
  assert.deepEqual([f({}),f({stage:'all'}),f({stage:'Not interested'}),f({strong:true}),f({match:'Maybe'}),f({where:'de'}),f({where:'Europe'}),f({age:'7'}),f({visa:true}),f({english:true}),f({remote:true}),f({least:'70'}),f({kind:'Embedded security'}),f({site:'LinkedIn'}),f({fresh:true}),f({q:'germany bosch'}),f({q:'c++ sweden'})],['a,b','a,b,c','c','a','b','b','a,b','a','a','a','a','a','a','a','a','b','a']);
  assert.deepEqual(D.active({...D.NOFILTER,q:'x',strong:true,age:'7'}),['age','strong']);
});
test('today lists',()=>{
  const{jobs}=make({a:rec(),b:rec({verdict:'Maybe'}),c:rec(),d:rec(),e:rec(),g:rec({first:day(5)})},{c:{stage:'Interested',at:at(1)},d:{stage:'Applied',at:at(11)},e:{stage:'Applied',at:at(3)},f:{stage:'Interview',at:at(2),snap:rec()}}),l=D.lists(jobs,10,NOW);
  assert.deepEqual(['talk','chase','apply','fresh','look'].map(k=>l[k].map(j=>j.id).join()),['f','d','c','a','g']);assert.equal(D.lists(jobs,14,NOW).chase.length,0);
});
test('progress counts each application once, in the week it was sent',()=>{
  const log=(...x)=>x.map(([what,n])=>({what,at:at(n)})),{jobs}=make({},{
    a:{stage:'Rejected',at:at(1),snap:rec(),log:log(['Interested',20],['Applied',15],['Interview',6],['Rejected',1])},b:{stage:'Applied',at:at(0),snap:rec({v:'no'}),log:log(['Applied',0])},c:{stage:'Rejected',at:at(30),snap:rec({cc:['de']})},d:{stage:'Not interested',at:at(1),snap:rec()},e:{stage:'Interested',at:at(1),snap:rec()}}),p=D.progress(jobs,NOW);
  assert.deepEqual([p.sent,p.talks,p.offers,p.rejected,p.waiting,p.week,p.blocked],[3,1,0,2,1,1,1]);assert.equal(p.weeks.length,8);assert.equal(p.weeks.reduce((n,w)=>n+w.n,0),3);assert.deepEqual(p.where,[['Sweden',{sent:2,talks:1}],['Germany',{sent:1,talks:0}]]);
});
test('weeks start on Monday, also across the change to summer time',()=>{
  for(const t of['2026-12-28T00:30:00','2027-01-03T23:30:00','2027-04-30T12:00:00','2027-10-31T12:00:00']){const p=D.progress([],Date.parse(t));for(const w of p.weeks)assert.equal(new Date(w.from+'T12:00').getDay(),1,t+' '+w.from);assert.equal(new Set(p.weeks.map(w=>w.from)).size,8)}
});
test('advice fits the numbers',()=>{
  const none={talk:[],chase:[]},p=o=>({sent:0,talks:0,offers:0,week:0,blocked:0,...o}),say=(x,l=none)=>D.advice(p(x),l,10).map(a=>a[0]).join(' ');
  assert.match(say({}),/Nothing sent yet/);assert.match(say({sent:22,week:4}),/No interview after 22/);assert.match(say({sent:30,talks:5,week:10}),/reached this week/);assert.match(say({sent:8,blocked:4,week:8}),/4 of your 8/);assert.match(say({sent:8,week:8}),/too early/);assert.match(say({},{talk:[1],chase:[1,2]}),/your interview\. 2 applications/);
});
test('market counts skills once per open job',()=>{
  const{jobs}=make({a:rec({gaps:['Yocto']}),b:rec({gaps:['Yocto','Rust'],v:'yes'}),c:rec({verdict:'Check'}),old:rec({parts:undefined})}),m=D.market(jobs);assert.equal(m.n,2);assert.deepEqual([m.have,m.miss],[[['C / C++',2]],[['Yocto',2],['Rust',1]]]);assert.deepEqual(m.where,[['se',{n:3,visa:1}]]);
});
test('a search is due when the last one and the last request are old',()=>{
  const h=n=>({at:new Date(NOW-n*36e5).toISOString()}),d=(s,a,x={})=>D.due(s,a,x,NOW);
  assert.deepEqual([d(h(2)),d(h(4)),d(h(4),h(1)),d(h(9),h(4)),d(h(4),h(5)),d(h(4),null,{auto:false}),d(h(4),null,{auto:true}),d({}),d(null),d({at:'?'}),d(h(-5)),d(h(4),{at:'?'})],[false,true,false,true,true,false,true,false,false,false,false,true]);
});
test('messages and letter use only confirmed facts',()=>{
  const p={name:'N',location:'Here',current_employer:'acme',current_title:'Engineer',career_start:'2022-12',needs_visa_sponsorship:true,skills:[{name:'QNX',weight:9,confirmed:true,sentence:'wrote QNX policies'},{name:'Rust',weight:9,confirmed:false,sentence:'wrote Rust'}]},j=make({a:rec({skills:['QNX','Rust']})}).jobs[0],m=T.messages(j,p,4),l=T.letter(j,p,{phone:'1'});
  assert.equal(m.length,5);assert.ok(!JSON.stringify(m).includes('Rust')&&!l.includes('Rust')&&l.includes('Wrote QNX policies'));assert.match(m[1][2],/relocating to Sweden/);assert.equal(T.messages(make({a:rec({region:'Egypt',cc:['eg']})}).jobs[0],p,4).length,4);assert.ok(!/undefined|null|NaN/.test(JSON.stringify(m)+l));
});
test('places are short: town and country',()=>{
  const p=(location,...cc)=>D.place({location,cc});
  for(const[a,c,b]of[['Gdańsk, Pomeranian Voivodeship, PL','pl','Gdańsk, Poland'],['Köln, DE','de','Köln, Germany'],['León','es','León, Spain'],['United Kingdom - Cambridge','gb','Cambridge, United Kingdom'],['Le Plessis-Robinson, France','fr','Le Plessis-Robinson, France'],['Low Moor BD12 7HW','gb','Low Moor, United Kingdom'],['AB12: Example Street No. 5, Porto, 1234-567, Portugal','pt','Porto, Portugal'],['SON EN BREUGEL, Netherlands','nl','Son En Breugel, Netherlands'],['Hannover, NIEDERSACHSEN, DEUTSCHLAND','de','Hannover, Germany'],['Egypt','eg','Egypt'],['','se','Sweden'],['PL','pl','Poland'],['London HQ','gb','London, United Kingdom'],['2801 Gouda','nl','Gouda, Netherlands'],['Sharjah - UAE','ae','Sharjah, United Arab Emirates']])assert.equal(p(a,c),b);
  assert.equal(p('','ad','ae','al','at'),'4 countries');assert.equal(p('','de','fr'),'Germany, France');assert.equal(p('London','ch','gb'),'London');assert.equal(p('Australia; Ireland; Spain; Italy','au','ie','es','it'),'4 countries');assert.equal(p('Added by hand'),'Added by hand');assert.equal(p(undefined),'');
});
test('dates read like a person says them',()=>{
  const w=x=>D.when(x,NOW);assert.deepEqual([w('2026-12-28T14:30').text,w('2026-12-29T09:00').text,w('2026-12-27T09:00').text,w('2027-01-04T09:00').text],['Today, 14:30','Tomorrow, 09:00','Yesterday, 09:00','Mon 4 Jan, 09:00']);
  assert.deepEqual([w('2026-12-28T09:00').past,w('2026-12-28T11:00').past,w(''),w(undefined),w('?')],[true,false,null,null,null]);
});
test('the board puts the next thing first and says what to do',()=>{
  const s=(stage,n,o={})=>({stage,at:at(n),snap:rec(),log:[{what:'Applied',at:at(o.sent??n)}],...o}),{jobs}=make({i:rec()},{i:{stage:'Interested',at:at(1)},gone:s('Interested',2),a:s('Applied',3),b:s('Applied',12),c:s('Applied',1,{sent:12}),p:s('Interview',5,{when:'2026-12-26T09:00'}),q:s('Interview',1),r:s('Interview',1,{when:'2027-01-05T09:00'}),t:s('Interview',9,{when:'2026-12-29T09:00'}),o:s('Offer',1,{when:'2026-12-30T18:00'}),n:s('Not interested',1)}),b=D.board(jobs,NOW),say=id=>D.next(jobs.find(j=>j.id===id),10,NOW);
  assert.deepEqual(Object.values(b).map(l=>l.map(j=>j.id).join()),['i,gone','b,a,c','t,r,q,p','o']);assert.equal(D.lists(jobs,10,NOW).talk.map(j=>j.id).join(),'t,o,r,q,p');
  assert.deepEqual(['i','gone','a','b','c','t','q','p','o'].map(say),[['Apply next','info'],['The posting has closed','warn'],['Sent 3 days ago. Follow up in 7 days','info'],['Sent 12 days ago. Follow up now','warn'],['Sent 12 days ago. Follow up in 9 days','info'],['Tomorrow, 09:00','good'],['Add the date','warn'],['Sat 26 Dec, 09:00. Write down how it went','warn'],['Answer by Wed 30 Dec, 18:00','warn']]);
  assert.equal(D.lists(jobs,10,NOW).chase.map(j=>j.id).join(),'b');
});
test('links to other sites are complete',()=>{
  for(const c of['de','gb','ae','eg','no','is','mc'])for(const[n,d,u]of T.sites('embedded & security',c)){const x=new URL(u);assert.equal(x.protocol,'https:');assert.ok(!/undefined/.test(u+n+d));assert.ok(!u.includes('& '))}
  assert.equal(T.sites('x','de').length,4);assert.ok(T.permit('de')[1].endsWith('germany_en'));assert.equal(T.permit('eg'),null);
});
test('colours are strong enough, light and dark (WCAG: 4.5 for text, 3 for shapes)',()=>{
  const css=readFileSync(new URL('../style.css',import.meta.url),'utf8'),sets=[...css.matchAll(/:root\{([^}]*)\}/g)].map(m=>Object.fromEntries([...m[1].matchAll(/--(\w+):(#\w+)/g)].map(x=>[x[1],x[2]]))).filter(v=>v.ground);
  const lum=h=>{h=h.length===4?h.replace(/\w/g,'$&$&'):h;const[r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
  const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return(x+.05)/(y+.05)};
  assert.equal(sets.length,2);
  for(const[name,v]of[['light',sets[0]],['dark',{...sets[0],...sets[1]}]]){
    const check=(least,a,b)=>assert.ok(ratio(v[a]||a,v[b]||b)>=least,`${name}: ${a} on ${b} is ${ratio(v[a]||a,v[b]||b).toFixed(2)}, needs ${least}`);
    for(const on of['ground','paper','over']){for(const t of['ink','soft','link','good','warn','bad','seen'])check(4.5,t,on);for(const s of['edge','mark','act','focus','red'])check(3,s,on)}
    for(const on of['field','over']){for(const t of['ink','soft','link'])check(4.5,t,on);check(3,'edge',on)}check(4.5,'#ffffff','toast');
    check(4.5,'#ffffff','act');check(3,'bar','line');for(const t of['good','warn','bad'])check(4.5,t,t+'bg');for(const on of['tint','warnbg','line'])check(4.5,'ink',on);check(4.5,'link','tint');check(4.5,'#ffffff','#00704a');
  }
});
test('days change at local midnight, also for times saved in UTC',()=>{
  const at=(d,h,m)=>new Date(2026,11,d,h,m).getTime(),iso=t=>new Date(t).toISOString(),now=at(30,0,30);
  assert.equal(D.daysSince(iso(now),now),0);assert.equal(D.daysSince(iso(at(29,23,50)),now),1);assert.equal(D.daysSince(iso(at(30,0,5)),at(30,23,59)),0);
  assert.equal(D.daysSince('2026-12-30',now),0);assert.equal(D.daysSince('2026-12-28',now),2);assert.equal(D.daysSince('',now),null);
});
