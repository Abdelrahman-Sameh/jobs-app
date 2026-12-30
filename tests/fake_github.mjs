// A pretend GitHub plus the app itself, for testing on this PC. Run by hand: node tests/fake_github.mjs FOLDER [port]
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
const root=path.join(import.meta.dirname,'..');
export function start(folder,port=0){
  const s={files:{},blobs:{},priv:true,down:false,token:'test-key',beforePut:null,puts:[],stale:null,off:false};
  const sha=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  s.add=(n,b)=>{b=Buffer.from(b);const h=sha(b);s.blobs[h]=b;s.files[n]=h;return h};s.read=n=>JSON.parse(s.blobs[s.files[n]]);
  // the last search was just now, or the app would start one by itself
  s.add('state.json',JSON.stringify({...JSON.parse(fs.readFileSync(path.join(folder,'state.json'))),at:new Date().toISOString()}));s.add('profile.json',fs.readFileSync(path.join(folder,'profile.json')));s.add('CV.pdf','%PDF-1.4 test');
  const srv=http.createServer(async(q,r)=>{
    const u=new URL(q.url,'http://x'),me='http://localhost:'+srv.address().port;
    const send=(c,b,t='application/json')=>{r.writeHead(c,{'Content-Type':t,'Cache-Control':'no-store'});r.end(typeof b==='string'||Buffer.isBuffer(b)?b:JSON.stringify(b))};
    if(u.pathname.startsWith('/gh/')){
      if(s.down)return q.socket.destroy();
      let body='';for await(const c of q)body+=c;
      if(q.headers.authorization!=='Bearer '+s.token)return send(401,{});
      const p=u.pathname.slice(3);if(p==='/repos/me/job-tracker')return send(200,{private:s.priv,default_branch:'main',permissions:{push:true}});
      const pre='/repos/me/job-tracker/';if(!p.startsWith(pre))return send(404,{});const rest=p.slice(pre.length);
      const tree=()=>({tree:Object.entries(s.files).map(([path,sha])=>({path,sha,type:'blob'}))});
      if(rest==='git/trees/main'){if(s.stale){const x=s.stale;s.stale=null;return send(200,x)}return send(200,tree())}
      if(rest.startsWith('git/blobs/')){const b=s.blobs[rest.slice(10)];return!b?send(404,{}):/raw/.test(q.headers.accept)?send(200,b,'application/vnd.github.raw+json'):send(200,{content:b.toString('base64').replace(/.{60}/g,'$&\n')})}
      if(rest.startsWith('contents/')&&q.method==='PUT'){
        const n=rest.slice(9),j=JSON.parse(body);if(s.beforePut){const f=s.beforePut;s.beforePut=null;f(n)}
        if(s.files[n]&&!j.sha)return send(422,{});if(j.sha&&s.files[n]!==j.sha)return send(409,{});
        s.before=tree();s.puts.push(n);return send(200,{content:{sha:s.add(n,Buffer.from(j.content,'base64'))}});
      }
      return send(404,{});
    }
    if(s.off)return q.socket.destroy();const f=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));
    if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return send(404,'no','text/plain');
    const t={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.css':'text/css'}[path.extname(f)]||'text/plain';
    let b=fs.readFileSync(f);if(/\.(html|js)$/.test(f))b=b.toString().replaceAll('https://api.github.com',f.endsWith('.html')?me:me+'/gh');
    send(200,b,t);
  });
  return new Promise(ok=>srv.listen(port,'127.0.0.1',()=>ok(Object.assign(s,{url:'http://localhost:'+srv.address().port+'/',close:()=>srv.close()}))));
}
if(process.argv[1]===import.meta.filename){const s=await start(process.argv[2],+(process.argv[3]||8791));console.log(s.url,'repository me/job-tracker, key',s.token)}
