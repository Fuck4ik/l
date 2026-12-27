const http=require('http'),fs=require('fs');const PORT=48377,PLUGIN=__dirname+'/../a.js';
// Стенд: настоящая Lampa с lampa.mx, вместо телевизора - имитация приложения, TorrServer и голоса.
// Запуск: node test/stand.js, затем открыть http://127.0.0.1:48377/ и выполнить проверки из test/check.js

const H1='1111111111111111111111111111111111111111',H2='2222222222222222222222222222222222222222';
const files={[H1]:[{id:1,path:'Movie.2026.2160p.mkv',length:9e9}],[H2]:[1,2,3].flatMap(z=>[1,2,3,4,5,6,7,8].map(i=>({id:z*10+i,path:`Metod/Metod.S0${z}E0${i}.mkv`,length:2.1e9})))};
files['3'.repeat(40)]=[1,2,3,4].map(i=>({id:i,path:`Метод-3/0${i} серия_Метод-3_rip by_x.mkv`,length:7.6e8}));
files['4'.repeat(40)]=[10,12,10,13].flatMap((n,z)=>Array.from({length:n},(_,i)=>({id:z*20+i+1,path:`Mr.Robot/Season ${z+1}/Mr.Robot.S0${z+1}E${String(i+1).padStart(2,'0')}.1080p.mkv`,length:3.1e9})));
files['5'.repeat(40)]=JSON.parse(fs.readFileSync(__dirname+'/robot.json'));
const releases=require('./releases.js');
const log=[];
const inject=`<script>
Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (Linux; Android 11; MiTV) AppleWebKit/537.36 Chrome/120 Safari/537.36 lampa_client'});
window.T={player:[],voice:'дюна',lang:[]};
window.AndroidJS={appVersion:()=>'1.14.1-611',storageChange:j=>T.lang.push(j),getLampaURL:()=>'',openPlayer:(l,j)=>T.player.push([l,JSON.parse(j).timeline]),
voiceStart:()=>setTimeout(()=>window.voiceResult(T.voice),300),httpReq:(d,i)=>{const p=JSON.parse(d);(T.http=T.http||[]).push(p.url);fetch('/px?u='+encodeURIComponent(p.url)).then(async r=>{(T.resp=T.resp||{})[i]=await r.text();Lampa.Android.httpCall(i,r.ok?'complite':'error')})},getResp:i=>(T.resp||{})[i]||'',openYoutube:k=>{T.yt=k},clearDefaultPlayer(){},updateChannel(){},exit(){},saveBookmarks(){},getBookmarks:()=>'[]'};
AndroidJS=new Proxy(AndroidJS,{get:(t,k)=>k in t?t[k]:()=>''});
const XO=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){if(/(apitmdb|tmdb)\\.cub[^/]*\\/3\\/(tv\\/64446|movie\\/1161438)/.test(u))arguments[1]='/blocked.json';return XO.apply(this,arguments)};
if(!localStorage.stand){localStorage.stand=1;var o={language:'ru',tmdb_lang:'ru',source:'cub',keyboard_type:'lampa',internal_torrclient:'true',player_torrent:'android',torrserver_url:'http://localhost:${PORT}/ts',torrserver_preload:'false',parser_use:'true',parser_torrent_type:'jackett',jackett_url:'http://localhost:${PORT}/jac',
plugins:JSON.stringify([{url:'/my.js',status:1},{url:'http://cub.red/plugin/tmdb-proxy',status:1}])};for(var k in o)localStorage.setItem(k,o[k])}
</script>`;
http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',async()=>{
 const u=new URL(q.url,'http://x');const j=o=>{r.writeHead(200,{'content-type':'application/json','access-control-allow-origin':'*'});r.end(JSON.stringify(o))};
 if(u.pathname=='/my.js'){r.writeHead(200,{'content-type':'application/javascript'});return r.end(fs.readFileSync(PLUGIN))}
 if(u.pathname=='/px'){try{const x=await fetch(u.searchParams.get('u'));const t=await x.text();r.writeHead(x.status,{'content-type':'text/plain'});return r.end(t)}catch(e){r.writeHead(502);return r.end(''+e)}}
 if(u.pathname=='/blocked.json')return j({blocked:true});
 if(u.pathname=='/check.js'){r.writeHead(200,{'content-type':'application/javascript; charset=utf-8'});return r.end(fs.readFileSync(__dirname+'/check.js'))}
 if(u.pathname.startsWith('/jac')){const q=u.searchParams.get('Query')||'';log.push(['jac',q]);if(/ошибка/.test(q)){r.writeHead(500);return r.end()}
  await new Promise(f=>setTimeout(f,400));return j({Results:/Inception|Начало/.test(q)?releases.film():/Potter|Поттер/.test(q)?releases.series():[]})}
 if(u.pathname=='/day')return j([releases.day(1),releases.day(-6)]);
 if(u.pathname=='/log')return j(log);
 if(u.pathname.startsWith('/ts')){let d={};try{d=JSON.parse(b)}catch(e){}log.push([u.pathname,d.action,(d.link||d.hash||'').slice(0,70)]);
  if(u.pathname.startsWith('/ts/stream')){const n=(global.P=(global.P||0)+4e6);if(n>=16e6)global.P=0;return j({preloaded_bytes:n,preload_size:16e6,download_speed:4e6,active_peers:9,total_peers:300})}if(u.pathname=='/ts/settings')return j({CacheSize:1});if(u.pathname=='/ts/viewed')return j([]);
  if(u.pathname=='/ts/torrents'){const h=d.action=='add'?(/btih:(\w{40})/.exec(d.link)||[])[1]:d.hash;global.N=d.action=='add'?0:(global.N||0)+1;return j(d.action!='add'&&global.N<6?{hash:h,active_peers:3+global.N}:{hash:h,active_peers:9,file_stats:files[h]})}
  r.writeHead(404);return r.end()}
 try{const x=await fetch('http://lampa.mx'+q.url);let t=Buffer.from(await x.arrayBuffer());
  if(u.pathname=='/')t=t.toString().replace('<body','<!--b--><body').replace(/(<body[^>]*>)/,'$1'+inject);
  r.writeHead(x.status,{'content-type':x.headers.get('content-type')||'text/plain'});r.end(t)}catch(e){r.writeHead(502);r.end(''+e)}
})}).listen(PORT,'127.0.0.1');console.log('stand '+PORT);
