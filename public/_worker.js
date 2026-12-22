const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(s,m)=>json({error:m},s);
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const randomHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const allowed=(env,email)=>(env.ADMIN_EMAIL||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean).includes(email);
const passwordOK=p=>typeof p==='string'&&p.length>=20&&p.length<=128;
const passwordHash=async(p,salt)=>{const key=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256))};
const tokenFrom=req=>{const t=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-kiara_session=([a-f0-9]{64})(?:;|$)/)?.[1];return t||null};
const cookie=(t,seconds)=>`__Host-kiara_session=${t}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
const sessionResponse=(v,c)=>{const r=json(v);r.headers.set('Set-Cookie',c);return r};
async function authorized(req,env){const t=tokenFrom(req);if(!t||!env.DB)return false;const s=await env.DB.prepare('SELECT s.email FROM admin_sessions s JOIN admin_accounts a ON a.email=s.email WHERE s.token_hash=? AND s.expires_at>?').bind(await digest(t),Date.now()).first();return !!s&&allowed(env,s.email)}
async function throttle(req,env,scope,max){const ip=req.headers.get('CF-Connecting-IP')||'unknown';const now=Date.now();const key=await digest('admin|'+scope+'|'+ip+'|'+Math.floor(now/600000));const row=await env.DB.prepare('INSERT INTO submission_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind(key,now+600000).first();return row.hits<=max}
async function authRoute(req,env,url){
 if(req.method!=='POST')return fail(405,'Method not allowed');
 if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail(403,'送信元を確認できません');
 if(url.pathname==='/api/admin/logout'){const t=tokenFrom(req);if(t)await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(await digest(t)).run();return sessionResponse({ok:true},cookie('',0))}
 if(!await throttle(req,env,'auth',12))return fail(429,'10分ほど時間をおいて再度お試しください');
 const raw=await req.text();if(raw.length>4096)return fail(413,'入力が長すぎます');let v;try{v=JSON.parse(raw)}catch{return fail(400,'入力形式が正しくありません')}
 const email=typeof v?.email==='string'?v.email.trim().toLowerCase():'';const p=v?.password;if(email.length>254||!passwordOK(p))return fail(400,'メールと20文字以上のパスワードを確認してください');
 if(url.pathname==='/api/admin/setup'){
  const setup = env.ADMIN_SETUP_KEY;

if (typeof setup !== 'string' || setup.length < 24)
  return fail(403, 'E01: 初期設定キーのサーバー設定エラー');

if (typeof v.setupKey !== 'string' || v.setupKey.length > 256)
  return fail(403, 'E02: 初期設定キーの入力形式エラー');

if (!equal(await digest(setup), await digest(v.setupKey)))
  return fail(403, 'E03: 初期設定キーが一致しません');

if (!allowed(env, email))
  return fail(403, 'E04: 管理者メールアドレスが許可されていません');
  const salt=randomHex(16),hash=await passwordHash(p,salt);const r=await env.DB.prepare('INSERT INTO admin_accounts(email,salt,password_hash,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING').bind(email,salt,hash,Date.now()).run();if(!r.meta.changes)return fail(409,'既に登録済みです');return json({ok:true},201);
 }
 if(url.pathname!=='/api/admin/login')return fail(404,'Not found');
 const row=await env.DB.prepare('SELECT salt,password_hash FROM admin_accounts WHERE email=?').bind(email).first();const hash=await passwordHash(p,row?.salt||'00000000000000000000000000000000');if(!row||!equal(hash,row.password_hash)||!allowed(env,email))return fail(403,'メールアドレスまたはパスワードが違います');
 const t=randomHex(32),ttl=12*3600;await env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').bind(Date.now()).run();await env.DB.prepare('INSERT INTO admin_sessions(token_hash,email,expires_at) VALUES(?,?,?)').bind(await digest(t),email,Date.now()+ttl*1000).run();return sessionResponse({ok:true},cookie(t,ttl));
}
export function amount(v){return (Number(v.part1)+Number(v.part2))*(v.bringMasu?8000:10000)}
export function valid(v){return v&&typeof v.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.id)&&typeof v.name==='string'&&v.name.trim().length>0&&v.name.length<=100&&typeof v.email==='string'&&v.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)&&['part1','part2','bringMasu'].every(k=>typeof v[k]==='boolean')&&(v.part1||v.part2)&&typeof v.note==='string'&&v.note.length<=1000&&!v.website}
export function csvCell(x){let s=String(x??'');if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
export default {async fetch(req,env){
    // ARTEMIS_VAMOS_ROUTE
    const vamosURL = new URL(req.url);
    if (vamosURL.pathname === '/nagoya-osaka' || vamosURL.pathname.startsWith('/nagoya-osaka/'))
      return vamosEvent(req, env, vamosURL);
    // ARTEMIS_VAMOS_ROUTE_END
const url=new URL(req.url);try{if(['/api/admin/login','/api/admin/setup','/api/admin/logout'].includes(url.pathname))return await authRoute(req,env,url);if(url.pathname==='/api/registrations'&&req.method==='POST'){if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail(403,'送信元を確認できません');const raw=await req.text();if(raw.length>12000)return fail(413,'入力が長すぎます');let v;try{v=JSON.parse(raw)}catch{return fail(400,'入力形式が正しくありません')}if(!valid(v))return fail(400,'入力内容をご確認ください');const existing=await env.DB.prepare('SELECT receipt,amount FROM registrations WHERE id=?').bind(v.id).first();if(existing)return json(existing);const ip=req.headers.get('CF-Connecting-IP')||'unknown';const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip+'|'+Math.floor(Date.now()/600000)));const key=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');const hits=await env.DB.prepare('INSERT INTO submission_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind(key,Date.now()+600000).first();if(hits.hits>10)return fail(429,'時間をおいて再度お試しください');await env.DB.prepare('DELETE FROM submission_limits WHERE expires_at<?').bind(Date.now()).run();const receipt='KIARA-'+crypto.randomUUID().toUpperCase();await env.DB.prepare('INSERT INTO registrations(id,receipt,name,email,part1,part2,bring_masu,amount,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(v.id,receipt,v.name.trim(),v.email.trim(),Number(v.part1),Number(v.part2),Number(v.bringMasu),amount(v),v.note,new Date().toISOString()).run();return json(await env.DB.prepare('SELECT receipt,amount FROM registrations WHERE id=?').bind(v.id).first(),201)}if(url.pathname==='/api/admin/registrations'&&req.method==='GET'){if(!await authorized(req,env))return fail(403,'閲覧権限がありません');const {results}=await env.DB.prepare('SELECT receipt,name,email,part1,part2,bring_masu,amount,note,created_at FROM registrations ORDER BY created_at DESC').all();if(url.searchParams.get('format')==='csv'){const fields=['receipt','name','email','part1','part2','bring_masu','amount','note','created_at'];return new Response('\uFEFF'+[fields.map(csvCell).join(','),...results.map(r=>fields.map(k=>csvCell(r[k])).join(','))].join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="club-kiara.csv"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}return json({registrations:results})}if(url.pathname.startsWith('/api/'))return fail(404,'Not found');return env.ASSETS.fetch(req)}catch{return fail(500,'現在受付処理ができません。時間をおいて再度お試しください。')}}};

// ARTEMIS_VAMOS_20270116_START
// Embedded into public/_worker.js in advanced mode. The other event keeps its own handler.
const vamosEvent = (() => {
  const base = '/nagoya-osaka/';
  const members = [
    'アテナ・シオリ','ペルセウス・ツカサちゃん','カシオペア・キアラ','ユニコーン・リョーカ',
    'ヴィエルジュ・ミユ','セリナ・エンジェル','アクエリアス・イオリ'
  ];
  const table = 'artsuba_nagoya_20270116';
  const rates = [16000,6000];
  const schema = [
    `CREATE TABLE IF NOT EXISTS ${table} (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT UNIQUE NOT NULL,
      receipt TEXT UNIQUE NOT NULL, nick TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE,
      handle TEXT NOT NULL COLLATE NOCASE, member TEXT NOT NULL, message TEXT NOT NULL,
      card INTEGER NOT NULL CHECK(card IN (0,1)), amount INTEGER NOT NULL,
      received_at TEXT NOT NULL, UNIQUE(handle,email),
      CHECK((card=0 AND amount=16000) OR (card=1 AND amount=6000))
    )`,
    'CREATE TABLE IF NOT EXISTS artsuba_nagoya_limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_ms INTEGER NOT NULL)'
  ];
  const prepared = new WeakSet();
  async function ensureTables(db) {
    if(prepared.has(db)) return;
    // Do not reuse a pending Cloudflare I/O promise across requests.
    await db.batch(schema.map(sql=>db.prepare(sql)));
    prepared.add(db);
  }
  function response(data,status=200,extra={}) {
    return Response.json(data,{status,headers:{
      'Cache-Control':'private, no-store, max-age=0',
      'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
      'Referrer-Policy':'same-origin',...extra
    }});
  }
  const error=(message,code=400)=>response({error:message},code);
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  function parseEntry(v) {
    if(!v || typeof v!=='object' || v.attending!==true || typeof v.usingCard!=='boolean'
        || !['id','nick','email','handle','member','message'].every(k=>typeof v[k]==='string')
        || !uuid.test(v.id) || !v.member || v.member.length>60 || v.website) return null;
    const nick=v.nick.trim(), email=v.email.trim(), handle=v.handle.trim().replace(/^[@＠]/u,'');
    const message=v.message.trim();
    if(!nick || nick.length>40 || /[\x00-\x1f\x7f]/.test(nick) || email.length>254
      || !/^[^@\s\x00-\x1f\x7f]+@[^@\s\x00-\x1f\x7f]+\.[^@\s\x00-\x1f\x7f]+$/u.test(email)
      || !/^[A-Za-z0-9_]{1,15}$/.test(handle) || message.length>300 || message.includes('\x00')) return null;
    const card=Number(v.usingCard);
    return {id:v.id,nick,email,handle:'@'+handle,member:v.member,message,card,amount:rates[card]};
  }
  async function limit(db,req) {
    const now=Date.now(),slot=Math.floor(now/600000);
    const ip=req.headers.get('CF-Connecting-IP');
    if(!ip)return true;
    const bytes=new TextEncoder().encode('artsuba/nagoya/'+slot+'/'+ip);
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    const bucket=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    const [,hit]=await db.batch([
      db.prepare('DELETE FROM artsuba_nagoya_limits WHERE until_ms <= ?').bind(now),
      db.prepare('INSERT INTO artsuba_nagoya_limits(bucket,hits,until_ms) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits').bind(bucket,(slot+1)*600000)
    ]);
    return hit.results[0].hits<=60;
  }
  const closed=env=>env.VAMOS_CLOSED==='1' || Date.now()>=Date.parse('2027-01-16T18:00:00+09:00');
  async function availability(req,env) {
    if(req.method!=='GET')return error('送信方法をご確認ください。',405);
    if(closed(env))return response({open:false});
    await ensureTables(env.DB);
    // Check the actual table without reading or creating any guest records.
    await env.DB.prepare(`SELECT 1 FROM ${table} LIMIT 0`).all();
    return response({open:true,members});
  }
  async function submit(req,env,url) {
    if(req.method!=='POST')return error('送信方法をご確認ください。',405);
    if(req.headers.get('Origin')!==url.origin || !/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))
      return error('応募ページからもう一度お試しください。',403);
    if(Number(req.headers.get('Content-Length'))>8192)return error('入力が長すぎます。',413);
    const reader=req.body?.getReader();
    if(!reader)return error('入力内容をご確認ください。');
    const raw=new Uint8Array(8192);
    let pos=0;
    for(;;) {
      const {done,value}=await reader.read();
      if(done)break;
      if(pos+value.length>raw.length){await reader.cancel();return error('入力が長すぎます。',413)}
      raw.set(value,pos);pos+=value.length;
    }
    let input;
    try{input=parseEntry(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw.subarray(0,pos))))}catch{}
    if(!input)return error('必須項目と入力内容をご確認ください。');
    const {id,nick,email,handle,member,message,card,amount}=input;
    const db=env.DB;
    await ensureTables(db);
    if(!await limit(db,req))return error('しばらく時間をおいてからお試しください。',429);
    // Unique request ID handles retries, the contact pair handles accidental second submissions.
    const duplicate=()=>error('同じ内容ですでに応募されている可能性があります。受付番号をご確認ください。変更は公式Xへご相談ください。',409);
    const previous=async()=>{
      const row=await db.prepare(`SELECT * FROM ${table} WHERE request_id=?`).bind(id).first();
      if(!row)return null;
      if(['nick','email','handle','member','message','card','amount'].some(k=>row[k]!==input[k]))return duplicate();
      return response({receipt:row.receipt,amount:row.amount});
    };
    if(closed(env))return await previous() || error('このオフ会の応募受付は終了しました。',410);
    // A previously accepted request keeps its receipt, even if the choices have changed.
    if(!members.includes(member))return await previous() || error('このメンバーは現在選択できません。「入力内容を修正する」から別のメンバーをお選びください。');
    const receipt='VA-'+crypto.randomUUID().replaceAll('-','').slice(0,14).toUpperCase();
    const record=await db.prepare(`INSERT INTO ${table}
        (request_id,receipt,nick,email,handle,member,message,card,amount,received_at)
        VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING receipt,amount`)
      .bind(id,receipt,nick,email,handle,member,message,card,amount,new Date().toISOString()).first();
    if(record)return response({receipt:record.receipt,amount:record.amount},201);
    return await previous() || duplicate();
  }
  async function roster(req,env,url) {
    if(req.method!=='GET')return error('送信方法をご確認ください。',405);
    if(!env.DB || !await authorized(req,env))return error('運営アカウントでログインしてください。',403);
    const db=env.DB;
    await ensureTables(db);
    const after=Number(url.searchParams.get('after')||0);
    if(!Number.isSafeInteger(after)||after<0)return error('表示範囲をご確認ください。');
    const {results}=await db.prepare(`SELECT seq,receipt,nick,handle,member,card,amount,received_at
      FROM ${table} WHERE seq>? ORDER BY seq ASC LIMIT 201`).bind(after).all();
    return response({entries:results.slice(0,200),next:results.length>200?results[199].seq:null});
  }
  async function handleEvent(req,env,url) {
    const path=url.pathname;
    if(path===base.slice(0,-1)||path===base+'admin')return Response.redirect(url.origin+path+'/'+url.search,308);
    if(path===base+'api/availability')return await availability(req,env);
    if(path===base+'api/entries')return await submit(req,env,url);
    if(path===base+'api/roster')return await roster(req,env,url);
    if(path.startsWith(base+'api/'))return error('このページはありません。',404);
    if(!['GET','HEAD'].includes(req.method))return error('送信方法をご確認ください。',405);
    const asset=await env.ASSETS.fetch(req);
    const h=new Headers(asset.headers);
    h.set('X-Content-Type-Options','nosniff');
    h.set('Referrer-Policy','no-referrer');
    h.set('X-Frame-Options','DENY');
    h.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    if(h.get('Content-Type')?.includes('text/html')){
      h.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
      h.set('Cache-Control',path.startsWith(base+'admin/')?'private, no-store':'no-cache');
    }
    return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers:h});
  }
  return async (req,env,url)=>{
    try {return await handleEvent(req,env,url)}
    catch {return error('現在接続できません。時間をおいてもう一度お試しください。',503)}
  };
})();
// ARTEMIS_VAMOS_20270116_END
