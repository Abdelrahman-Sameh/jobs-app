// Words shown in the app: explanations, messages to copy, interview questions, and links to other sites.
import{country}from'./data.js';

/* ---------- what everything means ---------- */
export const MATCHES=[
  ['Yes',86,'Strong match','65% or more, your experience fits, and nothing in the posting rules you out. Apply to these first.'],
  ['Maybe',58,'Partial match','Something is missing: fewer of your skills, a language you do not speak, a more senior title, or only a short text. Read it, then decide.'],
  ['Check',74,'Check first','The skills may fit, but the posting mentions something that can rule you out: no visa sponsorship, an existing work permit, security clearance or citizenship. Read that part before you spend time on it.']
];
export const EMPTY={Interested:'Jobs you mark as Interested wait here.',Applied:'Tap “Applied” on a job after you send your application.',Interview:'Invitations show here with their date.',Offer:'Offers show here with the date to answer by.'};
export const STEPS=[
  ['To apply','You tapped Interested. The job waits here until you send the application.'],['Applied','You sent the application. After some days without a change, it appears under Follow up.'],['Interview','You have an interview, or a call is planned.'],['Offer','They made you an offer.'],
  ['Rejected','They said no. The job leaves your lists, but stays in your numbers.'],['Not for me','You do not want it. The app will not show it again, even if it is posted on another site.']
];
export const SIGNS=[
  ['age','good','2 days ago','When the job was first posted. Green is up to a week, amber is over a month. A site that renews the date does not fool this.'],
  ['visa','good','Visa help offered','The posting offers help with a visa.'],['visa','good','Licensed visa sponsor','The employer is on the public sponsor list of the UK, the Netherlands, Ireland or Denmark.'],
  ['visa','info','Visa not stated','Ask. The job page has a ready question.'],['visa','warn','No UK licence found','In the UK, only licensed employers can sponsor a visa.'],['visa','bad','No visa sponsorship','The posting says no.'],
  ['seen','warn','Not seen open for 3 weeks','The job site has not shown it for over two weeks, so it may have closed. Open the posting before you write a letter.'],
  ['clearance','bad','Security clearance','Often only for citizens or long-term residents.'],['nationals','bad','Citizenship rule','Only for some nationalities.'],['lang','warn','Needs German','A language that is not in your details, or not at that level.'],['contract','warn','Contract work','For a limited time. A visa is less likely.']
];
export const HIDDEN={weak:'had too few of your skills',language:'needed a language you do not speak',senior:'asked for over 3 years more than you have',old:'were older than your limit',egypt:'were in Egypt, but not a very strong match',place:'were outside your countries'};

/* ---------- messages to copy ---------- */
const cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
export function messages(j,p,years){
  const at=j.company?' at '+j.company.replace(/\.$/,''):'',top=(p.skills||[]).filter(s=>s.confirmed&&j.skills.includes(s.name)).sort((a,b)=>b.weight-a.weight).slice(0,3).map(s=>s.name.replace(' / ','/')),live=p.location||'',to=j.cc[0]&&j.region!=='Egypt'?(/^(gb|nl|ae)$/.test(j.cc[0])?'the ':'')+country(j.cc[0]):'';
  const visa=j.region!=='Egypt'&&p.needs_visa_sponsorship!==false;
  return[
    visa&&['Ask about the visa','Send it to the recruiter before or right after you apply.',`Hello, I am interested in the ${j.title} role${at}. I live in ${live}, and would need visa sponsorship. Is that possible for this position?`],
    ['Write to the recruiter or the team lead','For LinkedIn. A short message from you can get your application read.',`Hello, I saw the ${j.title} role${at}. I have ${years} years of experience in automotive security at ${cap(p.current_employer)}${top.length?', including '+top.join(', ').replace(/, ([^,]+)$/,' and $1'):''}.${to?' I am open to relocating to '+to+'.':''} May I send you my CV?`],
    ['Follow up after applying','Once, about 10 days after you applied.',`Hello, I applied for the ${j.title} role${at} on ${j.stage==='Applied'&&j.at?new Date(j.at).toLocaleDateString('en-GB',{day:'numeric',month:'long'}):'[date]'} and I am still very interested. Is there any news, or anything else you need from me?`],
    ['Say thank you after an interview','On the same day.',`Hello [name], thank you for your time today. I enjoyed hearing about [something they told you], and the conversation made me want this role even more. Please tell me if you need anything else from me.`],
    ['When they ask for your salary first','It lets them name the range.',`I am open on salary and would like to understand the role first. Could you share the range that is planned for it?`]
  ].filter(Boolean);
}
export function letter(j,p,d){
  const start=p.career_start?new Date(p.career_start+(p.career_start.length===7?'-01':'')):null;
  const did=(p.skills||[]).filter(s=>s.confirmed&&s.sentence&&j.skills.includes(s.name)).sort((a,b)=>b.weight-a.weight).slice(0,4).map(s=>'- '+cap(s.sentence)+'.').join('\n')||'- [Add your most relevant experience here]';
  const role=p.current_title?`I have been an ${p.current_title} at ${cap(p.current_employer)||'my company'}${start&&!isNaN(start)?' since '+start.toLocaleDateString('en-GB',{month:'long',year:'numeric'}):''}, working on automotive security.`:'';
  return`Dear Hiring Team,\n\nI am applying for the ${j.title} position at ${(j.company||'your company').replace(/\.$/,'')}. ${role}\n\nThe parts of my work closest to this role:\n${did}\n\n[One or two sentences in your own words: why this company and this role.]\n\n${p.location&&j.region!=='Egypt'?'I live in '+p.location+', and I am open to relocation. ':''}I would be glad to talk through any of this in more detail.\n\nKind regards,\n${[p.name,d.phone,d.email,p.linkedin].filter(Boolean).join('\n')}`;
}

/* ---------- interview practice: [topic, skills it belongs to, questions] ---------- */
export const PRACTICE=[
  ['About you',[],['Tell me about yourself in two minutes.','Which piece of work are you most proud of, and what was your own part in it?','Tell me about the hardest bug you found. How did you find it?','Tell me about a time you disagreed with a colleague. How did it end?','Why do you want to move to this country and to this company?','What is your notice period, what salary do you expect, and what do you need for the visa?']],
  ['Secure boot',['Secure boot','Arm Trusted Firmware'],['Walk me through the boot chain on a chip you worked with, from reset to the application.','Where is the root of trust, and what happens when a signature check fails?','How do you stop someone from installing an older, vulnerable version?','What is the difference between secure boot and measured boot?','How did you keep the start-up time within its limit?']],
  ['HSM and key storage',['HSM / HSE'],['What does an HSM do that the main core cannot do safely?','How does the main core talk to the HSM, and what can go wrong there?','Compare two hardware security engines that you have used.','How do keys get into the device on the production line?','How would you update the firmware of the HSM itself?']],
  ['SecOC',['SecOC','CAN / Ethernet'],['What does SecOC protect, and what does it not protect?','Why does it need a freshness value? What happens after a control unit restarts?','Why is the authentication code cut short, and what is the risk?','What should the receiver do when a check fails?']],
  ['Cryptography and certificates',['Cryptography / PKI','OpenSSL / TLS'],['When do you use a CMAC, and when a signature?','What happens if a nonce is used twice in AES-GCM?','What do you check when you validate a certificate chain?','RSA or elliptic curves on a small controller: how do you choose?','How do you replace a key that has leaked?']],
  ['AUTOSAR',['AUTOSAR','CANoe / DaVinci / EB tresos'],['Follow one crypto request from the application through CSM, CryIf and the driver.','What does KeyM do?','When do you use a synchronous job, and when an asynchronous one?','What changes for security between Classic and Adaptive?','Tell me about a configuration mistake that took you long to find.']],
  ['Diagnostics',['UDS / DoIP diagnostics'],['Compare services 0x27 and 0x29. What is weak about seed and key?','Describe the steps of a secure flashing session.','How do you protect diagnostics over IP?','Which diagnostic services should never be open in the field?']],
  ['Updates over the air',['Secure update / OTA'],['Describe an A/B update from download to the final switch. What if the power fails halfway?','What is signed, who checks it, and when?','How do you prevent a rollback attack but still allow a repair?','What does UN R156 ask for?']],
  ['QNX and Linux hardening',['QNX','Embedded Linux','POSIX / multithreading'],['What does a QNX security policy control? Give an example of a right you took away.','Message passing or shared memory: when do you choose which?','How do you find a deadlock or a priority inversion?','How would you limit a service on Linux in the same way?']],
  ['Standards and risk analysis',['ISO/SAE 21434, R155/R156','TARA','ISO 26262'],['Go through the steps of a TARA with a control unit as the example.','How do ISO/SAE 21434 and UN R155 belong together?','What is the difference between a cybersecurity goal and a requirement?','A vulnerability is found after the start of production. What happens next?','Which of these steps did you do yourself, and which do you only know?']],
  ['C and C++ on small systems',['C / C++','MISRA / CERT C','Microcontrollers / Arm Cortex','RTOS','Unit testing / static analysis'],['When is “volatile” needed, and when is it not enough?','How do you share data safely between an interrupt and a task?','How do you notice that a stack overflowed?','Give a MISRA rule that you find useful, and one deviation that you would defend.','How do you test code that writes to hardware registers?']],
  ['Questions for them',[],['What would you want me to have done after three months?','Which security work is planned for the next year?','How large is the team, and which language does it speak at work?','Who takes care of the visa, and how long did it take for the last person?','What are the next steps, and when will I hear from you?']]
];
export const BEFORE=['Read the posting again and mark three things that you have done yourself.','Read your CV line by line. Be ready to explain every line, including what you did not do.','Prepare three stories: a hard bug, a design decision, a disagreement. For each: the situation, what you did, the result.','Look up what the company builds, and one recent piece of news about it.','Write down your notice period, your salary range and your visa question.','Test the camera, the microphone and the internet connection. Check the time zone.'];

/* ---------- other places ---------- */
const E=encodeURIComponent,dash=s=>s.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function sites(title,cc){
  const t=E(title),d=dash(title),land=country(cc),out=[['LinkedIn','Last 24 hours, newest first',`https://www.linkedin.com/jobs/search/?keywords=${t}&location=${E(land)}&f_TPR=r86400&sortBy=DD`],['Google','Its own job search',`https://www.google.com/search?q=${E(title+' jobs in '+land)}&udm=8`]];
  const own={de:['StepStone',`https://www.stepstone.de/jobs/${d}?sort=2`],at:['StepStone',`https://www.stepstone.at/jobs/${d}?sort=2`],be:['StepStone',`https://www.stepstone.be/en/jobs/${d}?sort=2`],gb:['Totaljobs',`https://www.totaljobs.com/jobs/${d}?sort=2`],ie:['IrishJobs',`https://www.irishjobs.ie/jobs/${d}?sort=2`],no:['Finn',`https://www.finn.no/job/search?q=${t}&sort=PUBLISHED_DESC`],eg:['Wuzzuf',`https://wuzzuf.net/search/jobs/?q=${t}`]}[cc];
  if(own)out.push([own[0],'Newest first',own[1]]);
  const indeed={de:'de',gb:'uk',fr:'fr',nl:'nl',se:'se',it:'it',es:'es',pl:'pl',at:'at',ch:'ch',ie:'ie',be:'be',dk:'dk',no:'no',fi:'fi',pt:'pt',cz:'cz',ro:'ro',hu:'hu',ae:'ae',sa:'sa',qa:'qa',kw:'kw',bh:'bh',om:'om',eg:'eg',lu:'lu',gr:'gr'}[cc];
  if(indeed)out.push(['Indeed','Last 3 days',`https://${indeed}.indeed.com/jobs?q=${t}&sort=date&fromage=3`]);
  if(['ae','sa','qa','kw','bh','om'].includes(cc))out.push(['Bayt','All Gulf countries',`https://www.bayt.com/en/international/jobs/${d}-jobs/`],['GulfTalent','All Gulf countries',`https://www.gulftalent.com/jobs/search?keywords=${t}`]);
  return out;
}
const EU={at:'austria',be:'belgium',bg:'bulgaria',hr:'croatia',cy:'cyprus',cz:'czechia',dk:'denmark',ee:'estonia',fi:'finland',fr:'france',de:'germany',gr:'greece',hu:'hungary',it:'italy',lv:'latvia',lt:'lithuania',lu:'luxembourg',mt:'malta',nl:'netherlands',pl:'poland',pt:'portugal',ro:'romania',sk:'slovakia',si:'slovenia',es:'spain',se:'sweden'};
const PERMIT={gb:['Skilled Worker visa','https://www.gov.uk/skilled-worker-visa'],ie:['Critical Skills Employment Permit','https://enterprise.gov.ie/en/what-we-do/workplace-and-skills/employment-permits/permit-types/critical-skills-employment-permit/'],no:['Skilled worker permit','https://www.udi.no/en/want-to-apply/work-immigration/skilled-workers/']};
// The official page about working there as a skilled person from outside the EU: [name, link] or null
export const permit=cc=>PERMIT[cc]||(EU[cc]?['Permits for skilled workers, from the European Commission',`https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/highly-qualified-worker-${EU[cc]}_en`]:null);
