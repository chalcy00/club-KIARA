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
export default {async fetch(req,env){const url=new URL(req.url);try{if(['/api/admin/login','/api/admin/setup','/api/admin/logout'].includes(url.pathname))return await authRoute(req,env,url);if(url.pathname==='/api/registrations'&&req.method==='POST'){if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail(403,'送信元を確認できません');const raw=await req.text();if(raw.length>12000)return fail(413,'入力が長すぎます');let v;try{v=JSON.parse(raw)}catch{return fail(400,'入力形式が正しくありません')}if(!valid(v))return fail(400,'入力内容をご確認ください');const existing=await env.DB.prepare('SELECT receipt,amount FROM registrations WHERE id=?').bind(v.id).first();if(existing)return json(existing);const ip=req.headers.get('CF-Connecting-IP')||'unknown';const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip+'|'+Math.floor(Date.now()/600000)));const key=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');const hits=await env.DB.prepare('INSERT INTO submission_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind(key,Date.now()+600000).first();if(hits.hits>10)return fail(429,'時間をおいて再度お試しください');await env.DB.prepare('DELETE FROM submission_limits WHERE expires_at<?').bind(Date.now()).run();const receipt='KIARA-'+crypto.randomUUID().toUpperCase();await env.DB.prepare('INSERT INTO registrations(id,receipt,name,email,part1,part2,bring_masu,amount,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(v.id,receipt,v.name.trim(),v.email.trim(),Number(v.part1),Number(v.part2),Number(v.bringMasu),amount(v),v.note,new Date().toISOString()).run();return json(await env.DB.prepare('SELECT receipt,amount FROM registrations WHERE id=?').bind(v.id).first(),201)}if(url.pathname==='/api/admin/registrations'&&req.method==='GET'){if(!await authorized(req,env))return fail(403,'閲覧権限がありません');const {results}=await env.DB.prepare('SELECT receipt,name,email,part1,part2,bring_masu,amount,note,created_at FROM registrations ORDER BY created_at DESC').all();if(url.searchParams.get('format')==='csv'){const fields=['receipt','name','email','part1','part2','bring_masu','amount','note','created_at'];return new Response('\uFEFF'+[fields.map(csvCell).join(','),...results.map(r=>fields.map(k=>csvCell(r[k])).join(','))].join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="club-kiara.csv"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}return json({registrations:results})}if(url.pathname.startsWith('/api/'))return fail(404,'Not found');return env.ASSETS.fetch(req)}catch{return fail(500,'現在受付処理ができません。時間をおいて再度お試しください。')}}};
