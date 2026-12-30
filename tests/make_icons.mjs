// Makes the icon pictures from icon.svg. Run: node tests/make_icons.mjs FOLDER_WITH_state.json
import fs from'node:fs';import{run,wait}from'./browser.mjs';
const to=new URL('../',import.meta.url);
// iPhone and Android cut the corners themselves, so those two are full squares. The others have round corners
const ICONS=[['icon.png',192,true],['icon-512.png',512,true],['icon-iphone.png',180,false],['icon-full.png',512,false]];
await run(process.argv[2],null,async({gh,ok,device})=>{
  for(const[file,size,round]of ICONS){
    const d=await device(file,size,size,false);await d.cdp('Page.navigate',{url:new URL('icon.svg',gh.url).href});await wait(300);
    if(round)await d.js(`for(const i of['ground','glow'])document.getElementById(i).setAttribute('rx',40)`);
    await d.cdp('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
    const r=await d.cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(new URL(file,to),Buffer.from(r.data,'base64'));ok(file,true);
  }
});
