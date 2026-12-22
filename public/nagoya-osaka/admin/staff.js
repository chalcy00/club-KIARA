'use strict';
const select=s=>document.querySelector(s);
const login=select('#staff-login'), panel=select('#dashboard'), notice=select('#notice');
const results=select('#guest-table tbody'), query=select('#guest-query'), filter=select('#guest-filter');
const refresh=select('#refresh');
const yen=n=>'¥'+n.toLocaleString('ja-JP');
const members=[
  'アテナ・シオリ','ペルセウス・ツカサちゃん','カシオペア・キアラ','ユニコーン・リョーカ',
  'ヴィエルジュ・ミユ','セリナ・エンジェル','アクエリアス・イオリ'
];
query.placeholder='ニックネーム・XのID・受付番号';
query.setAttribute('aria-label','ニックネーム・XのID・受付番号で検索');
const normalize=v=>v.normalize('NFKC').trim().toLowerCase();
let allRows=[],epoch=0;
function write(parent,tag,value,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  el.textContent=value;
  parent.append(el);
  return el;
}
function renderList(){
  const term=normalize(query.value);
  const matches=allRows.filter(row=>(!filter.value||row.member===filter.value)
    &&(!term||[row.nick,row.handle,row.receipt].some(s=>normalize(s).includes(term))));
  const rows=document.createDocumentFragment();
  for(const row of matches){
    const tr=document.createElement('tr');
    const left=write(tr,'td',row.nick);
    write(left,'span',row.receipt,'ref');
    write(tr,'td',row.handle).translate=false;
    const right=write(tr,'td',row.member);
    write(right,'span',(row.card?'カード利用':'通常')+'　'+yen(row.amount),'plan');
    rows.append(tr);
  }
  results.replaceChildren(rows);
  select('#guest-count').textContent=matches.length===allRows.length?allRows.length+'名':matches.length+'名 / 全'+allRows.length+'名';
  select('.guest-tools').hidden=!allRows.length;
  select('#guest-table').hidden=!matches.length;
  select('#no-guests').hidden=!!matches.length;
  select('#no-guests').textContent=allRows.length?'該当する応募者がいません。条件を変更してください。':'まだ応募はありません。';
}
function renderTotals(){
  const totals=[{n:0,amount:0},{n:0,amount:0}],counts=new Map(members.map(n=>[n,0]));
  for(const row of allRows){
    const group=totals[row.card];
    group.n++; group.amount+=row.amount;
    counts.set(row.member,(counts.get(row.member)||0)+1);
  }
  for(const [idx,key] of ['normal','card'].entries()){
    select('#'+key+'-count').textContent=totals[idx].n+'名';
    select('#'+key+'-total').textContent=yen(totals[idx].amount);
  }
  select('#total-people').textContent=allRows.length+'名';
  select('#total-amount').textContent=yen(totals[0].amount+totals[1].amount);
  const list=select('#by-member');
  // Older choices stay searchable only when they occur in saved entries.
  const selected=filter.value;
  filter.replaceChildren(filter.options[0],...Array.from(counts.keys(),n=>new Option(n,n)));
  filter.value=counts.has(selected)?selected:'';
  list.replaceChildren();
  for(const [label,n] of counts){write(list,'dt',label);write(list,'dd',n+'名')}
  renderList();
}
function clearView(){
  ++epoch;
  panel.hidden=true;
  allRows=[];
  query.value=filter.value='';
  renderTotals();
  select('#updated').textContent='';
  select('#member-results').open=false;
  login.reset();
}
function promptLogin(message=''){
  clearView();
  login.hidden=false;
  notice.textContent=message;
}
async function request(path,body){
  const ctl=new AbortController(), stop=setTimeout(()=>ctl.abort(),20000);
  try{
    const r=await fetch(path,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:ctl.signal,
        ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    if(!r.headers.get('content-type')?.includes('application/json'))throw new Error();
    const data=await r.json();
    return {ok:r.ok,status:r.status,data};
  }finally{clearTimeout(stop)}
}
async function loadData(silent=false){
  const current=++epoch;
  refresh.disabled=true;
  let after=0;
  const collected=[];
  try{
    do{
      const r=await request('../api/roster?after='+after);
      if(current!==epoch)return;
      if(r.status===403){
        promptLogin(silent?'':'ログインの有効期限が切れました。もう一度ログインしてください。');return;
      }
      if(!r.ok || !Array.isArray(r.data.entries))throw new Error();
      collected.push(...r.data.entries);
      if(r.data.next!==null&&(!Number.isSafeInteger(r.data.next)||r.data.next<=after))throw new Error();
      after=r.data.next;
    }while(after!==null);
    allRows=collected.reverse();
    renderTotals();
    notice.textContent='';
    login.hidden=true;
    panel.hidden=false;
    select('#updated').textContent='更新　'+new Date().toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  }catch{
    if(current===epoch)promptLogin('集計を読み込めませんでした。通信状況を確認して再読み込みしてください。');
  }finally{refresh.disabled=false}
}
login.addEventListener('submit',async e=>{
  e.preventDefault();
  const button=login.querySelector('button');
  const current=++epoch;
  button.disabled=true;
  notice.textContent='ログインしています…';
  try{
    const r=await request('/api/admin/login',{email:select('#email').value.trim(),password:select('#password').value});
    if(current!==epoch)return;
    if(!r.ok){notice.textContent=r.status===429?'時間をおいてからお試しください。':'ログインできませんでした。メールアドレスとパスワードをご確認ください。';return}
    login.reset();
    await loadData();
  }catch{if(current===epoch)notice.textContent='接続できませんでした。時間をおいてから再度お試しください。'}
  finally{button.disabled=false;select('#password').value=''}
});
select('#logout').addEventListener('click',async()=>{
  clearView();
  notice.textContent='ログアウトしています…';
  try{
    if(!(await request('/api/admin/logout',{})).ok)throw new Error();
    promptLogin('ログアウトしました。');
  }catch{promptLogin('ログアウトを確認できませんでした。再読み込みして、もう一度ログアウトしてください。')}
});
query.addEventListener('input',renderList);
filter.addEventListener('change',renderList);
refresh.addEventListener('click',()=>loadData());
window.addEventListener('pagehide',clearView);
window.addEventListener('pageshow',event=>{if(event.persisted)loadData(true)});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&!panel.hidden){clearView();notice.textContent='ログイン状態を確認しています…'}
  else if(!document.hidden&&login.hidden&&panel.hidden)loadData(true);
});
loadData(true);
