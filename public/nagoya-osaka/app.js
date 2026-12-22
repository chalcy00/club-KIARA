'use strict';
const one = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const hero = one('.hero');
const slides = all('.view');
const thumbs = all('.shot');
const motion = one('#motion');
const circle = one('.progress');
const caption = one('.caption');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = one('#entry');
const menu = one('#navigation');
const menuButton = one('.menu-trigger');
const places = [
  {place:'アルテミスの翼', script:'Artemis', start:'scale(1)', end:'scale(1.009)'},
  {place:'名古屋城', script:'Nagoya', start:'scale(1.004)', end:'scale(1.058)'},
  {place:'東海道新幹線', script:'Express', start:'translateX(2.8%) scale(1.076)', end:'translateX(-2%) scale(1.07)'},
  {place:'道頓堀', script:'Osaka', start:'scale(1.062)', end:'scale(1.003)'}
];
let active = 0;
let paused = reduce.matches;
let visible = true;
const duration = () => active===0 ? 14500 : 6200;
let timer;
const pans = [];
let clearPrior;
let pending = 0;
const playback = () => {
  const enabled = !paused && !document.hidden && visible && !dialog.open;
  motion.classList.toggle('stopped', paused);
  hero.classList.toggle('still',!enabled);
  const text = paused ? '背景の自動再生を開始' : '背景を一時停止';
  motion.setAttribute('aria-label',text);
  motion.title = text;
  caption.setAttribute('aria-live', paused ? 'polite' : 'off');
  [timer,...pans].forEach(a => {
    if (!a || a.playState === 'finished' || a.playState === 'idle') return;
    if (enabled && a.playState !== 'running') a.play();
    if (!enabled && a.playState === 'running') a.pause();
  });
};
function animateScene() {
  timer?.cancel();
  const ms=duration();
  timer = circle.animate([{strokeDashoffset:'100'}, {strokeDashoffset:'0'}],{duration:ms,fill:'forwards'});
  timer.onfinish = () => { if(!paused) show(active+1); };
  const pic = slides[active].querySelector('img');
  const {start,end} = places[active];
  pans[active]?.cancel();
  if (!reduce.matches) {
    pans[active] = pic.animate([{transform:start},{transform:end}],{duration:ms+1250,fill:'forwards',easing:'linear'});
  }
  playback();
}
async function show(number) {
  const target = (number + places.length) % places.length;
  const request = ++pending;
  if (active === target) return;
  const image = slides[target].querySelector('img');
  if (!image.complete) {try {await image.decode()} catch {}}
  if (pending !== request) return;
  hero.classList.toggle("manual",paused);
  const previous = active;
  active = target;
  hero.classList.toggle('is-cover',active===0);

  clearTimeout(clearPrior);
  slides.forEach((s,i)=>{
    s.classList.toggle('view-fade',i===previous);
    s.classList.toggle('view-active',i===target);
    thumbs[i].setAttribute('aria-pressed',String(i===target));
  });
  clearPrior = setTimeout(()=>{
    slides[previous].classList.remove('view-fade');
    pans[previous]?.cancel();
  },reduce.matches ? 0 : (paused ? 560 : 1250));
  one('.script').textContent=places[active].script;
  one('.where span').textContent=places[active].place;
  if (!reduce.matches) caption.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:650,easing:'ease-out'});
  animateScene();
}
function pick(i) {
  paused = true;
  playback();
  show(i);
}
thumbs.forEach((button,i)=>{
  button.addEventListener('click',()=>pick(i));
  button.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const next=(i+(e.key==='ArrowLeft'?-1:1)+thumbs.length)%thumbs.length;
    pick(next);
    thumbs[next].focus({preventScroll:true});
  });
});
motion.addEventListener('click',()=>{
  paused=!paused;
  if (!paused && timer.playState==='finished') show(active+1);
  playback();
});
document.addEventListener('visibilitychange',playback);
reduce.addEventListener('change',()=>{paused=reduce.matches;animateScene()});
new IntersectionObserver(([entry])=>{visible = entry.isIntersecting;playback()}).observe(hero);
let startTouch;
hero.addEventListener('touchstart',e=>{
  startTouch = e.touches.length===1 && !e.target.closest('a,button,nav') ? e.touches[0] : null;
},{passive:true});
hero.addEventListener('touchend',e=>{
  if (!startTouch || e.touches.length) return;
  const end = e.changedTouches[0];
  const dx=end.clientX - startTouch.clientX, dy=end.clientY - startTouch.clientY;
  startTouch=null;
  if(Math.abs(dx)>54 && Math.abs(dx)>Math.abs(dy)*1.6) pick(active+(dx<0?1:-1));
},{passive:true});
hero.addEventListener('touchcancel',()=>{startTouch=null},{passive:true});
animateScene();

function setMenu(open) {
  menu.classList.toggle('open',open);
  menuButton.setAttribute('aria-expanded',String(open));
  menuButton.setAttribute('aria-label',open?'メニューを閉じる':'メニューを開く');
}
menuButton.addEventListener('click',()=>setMenu(!menu.classList.contains('open')));
menu.addEventListener('click',e=>{if (e.target.closest('a,button')) setMenu(false)});
document.addEventListener('click',e=>{if(!e.target.closest('.topbar'))setMenu(false)});
document.addEventListener('keydown',e=>{
  if (e.key==='Escape' && menu.classList.contains('open')) {setMenu(false);menuButton.focus();}
});
document.addEventListener('focusin',e=>{if(!e.target.closest('.topbar') && menu.classList.contains('open'))setMenu(false)});

// Application for one attendee
const form = one('#application');
const nick = one('#nick'), mail = one('#mail'), xId = one('#x-id'), message = one('#message');
const member = one('#member');
const requiredFields = [nick,mail,xId,member];
const entryInfo = one('.entry-info');
const locationInfo = one('.venue-notice').cloneNode(true);
locationInfo.className = '';
one('#entry-details').append(one('.pass .price-list').cloneNode(true), locationInfo);
one('.estimate-note').before(one('.pass .cash-only').cloneNode(true));
const heading = one('#form-title');
const pages = [one('#edit'),one('#confirm'),one('#finished')];
const titles = ['オフ会応募フォーム','応募内容の確認','応募受付完了'];
const sendButton=one('#finish'),sendError=one('#send-error');
let busy=false;
let lastAttempt=null;
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
function step(n){
  pages.forEach((p,i)=>p.hidden=i!==n);
  form.hidden=n===2;
  sendError.textContent='';
  if(n!==2){
    one('#receipt').textContent='';
    one('#paid-amount').textContent='';
  }
  entryInfo.hidden=n===2;
  entryInfo.open=n===1;
  heading.textContent = titles[n];
  dialog.scrollTop = 0;
  if(dialog.open) heading.focus({preventScroll:true});
}
function error(field, text=''){
  one('#'+field.id+'-error').textContent=text;
  field.setAttribute('aria-invalid',String(!!text));
}
function reset() {
  form.reset();
  lastAttempt=null;
  sendError.textContent='';
  all('#confirm dd').forEach(el=>el.textContent='');
  requiredFields.forEach(field=>error(field));
  pendingEntry=null;
  displayAttendance();
}
let backFocus, availabilityCheck;
const singleNotice=one('#single-notice');
singleNotice.setAttribute('role','status');
function refreshMemberOptions(names){
  if(!Array.isArray(names) || !names.length || !names.every(n=>typeof n==='string' && n.trim()))return;
  const list=Array.from(new Set(names));
  if(member.length===list.length+1 && list.every((n,i)=>member.options[i+1].value===n))return;
  const chosen=member.value;
  member.replaceChildren(member.options[0],...list.map(n=>new Option(n,n)));
  member.value=list.includes(chosen)?chosen:'';
  if(chosen && !member.value)error(member,'お目当てのメンバーを選び直してください。');
}
async function checkAvailability(){
  availabilityCheck?.abort();
  const ctl=availabilityCheck=new AbortController();
  const timeout=setTimeout(()=>ctl.abort(),9000);
  singleNotice.textContent='お一人ずつご応募ください。';
  const current=()=>availabilityCheck===ctl && dialog.open && !busy && !one('#edit').hidden;
  try{
    const res=await fetch('./api/availability',{cache:'no-store',credentials:'omit',redirect:'error',signal:ctl.signal});
    if(!res.ok)throw new Error();
    const status=await res.json();
    if(typeof status.open!=='boolean')throw new Error();
    if(!current())return;
    if(status.open){
      refreshMemberOptions(status.members);
      singleNotice.textContent='受付中です。お一人ずつご応募ください。';
    }else{
      form.hidden=true;
      heading.textContent='応募受付は終了しました';
      heading.focus();
    }
  }catch{
    if(current())singleNotice.textContent='受付状況を確認できませんでした。時間をおいて、もう一度お試しください。';
  }finally{clearTimeout(timeout)}
}
all('[data-open]').forEach(b=>b.addEventListener('click',()=>{
  backFocus = b.closest('nav') && menuButton.offsetWidth ? menuButton : b;
  reset();
  dialog.showModal();
  step(0);
  checkAvailability();
  playback();
}));
one('#close').addEventListener('click',()=>{if(!busy)dialog.close()});
dialog.addEventListener('close',()=>{availabilityCheck?.abort();reset();step(0);playback();backFocus?.focus({preventScroll:true})});
dialog.addEventListener('click',e=>{
  if(busy || e.target !== dialog) return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
});

requiredFields.forEach(f=>f.addEventListener(f===member?'change':'input',()=>error(f)));
form.addEventListener('submit',e=>{
  e.preventDefault();
  if(one('#edit').hidden || attending()!=='yes')return;
  nick.value=nick.value.trim();
  mail.value=mail.value.trim();
  const handle=xId.value.trim().replace(/^[@＠]/u,'');
  const isValid=mail.validity.valid && /^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(mail.value);
  error(nick,!nick.value?'ニックネームを入力してください。':'');
  error(mail,!mail.value?'メールアドレスを入力してください。':!isValid?'メールアドレスの形式をご確認ください。':'');
  error(xId,!handle?'XのIDを入力してください。':!/^[A-Za-z0-9_]{1,15}$/.test(handle)
    ?'XのIDは半角英数字と「_」で15文字以内にしてください。':'');
  error(member,!member.value?'お目当てのメンバーを選択してください。':'');
  const fees=drawFee(true);
  if(!fees){choices[0].focus();return;}
  const invalid=requiredFields.find(f=>f.getAttribute('aria-invalid')==='true');
  if(invalid){invalid.focus();return;}

  xId.value='@'+handle;
  const values=[nick.value,mail.value,xId.value,member.value,'参加する（1名）',
    fees.usingCard?'使用する':'使用しない',yen(fees.price),message.value.trim()||'未入力'];
  all('#confirm dd').forEach((el,i)=>el.textContent=values[i]);
  const payload={attending:true,nick:nick.value,email:mail.value,handle:xId.value,member:member.value,usingCard:fees.usingCard,message:message.value.trim()};
  const signature=JSON.stringify(payload);
  if(lastAttempt?.signature!==signature) {
    const id=crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(Number(c)^(crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c)/4)))).toString(16));
    lastAttempt={signature,id};
  }
  pendingEntry={...payload,id:lastAttempt.id};
  step(1);
});
one('#revise').addEventListener('click',()=>{pendingEntry=null;step(0)});
sendButton.addEventListener('click',async()=>{
  if(busy || !pendingEntry || one('#confirm').hidden)return;
  busy=true;
  const block=[sendButton,one('#revise'),one('#close')];
  block.forEach(el=>el.disabled=true);
  sendButton.textContent='送信中…';
  sendError.textContent='';
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),18000);
  try{
    const res=await fetch('./api/entries',{
      method:'POST', body:JSON.stringify(pendingEntry),
      headers:{'Content-Type':'application/json'},signal:controller.signal,
      credentials:'omit',redirect:'error',cache:'no-store'
    });
    if(!res.headers.get('content-type')?.includes('application/json'))throw new Error();
    const result=await res.json();
    if(!res.ok){
      sendError.textContent=(typeof result?.error==='string' && result.error) || '送信できませんでした。時間をおいてもう一度お試しください。';
      sendError.focus();
      return;
    }
    if(!/^VA-[A-F0-9]{14}$/.test(result?.receipt) || result.amount!==(pendingEntry.usingCard?rates.discount:rates.standard))throw new Error();
    reset();
    one('#receipt').textContent=result.receipt;
    one('#paid-amount').textContent=yen(result.amount);
    step(2);
  }catch{
    sendError.textContent='受付結果を確認できませんでした。通信環境を確認し、画面を閉じずにもう一度送信してください。同じ内容は重複して登録されません。';
    sendError.focus();
  }finally{
    clearTimeout(timeout);
    busy=false;
    block.forEach(el=>el.disabled=false);
    sendButton.textContent='この内容で応募する';
  }
});
one('#return').addEventListener('click',()=>{dialog.close();hero.scrollIntoView()});
one('#cancel-entry').addEventListener('click',()=>dialog.close());

// One application always represents one person. The card changes the rate only.
const rates={
  standard:Number(one('.pass [data-standard]').dataset.standard),
  discount:Number(one('.pass [data-discount]').dataset.discount)
};
const yen=value=>'¥'+value.toLocaleString('ja-JP');
const choices=all('input[name="point-card"]');
const attending=()=>one('input[name="attending"]:checked')?.value;
let pendingEntry=null;
function displayAttendance(){
  const answer=attending();
  one('#attending-fields').hidden=answer!=='yes';
  one('#declined').hidden=answer!=='no';
  one('#single-notice').hidden=answer==='no';
  choices.forEach(r=>{
    r.disabled=answer!=='yes';
    if(r.disabled)r.checked=false;
  });
  drawFee();
}
function drawFee(validate=false){
  const selected=choices.find(r=>r.checked && !r.disabled);
  const missing=validate&&!selected;
  one('#point-choice').setAttribute('aria-invalid',String(missing));
  one('#card-error').textContent=missing?'ポイントカードの使用有無を選択してください。':'';
  one('.estimate-note').hidden=!selected;
  const usingCard=selected?.value==='yes';
  const price=usingCard?rates.discount:rates.standard;
  one('#amount').textContent=selected?yen(price):'—';
  one('#breakdown').hidden=!!selected;
  one('#breakdown').textContent='通常　'+yen(rates.standard)+'\nカード利用　'+yen(rates.discount);
  return selected?{usingCard,price}:null;
}
all('input[name="attending"]').forEach(r=>r.addEventListener('change',displayAttendance));
choices.forEach(r=>r.addEventListener('change',()=>drawFee()));
displayAttendance();


// The Worker is authoritative for closing time and the application fee.
if(Date.now()>=Date.parse('2027-01-16T18:00:00+09:00')){
  all('[data-open]').forEach(button=>{button.disabled=true;button.textContent='応募受付終了'});
}
