const API = 'https://script.google.com/macros/s/AKfycbxRIVU2M-Df2nbMw4fg9_vtxMFUGi_KRmrfa4EW1-NR5TUeIMihyJxQ313B9gUz154/exec';
const APP_VER=(function(){try{return new URL(document.currentScript.src).searchParams.get('v')||'';}catch(e){return '';}})();
let S = {
role:null, name:'', rooms:[], filter:'all',
room:null, status:null,
isInspector:false, batchMode:false, batchSelected:new Set(), batchAction:'status',
todayInspector:'',adminNames:[],
  crossInspection:false,
  maidFilter:'',
maidPasswordSet:false,
pendingLoginUser:null,
maidDetailDate:{},
lang:''
};
let timer = null;
const MAID_COLOR_MAP = {};
let _maidColorIdx = 0;
function getMaidColorIdx(name){
if(!name) return -1;
if(MAID_COLOR_MAP[name] === undefined) MAID_COLOR_MAP[name] = _maidColorIdx++ % 5;
return MAID_COLOR_MAP[name];
}
const $ = id => document.getElementById(id);

const KR = {
occupied:'재실 / Occupied',
uncleaned:'미정비 / Uncleaned',
cleaning:'정비중 / Cleaning',
inspection:'인스펙션필요 / Inspection',
vacant:'공실완료 / Vacant',
broken:'고장 / Broken',
  office:'사무실 / Office',
cleaned:'인스펙션필요 / Inspection'
};

const LANG={
  ko:{tabStatus:'상태변경',tabNote:'메모',tabHist:'이력',cleaning:'정비중',inspection:'인스펙션필요',vacant:'공실완료',save:'저장',logout:'로그아웃',enter:'입장하기',loading:'로딩 중...',processing:'처리 중...',authenticating:'인증 중...',notePlaceholder:'특이사항...',saveSuccess:'저장되었습니다',saveFail:'저장 실패',loadFail:'로드실패',error:'오류',myPassword:'내 비밀번호 설정/변경'},
  en:{tabStatus:'Status',tabNote:'Notes',tabHist:'History',cleaning:'Cleaning',inspection:'Inspection',vacant:'Vacant',save:'Save',logout:'Log out',enter:'Enter',loading:'Loading...',processing:'Processing...',authenticating:'Authenticating...',notePlaceholder:'Notes...',saveSuccess:'Saved',saveFail:'Save failed',loadFail:'Load failed',error:'Error',myPassword:'Set/Change my password'},
  mn:{tabStatus:'Төлөв өөрчлөх',tabNote:'Тэмдэглэл',tabHist:'Түүх',cleaning:'Цэвэрлэж байна',inspection:'Шалгалт шаардлагатай',vacant:'Дууссан',save:'Хадгалах',logout:'Гарах',enter:'Орох',loading:'Ачааллаж байна...',processing:'Боловсруулж байна...',authenticating:'Баталгаажуулж байна...',notePlaceholder:'Онцлог зүйл...',saveSuccess:'Хадгалагдлаа',saveFail:'Хадгалахад алдаа гарлаа',loadFail:'Ачаалахад алдаа гарлаа',error:'Алдаа',myPassword:'Миний нууц үг тохируулах/солих'},
};
function t(key){var l=(LANG[S.lang]&&LANG[S.lang][key])?LANG[S.lang][key]:null;return l!==null?l:(LANG.ko[key]||key);}
function applyMaidLang(){
  if(S.role!=='maid')return;
  var lb=$('logoutBtn');if(lb)lb.textContent=t('logout');
  var sc=document.querySelector('#statusBtnCleaning .sbLabel');if(sc)sc.textContent=t('cleaning');
  var si=document.querySelector('#statusBtnInspection .sbLabel');if(si)si.textContent=t('inspection');
  var sv=document.querySelector('#statusBtnVacant .sbLabel');if(sv)sv.textContent=t('vacant');
  var sb=$('modalSaveBtn');if(sb)sb.textContent=t('save')+' / Save';
  var tt=document.querySelector('#mTabs [data-tab=\"status\"]');if(tt)tt.textContent=t('tabStatus');
  var tn=document.querySelector('#mTabs [data-tab=\"note\"]');if(tn)tn.textContent=t('tabNote');
  var th=document.querySelector('#mTabs [data-tab=\"hist\"]');if(th)th.textContent=t('tabHist');
  var ni=$('noteInput');if(ni)ni.placeholder=t('notePlaceholder');
  var mp=$('maidPwBtn');if(mp)mp.textContent='\uD83D\uDD11 '+t('myPassword');
}

/* ── 메이드 화면 문구 (ko/en/mn) · 러시아어 제외 ── */
const MSTR={
  ko:{today:'오늘 현황',next:'다음 객실',start:'정비 시작',finish:'정비 완료',inspect:'점검하기',detail:'자세히 · 메모',queue:'대기 중',done:'공실완료',empty:'배정된 객실이 없습니다',emptySub:'객실이 배정되면 여기에 표시됩니다',allDone:'모든 객실이 완료되었습니다',left:'남은 객실 {n}개',foot:'객실을 누르면 상세와 메모를 볼 수 있습니다',floor:'{n}층',double:'더블',twin:'트윈',ocean:'오션뷰',city:'시티뷰',sfx:'님',unassigned:'미배정 객실',unassignedSub:'관리자가 배정하면 알림이 옵니다',viewOnly:'배정되지 않은 객실은 볼 수만 있습니다',kTurnover:'당일 회전',kCheckout:'퇴실',kInspect:'점검만',ord:'{n}번째',nAssigned:'객실 {n}개가 배정되었습니다',nUncleaned:'정비할 객실 {n}개',roomAssigned:'{n}호 배정됨',roomUncleaned:'{n}호 정비 필요'},
  en:{today:'Today',next:'Next room',start:'Start cleaning',finish:'Finished cleaning',inspect:'Inspect',detail:'Details & notes',queue:'Up next',done:'Vacant',empty:'No rooms assigned',emptySub:'Rooms will appear here once assigned',allDone:'All rooms are done',left:'{n} rooms left',foot:'Tap a room for details and notes',floor:'Floor {n}',double:'Double',twin:'Twin',ocean:'Ocean view',city:'City view',sfx:'',unassigned:'Unassigned rooms',unassignedSub:'You will be notified when an admin assigns one',viewOnly:'Unassigned rooms are view only',kTurnover:'Same-day turnover',kCheckout:'Checkout',kInspect:'Inspect only',ord:'#{n}',nAssigned:'{n} rooms assigned to you',nUncleaned:'{n} rooms to clean',roomAssigned:'Room {n} assigned',roomUncleaned:'Room {n} needs cleaning'},
  mn:{today:'Өнөөдөр',next:'Дараагийн өрөө',start:'Цэвэрлэгээг эхлэх',finish:'Цэвэрлэж дууслаа',inspect:'Шалгах',detail:'Дэлгэрэнгүй · тэмдэглэл',queue:'Дараагийн өрөөнүүд',done:'Дууссан',empty:'Танд өрөө оноогдоогүй байна',emptySub:'Өрөө оноогдсоны дараа энд харагдана',allDone:'Бүх өрөө дууслаа',left:'{n} өрөө үлдсэн',foot:'Дэлгэрэнгүй, тэмдэглэл харахын тулд өрөөг дарна уу',floor:'{n}-р давхар',double:'Давхар ор',twin:'Хоёр ор',ocean:'Далайн үзэмжтэй',city:'Хотын үзэмжтэй',sfx:'',unassigned:'Хуваарилаагүй өрөөнүүд',unassignedSub:'Админ хуваарилвал мэдэгдэл ирнэ',viewOnly:'Хуваарилаагүй өрөөг зөвхөн харах боломжтой',kTurnover:'Өнөөдөр зочин орно',kCheckout:'Зочин гарсан',kInspect:'Зөвхөн шалгах',ord:'{n}-р ээлж',nAssigned:'{n} өрөө танд хуваарилагдлаа',nUncleaned:'Цэвэрлэх {n} өрөө',roomAssigned:'{n} өрөө хуваарилагдлаа',roomUncleaned:'{n} өрөө цэвэрлэх шаардлагатай'}
};
const STL={
  ko:{uncleaned:'미정비',cleaning:'정비중',inspection:'인스펙션필요',vacant:'공실완료'},
  en:{uncleaned:'Uncleaned',cleaning:'Cleaning',inspection:'Inspection',vacant:'Vacant'},
  mn:{uncleaned:'Цэвэрлээгүй',cleaning:'Цэвэрлэж байна',inspection:'Шалгалт шаардлагатай',vacant:'Дууссан'}
};
function curLang(){return (S.role==='maid'&&MSTR[S.lang])?S.lang:'ko';}
function ms(key,n){var v=(MSTR[curLang()]||MSTR.ko)[key];if(v===undefined)v=MSTR.ko[key]||key;return String(v).replace('{n}',n===undefined?'':n);}
function stL(st){st=(st==='cleaned')?'inspection':st;var m=STL[curLang()]||STL.ko;return m[st]||(typeof SHORT_KR!=='undefined'?SHORT_KR[st]:'')||st||'';}
function roomSub(room,short){
  var parts=[];var f=Math.floor(parseInt(String(room.roomNo),10)/100);
  if(f)parts.push(ms('floor',f));
  var c=String(room.typeCode||'').toUpperCase();
  if(c[2]==='D')parts.push(ms('double'));else if(c[2]==='T')parts.push(ms('twin'));
  if(!short){if(c[3]==='O')parts.push(ms('ocean'));else if(c[3]==='C')parts.push(ms('city'));}
  return parts.join(' · ');
}
/* ── 오늘 배정 계획(DailyPlan): 메이드 화면의 종류 태그·순서. 실패하거나 오늘 데이터가 없으면 기존 화면 그대로 ── */
const DP_KIND_KEY={turnover:'kTurnover',checkoutOnly:'kCheckout',arrivalOnly:'kInspect'};
let _dpPlan=null,_dpSig='',_dpBusy=false,_dpAt=0;
function dpToday(){try{return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});}catch(e){return '';}}
function dpGet(roomNo){
  if(!_dpPlan||!_dpPlan.date||_dpPlan.date!==dpToday())return null;
  return _dpPlan.map[String(roomNo).trim().replace(/^0+(?=\d)/,'')]||null;
}
/* 순서는 계획의 담당 메이드가 지금 로그인한 메이드일 때만 의미가 있다(배정이 바뀐 객실은 태그만) */
function dpOrder(it){
  if(!it||!(it.order>0))return 0;
  var me=String(S.name||'').trim().toLowerCase();
  var owners=String(it.maid||'').split(',').map(function(n){return n.trim().toLowerCase();});
  return me&&owners.indexOf(me)!==-1?it.order:0;
}
function dpKindTag(it){
  if(!it||!DP_KIND_KEY[it.kind])return '';
  return '<span class="hk-kind k-'+it.kind+'">'+esc(ms(DP_KIND_KEY[it.kind]))+'</span>';
}
async function loadDailyPlan(){
  if(S.role!=='maid'||_dpBusy)return;
  _dpBusy=true;
  try{
    var r=await api({action:'getDailyPlan'});
    var today=dpToday();
    if(r&&r.ok&&Array.isArray(r.items)&&r.date&&r.date===today){
      var map={};
      r.items.forEach(function(it){
        if(!it||!DP_KIND_KEY[it.kind])return;
        var no=String(it.roomNo==null?'':it.roomNo).trim().replace(/^0+(?=\d)/,'');
        if(!no)return;
        var o=parseInt(it.order,10);
        map[no]={kind:it.kind,order:(isNaN(o)||o<0)?0:o,maid:String(it.maid||'')};
      });
      _dpPlan={date:r.date,map:map};
    }else if(r&&r.ok){
      _dpPlan=null;              /* 서버 날짜가 다르거나 형식이 다르면 표시하지 않음 */
    }else if(_dpPlan&&_dpPlan.date!==today){
      _dpPlan=null;              /* 조회 실패: 오늘 계획이면 유지, 지난 날짜면 버림 */
    }
    _dpAt=Date.now();
  }catch(e){
    if(_dpPlan&&_dpPlan.date!==dpToday())_dpPlan=null;
  }finally{_dpBusy=false;}
  var sig=_dpPlan?JSON.stringify(_dpPlan):'';
  if(sig!==_dpSig){_dpSig=sig;if(S.role==='maid'&&$('app')&&$('app').style.display==='flex'){try{render();}catch(e){}}}
}
setInterval(function(){
  if(S.role!=='maid'||document.hidden)return;
  if(Date.now()-_dpAt<55000)return;
  loadDailyPlan();
},15000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&S.role==='maid'&&Date.now()-_dpAt>20000)loadDailyPlan();});
function applyLangUi(){
  var code=curLang();
  document.documentElement.lang=code;
  var el=$('langBtnCode');if(el)el.textContent=code.toUpperCase();
}
function openLangPick(){
  var cur=(S.lang&&MSTR[S.lang])?S.lang:'mn';
  document.querySelectorAll('#langPickModal .lang-pick-btn').forEach(function(b){b.setAttribute('aria-checked',b.getAttribute('data-lang')===cur?'true':'false');});
  var cl=$('langClose');if(cl)cl.classList.toggle('show',!!(S.lang&&MSTR[S.lang]));
  $('langPickModal').classList.add('open');
}
function pickMaidLang(code){
  S.lang=code;
  sessionStorage.setItem('hk_maid_lang',code);
  api({action:'setMaidLang',name:S.name,lang:code});
  $('langPickModal').classList.remove('open');
  applyLangUi();
  if($('app').style.display==='flex'){applyMaidLang();render();}else go();
}

const KR_CHAT = {
occupied:'재실', uncleaned:'미정비', cleaning:'정비중',
inspection:'인스펙션필요', vacant:'공실완료', broken:'고장', office:'사무실'
};

function bedBadge(typeCode) {
if (!typeCode || typeCode.length < 3) return '';
const c = typeCode[2].toUpperCase();
if (c === 'T') return '<span class="bed-badge bed-twin">Twin</span>';
if (c === 'D') return '<span class="bed-badge bed-double">Double</span>';
return '';
}

function showLoad(m){$('loadingOv').style.display='flex';$('loadingMsg').textContent=m||'처리 중...';}
function hideLoad(){$('loadingOv').style.display='none';}
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500);}

async function api(p){
try{
const r=await fetch(API,{method:'POST',redirect:'follow',body:JSON.stringify(AUTH.decorate(p))});
const j=JSON.parse(await r.text());if(j&&j.code==='AUTH_REQUIRED')AUTH.denied();return j;
}catch(e){return{ok:false,error:String(e)};}
}

async function loadAdminNames(force){
if(!force&&S.adminNames&&S.adminNames.length)return S.adminNames;
try{
const r=await api({action:'getAdmins'});
if(r&&r.ok&&Array.isArray(r.admins)){S.adminNames=r.admins.map(String);}
}catch(e){}
return S.adminNames||[];
}

function isUnassignedPending(x){
  return !!x&&!(x.maidName&&String(x.maidName).trim())&&(x.status==='uncleaned');
}
function maidOwns(x){
  return !!(x&&x.maidName&&String(x.maidName).split(',').map(function(n){return n.trim().toLowerCase();}).includes(String(S.name||'').toLowerCase()));
}
let _prevMaidMap=null;
function detectMaidAlerts(newRooms){
  if(S.role!=='maid')return;
  const cur={};
  newRooms.forEach(function(r){cur[String(r.roomNo)]={mine:maidOwns(r),st:(r.status==='cleaned'?'inspection':r.status)};});
  if(_prevMaidMap===null){_prevMaidMap=cur;return;}
  const assigned=[];const uncleaned=[];
  Object.keys(cur).forEach(function(no){
    const c=cur[no],p=_prevMaidMap[no];
    if(!p||!c.mine)return;
    if(!p.mine){assigned.push(no);}
    else if(c.st==='uncleaned'&&p.st!=='uncleaned'){uncleaned.push(no);}
  });
  _prevMaidMap=cur;
  if(!assigned.length&&!uncleaned.length)return;
  try{playStatusAlert();}catch(e){}
  const title=assigned.length?(assigned.length===1?ms('roomAssigned',assigned[0]):ms('nAssigned',assigned.length)):(uncleaned.length===1?ms('roomUncleaned',uncleaned[0]):ms('nUncleaned',uncleaned.length));
  const sub=(assigned.length&&uncleaned.length)?ms('nUncleaned',uncleaned.length):'';
  showMaidNoticePopup(title,sub);
}
function showMaidNoticePopup(title,sub){
  const pop=document.createElement('div');
  pop.className='room-change-popup';
  pop.setAttribute('role','status');
  pop.style.cssText='position:fixed;bottom:80px;right:16px;left:16px;margin:0 auto;max-width:320px;z-index:9999;background:#10242E;border:1px solid #6FD3A6;border-left:4px solid #6FD3A6;border-radius:12px;padding:14px 16px;box-shadow:0 4px 24px rgba(0,0,0,.55);animation:rcpSlideIn .28s cubic-bezier(.16,1,.3,1);cursor:pointer;display:flex;flex-direction:column;gap:4px;';
  pop.innerHTML='<span style="font-size:16px;font-weight:700;color:#fff;">'+esc(title)+'</span>'+(sub?'<span style="font-size:13px;color:#A9C2C8;">'+esc(sub)+'</span>':'');
  let tid;
  const remove=function(){clearTimeout(tid);if(pop.parentNode)pop.parentNode.removeChild(pop);};
  pop.onclick=remove;
  document.body.appendChild(pop);
  tid=setTimeout(remove,6000);
}

async function sha256(str){
const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));
return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}

function renderUserCards(admins,maids){
const wrap=$('userGrid');
if(!wrap)return;
wrap.innerHTML='';
if(Array.isArray(admins))S.adminNames=admins.map(String);
const adminList=S.adminNames||[];
const adminLower=adminList.map(a=>a.toLowerCase());
const maidList=(maids||[]).filter(m=>!adminLower.includes(String(m).toLowerCase()));
const entries=[];
adminList.forEach(name=>entries.push({name:name,role:'admin'}));
maidList.forEach(name=>{
  const disp=name.length?name[0].toUpperCase()+name.slice(1):name;
  entries.push({name:disp,role:'maid',apiName:name});
});
entries.forEach(function(u){
  const card=document.createElement('div');
  card.className='user-card';
  card.dataset.name=u.name;
  card.dataset.role=u.role;
  card.innerHTML='<div class="user-avatar">'+esc(u.name[0]||'?')+'</div>'+
    '<div class="user-name">'+esc(u.name)+'</div>'+
    '<div class="user-role-badge">'+(u.role==='admin'?'관리자':'메이드')+'</div>';
  card.onclick=function(){pickLoginUser(u.name,u.role,u.apiName||u.name);};
  card.tabIndex=0;card.setAttribute('role','button');card.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}};
  wrap.appendChild(card);
});
}
function pickLoginUser(name,role,apiName){
S.pendingLoginUser={name:name,role:role,apiName:apiName||name};
document.querySelectorAll('.user-card').forEach(function(c){
  c.classList.toggle('active',c.dataset.name===name&&c.dataset.role===role);
});
$('loginError').textContent='';
$('loginPwGroup').style.display='block';
$('loginPwLabel').textContent=role==='admin'?'비밀번호 / Password':'비밀번호 (설정한 경우만 입력)';
$('loginSubmitBtn').style.display='block';
$('loginSubmitBtn').textContent=role==='admin'?'로그인':'입장하기';
$('loginPwInput').value='';
$('loginPwInput').focus();
}
async function submitLogin(){
const u=S.pendingLoginUser;
if(!u){$('loginError').textContent='사용자를 선택하세요';return;}
const pw=$('loginPwInput').value;
showLoad('인증 중...');
const pwHash=pw?await sha256(pw):'';
if(u.role==='admin'){
const r=await api({action:'verifyAdmin',name:u.name,password:pwHash});
hideLoad();
if(r.ok){
S.role='admin';S.name=r.name;
sessionStorage.setItem('hk_role','admin');sessionStorage.setItem('hk_name',r.name);
go();
}else if(r.needsSetup){
$('loginError').textContent='';
openAdminPwSetup(r.name||u.name);
}else{
$('loginError').textContent=r.error||'로그인 실패';
}
}else{
const r=await api({action:'verifyMaid',name:u.apiName,password:pwHash});
hideLoad();
if(r.ok){
const canonName=r.name||u.name;
S.role='maid';S.name=canonName;S.isInspector=!!(r.isInspector);S.maidPasswordSet=!!r.passwordSet;S.lang=r.lang||'';
sessionStorage.setItem('hk_role','maid');sessionStorage.setItem('hk_name',canonName);sessionStorage.setItem('hk_inspector',r.isInspector?'1':'0');sessionStorage.setItem('hk_maid_pwset',r.passwordSet?'1':'0');sessionStorage.setItem('hk_maid_lang',S.lang);go();
}else{
$('loginError').textContent=r.error||'로그인 실패';
if(r.passwordRequired)$('loginPwInput').focus();
}
}
}
function openAdminPwSetup(name){
S.pwSetupName=name;
S.pwSetupMode=true;
$('cpCurrent').value='';$('cpNew').value='';$('cpConfirm').value='';$('cpError').textContent='';
$('cpModalTitle').textContent='🔑 비밀번호 최초 설정 ('+name+')';
$('cpCurrentGroup').style.display='none';
$('changePinModal').classList.add('open');
}

function logout(){AUTH.onLogout();
clearInterval(timer);_syncStop();
sessionStorage.removeItem('hk_role');
sessionStorage.removeItem('hk_name');
sessionStorage.removeItem('hk_maid_pwset');
S={role:null,name:'',rooms:[],filter:'all',room:null,status:null,batchMode:false,batchSelected:new Set(),batchAction:'status',maidPasswordSet:false,pendingLoginUser:null};_prevRoomMap=null;_prevMaidMap=null;_popupQueue=[];_popupRunning=false;
$('loginScreen').style.display='flex';$('app').style.display='none';
const pwEl=$('loginPwInput');if(pwEl)pwEl.value='';
$('loginPwGroup').style.display='none';
$('loginSubmitBtn').style.display='none';
$('loginError').textContent='';
document.querySelectorAll('.user-card').forEach(b=>b.classList.remove('active'));
}
async function _loadAdminPre(){
  var tmo=function(p){return Promise.race([p,new Promise(function(res){setTimeout(function(){res({ok:false,error:'timeout'});},15000);})]);};
  var x=await Promise.all([tmo(api({action:'getMaids'})),tmo(api({action:'getTodayInspector'})),tmo(api({action:'getCrossInspection'}))]);
  var mr=x[0],tr=x[1],cr=x[2];
  var okM=!!(mr&&mr.ok&&Array.isArray(mr.maids));
  if(okM){S.maids=mr.maids;S._maidsFailed=false;}else{if(!Array.isArray(S.maids))S.maids=[];S._maidsFailed=true;}
  if(tr&&tr.ok)S.todayInspector=tr.inspector||'';
  if(cr&&cr.ok)S.crossInspection=cr.enabled;
  renderTodayInspectorBar();
  return okM;
}
async function go(){
if(S.role==='maid'&&!MSTR[S.lang]){S.lang='';openLangPick();return;}
applyLangUi();
$('loginScreen').style.display='none';$('app').style.display='flex';$('app').dataset.role=S.role;
$('headerSub').textContent=S.role==='admin'?'관리자('+S.name+')':S.name+' 님';
['settingsBtn','maidSec','maidStatsSection','batchModeBtn','autoAssignBtn'].forEach(id=>{
const el=$(id);if(el)el.style.display=S.role==='admin'?'block':'none';
});
const mpwBtn=$('maidPwBtn');if(mpwBtn)mpwBtn.style.display=S.role==='maid'?'block':'none';
['statCard0','statCard1','statCard4','statCard5'].forEach(function(id){var el=$(id);if(el)el.style.display=S.role==='admin'?'':'none';});
if(S.role==='maid'&&window.ATT){try{const _att=await ATT.gate();if(_att===null)return;}catch(e){}}applyMaidLang();showLoad(S.role==='maid'?t('loading'):'로딩 중...');
const _preP=S.role==='admin'?_loadAdminPre():null;
const _roomsP=loadRooms();
if(_preP){const _ok=await _preP;if(!_ok)setTimeout(function(){if(S.role==='admin')_loadAdminPre();},5000);}
await _roomsP;
if(S.role==='maid'){_dpAt=0;loadDailyPlan();}
if(S.role==='admin'){renderCheckinSync();renderAutoHealth();}
hideLoad();
_syncStart();
}
async function loadStays(){
try{
const r=await api({action:'getStays'});
if(r&&r.ok&&Array.isArray(r.stays)){
const m={};
r.stays.forEach(function(s){m[String(s.roomNo)]=s;});
S.stays=m;
S.stayToday=r.today||'';
}
}catch(e){}
}

/* 퇴실일 변경 미저장 감지: 날짜·시각이 저장값과 다르거나 사유가 입력돼 있으면 true */
function stayDirty(){
  try{
    if(!S.room||S.role!=='admin')return false;
    const rm=$('roomModal');
    if(!rm||!rm.classList.contains('open'))return false;
    const sec=$('stayDateSection');
    if(!sec||sec.style.display==='none')return false;
    const st=((S.stays||{})[String(S.room.roomNo)])||{};
    const d=($('stayDateInput')&&$('stayDateInput').value)||'';
    const tm=($('stayTimeInput')&&$('stayTimeInput').value)||'';
    const reason=(($('stayReasonInput')&&$('stayReasonInput').value)||'').trim();
    return d!==(st.checkoutDate||'')||tm!==(st.checkoutTime||'')||reason!=='';
  }catch(e){return false;}
}
/* 저장·닫기 직전 호출: true 면 원래 동작 진행, false 면 모달에 머문다 */
async function guardStayUnsaved(){
  if(!stayDirty())return true;
  const doSave=confirm('퇴실일 변경이 저장되지 않았습니다.\n\n[확인] 지금 저장\n[취소] 저장하지 않고 계속');
  if(!doSave)return true;
  const ok=await saveStayDate();
  return ok===true;
}

async function saveStayDate(){
  if(!S.room||S.role!=='admin')return false;
  const d=$('stayDateInput').value;
  const tm=($('stayTimeInput')&&$('stayTimeInput').value)||'';
  const reason=(($('stayReasonInput')&&$('stayReasonInput').value)||'').trim();
  if(!d){toast('날짜를 선택하세요');return false;}
  if(!reason){toast('변경 사유를 입력하세요');return false;}
  if(tm&&tm>'18:00'){toast('18:00 이후는 지정할 수 없습니다. 퇴실일을 다음 날로 설정하세요');return false;}
  showLoad('저장 중...');
  let r=null;
  try{r=await api({action:'setStay',roomNo:S.room.roomNo,checkoutDate:d,checkoutTime:tm,reason:reason,updaterName:S.name,updaterRole:S.role});}catch(e){r=null;}
  hideLoad();
  if(r&&r.ok){
    toast((r.restored?'✅ 재실로 복귀 · ':'✅ ')+'퇴실예정 '+d+(tm?' '+tm:'')+' 저장');
    await loadStays();
    try{if($('stayReasonInput'))$('stayReasonInput').value='';}catch(e){}
    render();renderCheckoutBoard();
    return true;
  }
  toast('저장 실패: '+((r&&r.error)||'알 수 없는 오류'));
  return false;
}

async function renderCheckoutBoard(){
const box=$('checkoutBoard');
if(!box)return;
if(S.role!=='admin'){box.style.display='none';return;}
const r=await api({action:'getCheckoutBoard'});
if(!r||!r.ok){box.style.display='none';return;}
const hm=function(t){return t?String(t).slice(11,16):'';};
const names=function(list){return list.length?list.map(function(x){return esc(x.roomNo)+'호';}).join(', '):'없음';};
box.style.display='block';
const wasOpen=!!(box.querySelector('details')&&box.querySelector('details').open);
box.innerHTML=
'<details class="cb-details"'+(wasOpen?' open':'')+'><summary>'+
'<b class="cb-title">오늘 퇴실 현황</b>'+
'<span class="cb-sum">전환 예정 <b>'+r.due.length+'</b>'+(r.unknown.length?' · 기록없음 <b class="warn">'+r.unknown.length+'</b>':'')+'</span>'+
'<span class="cb-flag '+(r.autoFlipEnabled?'on':'off')+'">자동 전환 '+(r.autoFlipEnabled?'ON':'OFF')+'</span></summary>'+
'<div class="cb-line">기준일 '+esc(r.today)+'</div>'+
'<div class="cb-cells">'+
'<div class="cb-cell"><b>'+r.occupied+'</b><span>재실</span></div>'+
'<div class="cb-cell hot"><b>'+r.due.length+'</b><span>자동 전환 예정</span></div>'+
'<div class="cb-cell"><b>'+r.staying.length+'</b><span>연박 유지</span></div>'+
'<div class="cb-cell'+(r.unknown.length?' warn':'')+'"><b>'+r.unknown.length+'</b><span>기록없음</span></div></div>'+
'<div class="cb-line">알림: 1차 '+(hm(r.alert1SentAt)||'미발송')+' / 2차 '+(hm(r.alert2SentAt)||'미발송')+'<br>'+
'전환 예정: <b>'+names(r.due)+'</b></div>'+
(r.unknown.length?'<div class="cb-warn">기록없음(직접 확인 필요): '+names(r.unknown)+'</div>':'')+
      (r.held&&r.held.length?'<div class="cb-warn">접수 보류(연장 객실에서 체크아웃 접수됨, 확인 필요): '+names(r.held.map(function(n){return {roomNo:n};}))+'</div>':'')+
'</details>';
}
async function renderAutoHealth(){
  const box=$('autoHealthBar');
  if(!box)return;
  if(S.role!=='admin'){box.style.display='none';return;}
  const r=await api({action:'getAutomationHealth'});
  if(!r||r.ok!==true||!Array.isArray(r.items)){box.style.display='none';return;}
  box.style.display='block';
  const wasOpen=!!(box.querySelector('details')&&box.querySelector('details').open);
  const bad=r.items.filter(function(i){return !i.ok;});
  const hhmm=r.at?String(r.at).slice(11,16):'';
  let html='<details class="cb-details"'+(wasOpen?' open':'')+'><summary><b class="cb-title">자동화 점검</b>';
  html+='<span class="cb-sum">'+(bad.length?'<b class="warn">점검 필요 '+bad.length+'건</b>':'이상 없음')+(r.errorsToday?' · 오늘 오류 <b class="warn">'+r.errorsToday+'</b>':'')+'</span>';
  html+='<span class="cb-flag '+(bad.length?'off':'on')+'">'+(bad.length?'⚠ 확인':'정상 '+hhmm)+'</span></summary>';
  html+='<div class="cb-line">'+r.items.map(function(i){return (i.ok?'✔ ':'⚠ ')+esc(i.name)+(i.msg?' · '+esc(i.msg):'');}).join('<br>')+'</div>';
  const rec=Array.isArray(r.recent)?r.recent:[];
  if(rec.length)html+='<div class="cb-line">최근 기록<br>'+rec.slice().reverse().map(function(x){return esc(String(x.at).slice(11,16))+' '+esc(x.job)+' · '+esc(x.summary);}).join('<br>')+'</div>';
  html+='</details>';
  box.innerHTML=html;
}
async function renderCheckinSync(){
  const box=$('checkinSyncBoard');
  if(!box)return;
  if(S.role!=='admin'){box.style.display='none';return;}
  const r=await api({action:'getCheckinSync'});
  if(!r||(r.ok===false&&!r.error)||(r.ok===false&&/알 수 없는 action|unknown action/i.test(String(r.error||'')))){box.style.display='none';return;}
  box.style.display='block';
  const wasOpen=!!(box.querySelector('details')&&box.querySelector('details').open);
  const head='<details class="cb-details"'+(wasOpen?' open':'')+'><summary><b class="cb-title">체크인 시트 연동</b>';
  const runBtn='<div class="cb-line"><button class="chip" id="ckRunBtn">지금 동기화</button></div>';
  const bind=function(){const b=$('ckRunBtn');if(!b)return;b.addEventListener('click',async function(){b.disabled=true;b.textContent='동기화 중...';try{await api({action:'runCheckinSync',updaterName:S.name,updaterRole:S.role});}catch(e){}renderCheckinSync();});};
  if(r.empty){box.innerHTML=head+'<span class="cb-sum">아직 연동 결과가 없습니다</span></summary><div class="cb-line">자동 실행(10분 간격)을 기다리거나 아래 버튼으로 바로 실행할 수 있습니다.</div>'+runBtn+'</details>';bind();return;}
  if(r.ok===false){box.innerHTML=head+'<span class="cb-sum"><b class="warn">연동 오류</b></span></summary><div class="cb-warn">'+esc(r.error||'알 수 없는 오류')+'</div>'+runBtn+'</details>';bind();return;}
  const at=r.at?new Date(r.at):null;
  const ageMin=(at&&!isNaN(at.getTime()))?Math.round((Date.now()-at.getTime())/60000):null;
  const hhmm=r.at?String(r.at).slice(11,16):'';
  const hourNow=Number(new Date().toLocaleString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',hour12:false}));
  const stale=ageMin!==null&&ageMin>25&&hourNow>=8;
  const SL={uncleaned:'미정비',cleaning:'정비중',inspection:'인스펙션',departing:'퇴실 전',broken:'고장',office:'사무실'};
  const nm=function(list){return list&&list.length?list.map(function(x){return esc(x)+'호';}).join(', '):'없음';};
  const md=function(d){return d?String(d).slice(5).replace('-','/'):'';};
  const ar=r.arrivals||{total:0,withRoom:0,noRoom:0};
  const nr=r.notReady||[],mm=r.mismatches||[],on=r.occupiedNoSheet||[],iv=r.invalidRoom||[],up=r.updated||[];
  const chk=mm.length+on.length+iv.length;
  let html=head+'<span class="cb-sum">오늘 입실 <b>'+ar.total+'</b>'+(ar.noRoom?' · 객실 미입력 <b class="warn">'+ar.noRoom+'</b>':'')+(nr.length?' · 준비 안 됨 <b class="warn">'+nr.length+'</b>':'')+'</span>';
  html+='<span class="cb-flag '+(stale?'off':'on')+'">'+(stale?'⚠ 연동 '+ageMin+'분 전':'연동 '+hhmm)+'</span></summary>';
  html+='<div class="cb-cells">'+
    '<div class="cb-cell"><b>'+ar.total+'</b><span>오늘 입실</span></div>'+
    '<div class="cb-cell'+(ar.noRoom?' warn':'')+'"><b>'+ar.noRoom+'</b><span>객실 미입력</span></div>'+
    '<div class="cb-cell'+(nr.length?' hot':'')+'"><b>'+nr.length+'</b><span>준비 안 됨</span></div>'+
    '<div class="cb-cell'+(chk?' warn':'')+'"><b>'+chk+'</b><span>확인 필요</span></div></div>';
  html+='<div class="cb-line">입실 객실 중 준비 안 됨: <b>'+(nr.length?nr.map(function(x){return esc(x.roomNo)+'호('+(SL[x.status]||esc(x.status))+')';}).join(', '):'없음')+'</b><br>'+
    '시트상 오늘 퇴실: <b>'+nm(r.departuresToday)+'</b>'+
    (up.length?'<br>퇴실일 자동 반영: <b>'+up.map(function(x){return esc(x.roomNo)+'호(→'+md(x.to)+')';}).join(', ')+'</b>':'')+'</div>';
  if(mm.length)html+='<div class="cb-warn">퇴실일 불일치(직접 설정한 값 유지): '+mm.map(function(x){return esc(x.roomNo)+'호 앱 '+md(x.app)+' · 시트 '+md(x.sheet);}).join(', ')+'</div>';
  if(on.length)html+='<div class="cb-warn">재실인데 시트에서 못 찾음: '+nm(on)+'</div>';
  if(iv.length)html+='<div class="cb-warn">시트의 객실번호 확인 필요: '+iv.map(function(x){return esc(x);}).join(', ')+'</div>';
  html+=runBtn+'</details>';
  box.innerHTML=html;bind();
}

/* ── 동기화 루프: 객실+퇴실정보 병렬 조회 · 겹침 방지 · 복귀 즉시 갱신 · 상태 표시 · 실패 시 백오프 ── */
const SYNC_MS=10000, SYNC_STALE_MS=45000, SYNC_TIMEOUT_MS=20000, SYNC_MAX_BACKOFF_MS=60000;
const SYNC_TXT={
  ko:{ok:'마지막 갱신 {t}',stale:'⚠ {n} 동안 갱신 안 됨 · 마지막 {t}',fail:'⚠ 갱신 실패 · 재시도 중 · 마지막 {t}',wait:'갱신 중...',upd:'새 버전이 있습니다 · 눌러서 새로고침',us:'초',um:'분'},
  en:{ok:'Updated {t}',stale:'⚠ No update for {n} · last {t}',fail:'⚠ Update failed · retrying · last {t}',wait:'Updating...',upd:'New version available · tap to refresh',us:' s',um:' min'},
  mn:{ok:'Сүүлд шинэчилсэн {t}',stale:'⚠ {n} шинэчлэгдээгүй · сүүлд {t}',fail:'⚠ Шинэчлэл амжилтгүй · дахин оролдож байна · сүүлд {t}',wait:'Шинэчилж байна...',upd:'Шинэ хувилбар бий · дарж шинэчилнэ үү',us:' сек',um:' мин'}
};
let _syncP=null,_syncAgain=false,_syncForce=false,_syncTimer=null,_syncPaintTimer=null,_syncFails=0,_syncLastOk=0,_syncSig='',_syncKickAt=0;
function _syncTxt(k){var d=SYNC_TXT[S.lang];return (d&&d[k])||SYNC_TXT.ko[k];}
function _syncPaint(){
  var el=$('syncPill');if(!el)return;
  if(!S.role){el.textContent='';el.removeAttribute('data-state');return;}
  if(_verNew){el.textContent=_syncTxt('upd');el.dataset.state='update';return;}
  var age=_syncLastOk?Date.now()-_syncLastOk:0;
  var ts=_syncLastOk?new Date(_syncLastOk).toLocaleTimeString('en-GB',{hour12:false,timeZone:'Asia/Seoul'}):'--:--:--';
  var st='ok',key='ok';
  if(_syncFails>0){st='fail';key='fail';}
  else if(!_syncLastOk){st='wait';key='wait';}
  else if(age>SYNC_STALE_MS){st='stale';key='stale';}
  var sec=Math.round(age/1000);
  var n=sec<60?sec+_syncTxt('us'):Math.floor(sec/60)+_syncTxt('um');
  el.textContent=_syncTxt(key).replace('{t}',ts).replace('{n}',n);
  el.dataset.state=st;
}
async function _syncOnce(force){
  if(!S.role)return;
  var tmo=function(p){return Promise.race([p,new Promise(function(res){setTimeout(function(){res({ok:false,error:'timeout'});},SYNC_TIMEOUT_MS);})]);};
  var r=null,st=null;
  try{var x=await Promise.all([tmo(api({action:'getRooms'})),tmo(api({action:'getStays'}))]);r=x[0];st=x[1];}catch(e){r=null;}
  if(!S.role)return;
  if(r&&r.ok&&Array.isArray(r.rooms)){
    _syncFails=0;_syncLastOk=Date.now();
    if(st&&st.ok&&Array.isArray(st.stays)){var m={};st.stays.forEach(function(s){m[String(s.roomNo)]=s;});S.stays=m;S.stayToday=st.today||'';}
    var sig=JSON.stringify(r.rooms)+'|'+JSON.stringify(S.stays||{})+'|'+(S.stayToday||'');
    if(force||sig!==_syncSig){
      _syncSig=sig;
      detectRoomChanges(r.rooms);detectMaidAlerts(r.rooms);S.rooms=r.rooms;
      render();stats();maidStats();
      if(S.role==='admin'){renderTodayInspectorBar();renderCheckoutBoard();}
    }
  }else{_syncFails++;}
  _syncPaint();
}
function syncNow(force){
  if(force)_syncForce=true;
  if(_syncP){if(force)_syncAgain=true;return _syncP;}
  _syncP=(async function(){
    try{do{_syncAgain=false;var f=_syncForce;_syncForce=false;await _syncOnce(f);}while(_syncAgain&&_syncFails===0);}
    catch(e){_syncFails++;_syncPaint();}
    finally{_syncP=null;}
  })();
  return _syncP;
}
function _syncSchedule(){
  clearTimeout(_syncTimer);
  if(!S.role)return;
  var d=_syncFails>0?Math.min(SYNC_MS*Math.pow(2,_syncFails),SYNC_MAX_BACKOFF_MS):SYNC_MS;
  _syncTimer=setTimeout(async function(){
    if(!S.role)return;
    if(!document.hidden){await syncNow(false);if(++_verTick%6===0){_verCheck();if(S.role==='admin'){renderCheckinSync();renderAutoHealth();}}}
    _syncSchedule();
  },d);
}
function _syncKick(){
  if(!S.role||document.hidden)return;
  var now=Date.now();
  if(now-_syncKickAt<1500)return;
  _syncKickAt=now;
  syncNow(false).then(_syncSchedule);_verCheck();
}
function _syncStart(){
  clearTimeout(_syncTimer);clearInterval(_syncPaintTimer);
  _syncSchedule();
  _syncPaintTimer=setInterval(_syncPaint,5000);_verCheck();
  _syncPaint();
}
function _syncStop(){
  clearTimeout(_syncTimer);clearInterval(_syncPaintTimer);
  _syncTimer=null;_syncPaintTimer=null;_syncSig='';_syncLastOk=0;_syncFails=0;
  var el=$('syncPill');if(el){el.textContent='';el.removeAttribute('data-state');}
}
/* ── 새 버전 감지: version.json(캐시 우회)과 로드된 빌드(APP_VER)를 비교, 유휴 상태면 자동 새로고침 ── */
let _verNew='',_verTick=0,_verBusy=false;
function _idleNow(){
  if(S.batchMode)return false;
  if(document.querySelector('.modal-overlay.open,.report-modal-overlay.open,#roomModal.open'))return false;
  var a=document.activeElement;
  if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.value)return false;
  return true;
}
function _applyUpdate(force){
  if(!_verNew)return;
  try{
    var k='hk_reload_'+_verNew;
    if(!force&&sessionStorage.getItem(k))return;
    sessionStorage.setItem(k,'1');
  }catch(e){}
  location.replace(location.pathname+'?v='+encodeURIComponent(_verNew)+'&t='+Date.now());
}
function _verNewer(a,b){var x=parseInt(String(a).replace(/\D/g,''),10),y=parseInt(String(b).replace(/\D/g,''),10);if(isNaN(x)||isNaN(y))return a!==b;return x>y;}
async function _verCheck(){
  if(_verBusy||!APP_VER)return;
  _verBusy=true;
  try{
    var r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});
    if(!r.ok)return;
    var j=await r.json();
    var v=j&&j.v?String(j.v):'';
    if(v&&_verNewer(v,APP_VER)){_verNew=v;_syncPaint();if(S.role&&_idleNow())_applyUpdate(false);}
    else if(_verNew){_verNew='';_syncPaint();}
  }catch(e){}
  finally{_verBusy=false;}
}
document.addEventListener('click',function(e){if(e.target&&e.target.id==='syncPill'&&_verNew)_applyUpdate(true);});
document.addEventListener('visibilitychange',function(){if(!document.hidden)_syncKick();});
window.addEventListener('focus',_syncKick);
window.addEventListener('online',_syncKick);
window.addEventListener('pageshow',function(e){if(e.persisted)_syncKick();});
async function loadRooms(silent=false){
  await syncNow(true);
  if(!silent&&_syncFails>0)toast(t('loadFail'));
}

function stats(){
let rooms=S.rooms;
if(S.role==='maid'){
rooms=rooms.filter(x=>x.status!=='occupied'&&x.status!=='broken'&&x.status!=='office');
const isMine=x=>x.maidName&&x.maidName.split(',').map(n=>n.trim().toLowerCase()).includes(S.name.toLowerCase());
const isMyInspection=x=>x.status==='inspection'&&(x.inspectorName===S.name||!x.inspectorName);
rooms=S.isInspector?rooms.filter(x=>isMine(x)||isMyInspection(x)):rooms.filter(isMine);
}
const c={occupied:0,uncleaned:0,cleaning:0,inspection:0,vacant:0,broken:0};
rooms.forEach(r=>{
const st=r.status==='cleaned'?'inspection':r.status;
if(c[st]!==undefined)c[st]++;
});
['occupied','uncleaned','cleaning','inspection','vacant','broken'].forEach((k,i)=>$('cnt'+i).textContent=c[k]);
const total=rooms.filter(x=>x.status!=='office').length;
const cntAllEl=$('cntAll');
if(cntAllEl)cntAllEl.textContent=total;
updateStatCardHighlight();
try{
const _all=S.rooms||[];
const _office=_all.filter(x=>x.status==='office').length;
const _base=_all.length-_office;
const _done=_all.filter(x=>x.status==='vacant').length;
const _pct=_base?Math.round(_done/_base*100):0;
const _d=$('tideDone');if(_d){_d.textContent=_done;}
const _t=$('tideTotal');if(_t)_t.textContent=_base;
const _sub=$('tideSub');if(_sub)_sub.textContent=(_office?'사무실 '+_office+'실 제외 · ':'')+'남은 '+(_base-_done)+'실 / '+_pct+'%';
const _f=$('tideFill');if(_f)_f.style.width=_pct+'%';
const _tr=$('tideTrack');if(_tr)_tr.setAttribute('aria-valuenow',String(_pct));
}catch(e){}
}

function maidStats(){
if(S.role!=='admin')return;
const box=$('maidStatsGrid');if(!box)return;
const tally={};
S.rooms.forEach(r=>{
if(!r.maidName)return;
const maids=r.maidName.split(',').map(n=>n.trim()).filter(Boolean);
maids.forEach(function(name){
if(!tally[name])tally[name]={occupied:0,uncleaned:0,cleaning:0,inspection:0,vacant:0,broken:0,total:0};
tally[name].total++;
const _st=r.status==='cleaned'?'inspection':r.status;
if(tally[name][_st]!==undefined)tally[name][_st]++;
});
});
try{renderTodayMaidBar(tally);}catch(e){}
const names=Object.keys(tally);
if(!names.length){box.innerHTML='<div style="color:var(--text2);font-size:12px;padding:8px">배정된 메이드 없음</div>';return;}
const openNames=new Set(Array.from(box.querySelectorAll('.maid-stat-card.open')).map(c=>c.dataset.maid));
box.innerHTML='';
names.forEach(function(name){
const d=tally[name];
const card=document.createElement('div');card.className='maid-stat-card';
card.dataset.maid=name;
card.innerHTML='<div class="maid-stat-header">'+
'<div class="maid-stat-main">'+
'<div class="maid-stat-name">'+esc(name)+'<span style="font-size:11px;font-weight:500;color:var(--text2);margin-left:8px;">총 '+d.total+'객실</span></div>'+
'<div class="maid-stat-numbers" style="flex-wrap:wrap;gap:6px 10px;">'+
(d.occupied?'<span style="color:var(--occupied);font-size:12px;font-weight:600;">재실 '+d.occupied+'</span>':'')+
(d.uncleaned?'<span style="color:var(--uncleaned);font-size:12px;font-weight:600;">미정비 '+d.uncleaned+'</span>':'')+
(d.cleaning?'<span style="color:var(--cleaning);font-size:12px;font-weight:600;">정비중 '+d.cleaning+'</span>':'')+
(d.inspection?'<span style="color:var(--inspection);font-size:12px;font-weight:600;">인스펙션 '+d.inspection+'</span>':'')+
(d.vacant?'<span style="color:var(--vacant);font-size:12px;font-weight:600;">공실완료 '+d.vacant+'</span>':'')+
(d.broken?'<span style="color:var(--broken);font-size:12px;font-weight:600;">고장 '+d.broken+'</span>':'')+
'</div>'+
'<div class="maid-stat-bar-wrap"><div class="maid-stat-bar" style="width:'+(d.total?Math.round(d.vacant/d.total*100):0)+'%"></div></div>'+
'<div class="maid-stat-pct">'+(d.total?Math.round(d.vacant/d.total*100):0)+'% 공실완료</div>'+
'</div>'+
'<button type="button" class="maid-stat-toggle" aria-label="상세 이력 펼치기">▾</button>'+
'</div>'+
'<div class="maid-stat-detail" id="maidDetail_'+encodeURIComponent(name)+'"></div>';
const mainEl=card.querySelector('.maid-stat-main');
mainEl.onclick=function(){
  if(S.maidFilter===name){
    S.maidFilter='';
    updateMaidStatHighlight('');
    updateStatCardHighlight();
  }else{
    S.maidFilter=name;
    updateMaidStatHighlight(name);
    document.querySelectorAll('.stat-card').forEach(c=>c.classList.remove('active-filter'));
  }
  render();
};
const toggleBtn=card.querySelector('.maid-stat-toggle');
toggleBtn.onclick=function(e){
  e.stopPropagation();
  toggleMaidDetail(name,card);
};
box.appendChild(card);
if(openNames.has(name)){
  card.classList.add('open');
  loadMaidDetail(name,card);
}
});
}

// ───────── 메이드별 현황 카드 — 상세 이력 아코디언 ─────────
async function toggleMaidDetail(name,cardEl){
if(cardEl.classList.contains('open')){
  cardEl.classList.remove('open');
  return;
}
cardEl.classList.add('open');
await loadMaidDetail(name,cardEl);
}

async function loadMaidDetail(name,cardEl,dateStr){
const detail=cardEl.querySelector('.maid-stat-detail');
if(!detail)return;
detail.innerHTML='<div class="maid-stat-detail-loading">불러오는 중...</div>';
try{
const r=await api({action:'getRoomHistory',limit:1000});
if(!r.ok){detail.innerHTML='<div class="maid-stat-detail-loading">이력 로드 실패</div>';return;}
if(!dateStr){
  dateStr=(S.maidDetailDate&&S.maidDetailDate[name])?S.maidDetailDate[name]:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
}
const hist=r.history||[];
detail.innerHTML=buildMaidDetailHTML(hist,name,dateStr);
const dateInput=detail.querySelector('.maid-detail-date-input');
if(dateInput){
  dateInput.onchange=function(){
    if(!S.maidDetailDate)S.maidDetailDate={};
    S.maidDetailDate[name]=dateInput.value;
    loadMaidDetail(name,cardEl,dateInput.value);
  };
}
}catch(e){
detail.innerHTML='<div class="maid-stat-detail-loading">이력 로드 실패</div>';
}
}

function tlBadge(statusKey){
const key=statusKey==='cleaned'?'inspection':statusKey;
const label=KR_CHAT[key]||key||'';
const theme=STATUS_CARD_THEME[key]||STATUS_CARD_THEME.inspection;
return '<span style="font-size:12px;padding:1px 7px;border-radius:8px;font-weight:600;background:'+theme.bg+';color:'+theme.numColor+';white-space:nowrap;">'+esc(label)+'</span>';
}

function buildMaidDetailHTML(history,name,dateStr){
const todayStr=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const tomorrowStr=new Date(Date.now()+86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const selDate=dateStr||todayStr;
let minDate=selDate;
history.forEach(function(h){
const dt=new Date(h.timestamp);
if(isNaN(dt.getTime()))return;
const ds=dt.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
if(ds<minDate)minDate=ds;
});
const nameLc=name.toLowerCase();
const todays=history.filter(function(h){
if(!h.changedBy||h.changedBy.toLowerCase()!==nameLc)return false;
const dt=new Date(h.timestamp);
if(isNaN(dt.getTime()))return false;
const d=dt.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
return d===selDate;
}).sort(function(a,b){return new Date(a.timestamp)-new Date(b.timestamp);});

const byRoom={};
todays.forEach(function(h){
const no=String(h.roomNo);
if(!byRoom[no])byRoom[no]=[];
byRoom[no].push(h);
});

let doneCnt=0,wipCnt=0;
const durations=[];
Object.keys(byRoom).forEach(function(no){
let cleaningTs=null;
byRoom[no].forEach(function(h){
const to=h.toStatus==='cleaned'?'inspection':h.toStatus;
if(to==='cleaning'){cleaningTs=h.timestamp;wipCnt++;}
if(to==='inspection'||to==='vacant'){
doneCnt++;
if(cleaningTs){
const diff=new Date(h.timestamp)-new Date(cleaningTs);
if(diff>0)durations.push(diff);
}
}
});
});
const avgMin=durations.length?Math.round(durations.reduce(function(a,b){return a+b;},0)/durations.length/60000):null;

const roomMap={};
S.rooms.forEach(function(rm){roomMap[String(rm.roomNo)]=rm;});

const dateObj=new Date(selDate+'T00:00:00+09:00');
const dateLabel=(selDate===todayStr)?'오늘':((dateObj.getMonth()+1)+'월 '+dateObj.getDate()+'일');

let html='<div class="maid-detail-date-row" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">'+
'<span style="font-size:14px;color:var(--text2);">조회 날짜</span>'+
'<input type="date" class="maid-detail-date-input" value="'+esc(selDate)+'" min="'+esc(minDate)+'" max="'+esc(tomorrowStr)+'" style="font-size:14px;padding:4px 7px;">'+
'</div>';

html+='<div class="hist-stats-row">'+
'<div class="hist-stat-box"><div class="hist-stat-num">'+doneCnt+'</div><div class="hist-stat-label">공실완료/인스펙션</div></div>'+
'<div class="hist-stat-box"><div class="hist-stat-num">'+wipCnt+'</div><div class="hist-stat-label">정비중</div></div>'+
'<div class="hist-stat-box"><div class="hist-stat-num">'+(avgMin!=null?avgMin+'분':'-')+'</div><div class="hist-stat-label">평균 정비시간</div></div>'+
'</div>';

const roomNos=Object.keys(byRoom);
if(!roomNos.length){
html+='<div style="font-size:14px;color:var(--text2);padding:6px 0;">'+esc(dateLabel)+' 작업 이력이 없습니다</div>';
return html;
}
html+='<div class="hist-section-title">'+esc(dateLabel)+' 객실별 작업 이력</div>';
roomNos.forEach(function(no){
const rm=roomMap[no];
const typeCode=rm?rm.typeCode:'';
let bedLabel='';
if(typeCode&&typeCode.length>=3){
const c=typeCode[2].toUpperCase();
if(c==='T')bedLabel='Twin';else if(c==='D')bedLabel='Double';
}
html+='<div style="margin:8px 0 4px;"><span style="font-size:14px;font-weight:600;color:var(--text);margin-right:6px;">'+esc(no)+'</span><span style="font-size:13px;color:var(--text2);">'+esc(bedLabel)+'</span></div>';
const events=byRoom[no];
events.forEach(function(h,i){
const isLast=i===events.length-1;
html+='<div class="tl-item">'+
'<div class="tl-left"><div class="tl-dot"></div>'+(isLast?'':'<div class="tl-line"></div>')+'</div>'+
'<div class="tl-body">'+
'<div class="tl-detail">'+tlBadge(h.fromStatus)+'<span style="color:var(--text2);font-size:13px;">→</span>'+tlBadge(h.toStatus)+'</div>'+
'<div class="tl-time">'+fmtTimeOnly(h.timestamp)+' KST</div>'+
'</div></div>';
});
});
return html;
}
// ───────── 일괄 작업 모드 (상태변경 + 메이드배정 통합, Phase 3) ─────────
function syncBatchBarPadding(){
const bar=$('batchBar');
const content=document.querySelector('.content');
if(!bar||!content)return;
if(S.batchMode&&bar.style.display!=='none'){
content.style.paddingBottom=(bar.offsetHeight+24)+'px';
}else{
content.style.paddingBottom='80px';
}
}
function toggleBatchMode(){
S.batchMode=!S.batchMode;
S.batchSelected=new Set();
const btn=$('batchModeBtn');
if(S.batchMode){
btn.textContent='일괄 작업 취소';
btn.classList.add('on');
$('batchBar').style.display='flex';
const sab=$('selectAllBtn');if(sab)sab.style.display='inline-block';
setBatchAction('status');
}else{
btn.textContent='일괄 작업';
btn.classList.remove('on');
$('batchBar').style.display='none';
const sab2=$('selectAllBtn');if(sab2)sab2.style.display='none';
}
updateBatchBar();render();
syncBatchBarPadding();
}

function toggleBatchSelect(no){
if(S.batchSelected.has(no))S.batchSelected.delete(no);
else S.batchSelected.add(no);
updateBatchBar();render();
}

function setBatchAction(action){
S.batchAction=action;
const st=$('batchTabStatus'),as=$('batchTabAssign');
if(st)st.classList.toggle('active',action==='status');
if(as)as.classList.toggle('active',action==='assign');
const sp=$('batchStatusPanel'),ap=$('assignMaidBtns');
if(sp)sp.style.display=action==='status'?'flex':'none';
if(ap){ap.style.display=action==='assign'?'flex':'none';if(action==='assign')loadAssignBar();}
updateBatchBar();
syncBatchBarPadding();
}

function updateBatchBar(){
const cnt=S.batchSelected.size;
const cntEl=$('batchCount');if(cntEl)cntEl.textContent=cnt+'개 선택됨';
document.querySelectorAll('.bulk-status-btn').forEach(function(b){
b.disabled=cnt===0;
b.style.opacity=cnt===0?'0.35':'1';
});
}
function selectAllVisible(){
  let rooms=S.rooms;
  if(S.filter!=='all')rooms=rooms.filter(x=>x.status===S.filter);
  if(S.role==='maid')rooms=rooms.filter(x=>x.maidName&&x.maidName.split(',').map(n=>n.trim().toLowerCase()).includes(S.name.toLowerCase()));
  rooms.forEach(r=>S.batchSelected.add(String(r.roomNo)));
  updateBatchBar();
  render();
}

async function bulkSetStatus(status){
const KR_LABEL={occupied:'재실',uncleaned:'미정비',cleaning:'정비중',inspection:'인스펙션필요',vacant:'공실완료',broken:'고장',office:'사무실'};
const cnt=S.batchSelected.size;if(!cnt)return;
const label=KR_LABEL[status]||status;
if(!confirm(cnt+'개 객실을 ['+label+']로 변경합니다.\n계속하시겠습니까?'))return;
const rooms=[...S.batchSelected];
toggleBatchMode();
showLoad('0 / '+cnt+' 처리 중...');
let done=0;
for(const roomNo of rooms){
await api({action:'updateRoom',roomNo,status,updaterName:S.name,updaterRole:S.role});
done++;
$('loadingMsg').textContent=done+' / '+cnt+' 처리 중...';
}
await loadRooms(true);hideLoad();
toast('✅ '+cnt+'개 객실 → '+label+' 일괄 적용 완료');
}

function loadAssignBar(){
const maids=S.maids&&S.maids.length?S.maids:[];
const btnWrap=$('assignMaidBtns');
if(!btnWrap)return;
btnWrap.innerHTML='';
S._assignPickSelected=new Set();
if(!maids.length){
btnWrap.innerHTML='<span style="color:#BFD3D8;font-size:13px">등록된 메이드 없음</span>';
return;
}
function renderAssignPicker(){
btnWrap.innerHTML='';
const COLORS=['#0E7490','#BE185D','#4D7C0F','#9A3412','#1D4ED8'];
maids.forEach(function(name,idx){
const color=COLORS[idx%5];
const isSel=S._assignPickSelected.has(name);
const btn=document.createElement('button');
btn.className='assign-maid-btn';
btn.style.cssText=isSel
?'background:'+color+';border:2px solid #fff;color:#fff;padding:0 16px;min-height:42px;border-radius:999px;font-size:14px;font-weight:700;cursor:pointer;'
:'background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.35);color:#fff;padding:0 16px;min-height:42px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;';
btn.textContent=(isSel?'✓ ':'')+name;
btn.onclick=function(){
if(S._assignPickSelected.has(name))S._assignPickSelected.delete(name);
else S._assignPickSelected.add(name);
renderAssignPicker();
};
btnWrap.appendChild(btn);
});
const sep=document.createElement('div');
sep.style.cssText='width:1px;height:32px;background:rgba(255,255,255,.25);margin:0 4px;flex-shrink:0;';
btnWrap.appendChild(sep);
const selCount=S._assignPickSelected.size;
const ok=document.createElement('button');
ok.className='assign-maid-btn';
ok.style.cssText='background:#6FD3A6;border:none;color:#10242E;padding:0 18px;min-height:42px;border-radius:999px;font-size:14px;font-weight:800;cursor:pointer;'+(selCount===0?'opacity:0.4;':'');
ok.textContent=selCount>0?'✅ '+Array.from(S._assignPickSelected).join('+')+' 배정':'✅ 배정';
ok.onclick=function(){
if(S._assignPickSelected.size===0){toast('메이드를 선택하세요');return;}
execBulkAssign(Array.from(S._assignPickSelected).join(','));
};
btnWrap.appendChild(ok);
const clr=document.createElement('button');
clr.className='assign-maid-btn';
clr.style.cssText='background:transparent;border:1.5px solid #FF9C88;color:#FFB4A4;padding:0 16px;min-height:42px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;';
clr.textContent='✕ 해제';
clr.onclick=function(){execBulkAssign('');};
btnWrap.appendChild(clr);
syncBatchBarPadding();
}
renderAssignPicker();
}

async function execBulkAssign(maidName){
const cnt=S.batchSelected.size;
if(!cnt){toast('객실을 먼저 선택하세요');return;}
const label=maidName?maidName:'배정 해제';
if(!confirm(cnt+'개 객실을 ['+label+']로 배정합니다.\n계속하시겠습니까?'))return;
const rooms=[...S.batchSelected];
toggleBatchMode();
showLoad('0 / '+cnt+' 처리 중...');
let done=0;
for(const roomNo of rooms){
await api({action:'assignMaid',roomNo,maidName});
done++;
$('loadingMsg').textContent=done+' / '+cnt+' 처리 중...';
}
await loadRooms(true);hideLoad();
toast('✅ '+cnt+'개 객실 배정 완료: '+label);
}

function setFilter(f){
S.filter=f;
S.maidFilter='';
document.querySelectorAll('.filter-btn').forEach(b=>b.classList.toggle('active',b.dataset.filter===f));
updateStatCardHighlight();
updateMaidStatHighlight('');
render();
}

function updateStatCardHighlight(){
const ids=['statCardAll','statCard0','statCard1','statCard2','statCard3','statCard4','statCard5'];
const filters=['all','occupied','uncleaned','cleaning','inspection','vacant','broken'];
ids.forEach((id,i)=>{
const el=$(id);
if(!el)return;
el.classList.toggle('active-filter', S.filter===filters[i] && !S.maidFilter);
});
}

function updateMaidStatHighlight(name){
try{renderTodayMaidBar();}catch(e){}
document.querySelectorAll('.maid-stat-card').forEach(c=>{
c.classList.toggle('active-maid', !!name && c.dataset.maid===name);
});
}

function fmtCardTime(iso){
if(!iso)return'';
const d=new Date(iso);if(isNaN(d.getTime()))return'';
const f=function(x){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(x),o={};p.forEach(function(q){o[q.type]=q.value;});return o;};
const a=f(d),b=f(new Date());
const hm=a.hour+':'+a.minute;
if(a.year===b.year&&a.month===b.month&&a.day===b.day)return hm;
return parseInt(a.month,10)+'/'+parseInt(a.day,10);
}
const MAID_COLORS = ['#0E7490','#BE185D','#4D7C0F','#9A3412','#1D4ED8'];

const STATUS_CARD_THEME = {
occupied:   {bg:'#E6EAF2', border:'#C5CDDF', numColor:'#3F4D6B', dimColor:'#51646C'},
uncleaned:  {bg:'#FBE6E1', border:'#E7B5AC', numColor:'#9E2F1E', dimColor:'#51646C'},
cleaning:   {bg:'#FAEFD6', border:'#EBCB8E', numColor:'#7A4A00', dimColor:'#51646C'},
inspection: {bg:'#EDE8F8', border:'#CFC3EC', numColor:'#51359B', dimColor:'#51646C'},
vacant:     {bg:'#DFF1E8', border:'#A9D9C2', numColor:'#17583F', dimColor:'#51646C'},
broken:     {bg:'#E3E8EA', border:'#B7C0C5', numColor:'#343E44', dimColor:'#51646C'},
  office:     {bg:'#F1F3F5', border:'#A9B3BC', numColor:'#4B5663', dimColor:'#51646C'},
cleaned:    {bg:'#EDE8F8', border:'#CFC3EC', numColor:'#51359B', dimColor:'#51646C'},
};
const SHORT_KR={occupied:'재실',uncleaned:'미정비',cleaning:'정비중',inspection:'인스펙션',vacant:'공실',broken:'고장',cleaned:'인스펙션',office:'사무실'};
function floorOf(no){var n=parseInt(String(no),10);return isNaN(n)?0:Math.floor(n/100);}

const STATUS_ICON = {
  occupied:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/></svg>',
  uncleaned:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  cleaning:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><path d="M5 20l6-6M9 16l7-7 3 3-7 7M13 12l4 4"/></svg>',
  inspection:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><circle cx="10" cy="10" r="6"/><path d="M21 21l-5-5"/></svg>',
  vacant:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4 12H1M23 12h-3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  broken:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><rect x="3" y="6" width="18" height="12" rx="1"/><path d="M9 6l-2 6 3 2-2 4"/></svg>',
  cleaned:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><circle cx="10" cy="10" r="6"/><path d="M21 21l-5-5"/></svg>',
  office:'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><path d="M3 21h18"/><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/><path d="M9 8h1"/><path d="M9 12h1"/><path d="M9 16h1"/><path d="M14 8h1"/><path d="M14 12h1"/><path d="M14 16h1"/></svg>'
};

/* ── 체크아웃 미완료 경고 (관리자 전용) ──
   퇴실예정일이 지났거나, 오늘이면 11:00(KST) 이후에도 '재실'인 객실을 표시만 한다.
   상태는 자동으로 바꾸지 않는다(투숙 중 객실에 메이드가 진입하는 사고 방지). 변경은 관리자가 확인 후 수동. */
const OVERDUE_FROM_MIN=11*60;
let _ovSig='';
function _kstMinutes(){
  try{
    const p=new Date().toLocaleString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).split(':');
    return (Number(p[0])%24)*60+Number(p[1]);
  }catch(e){return -1;}
}
function overdueRoomNos(){
  if(S.role!=='admin'||!S.stays||!S.stayToday||!Array.isArray(S.rooms))return [];
  const m=_kstMinutes();
  if(m<0)return [];
  const out=[];
  S.rooms.forEach(function(r){
    if(r.status!=='occupied')return;
    const no=String(r.roomNo);
    const s=S.stays[no];
    if(!s||!s.checkoutDate)return;
    const _lim=(s.checkoutTime&&/^\d{2}:\d{2}$/.test(s.checkoutTime))?(Number(s.checkoutTime.slice(0,2))*60+Number(s.checkoutTime.slice(3,5))):OVERDUE_FROM_MIN;
    if(s.checkoutDate<S.stayToday||(s.checkoutDate===S.stayToday&&m>=_lim))out.push(no);
  });
  return out.sort(function(a,b){return a.localeCompare(b,'ko',{numeric:true});});
}
function paintOverdueBoard(list){
  const box=$('overdueBoard');
  if(!box)return;
  if(S.role!=='admin'||!list.length){box.style.display='none';box.innerHTML='';return;}
  box.style.display='block';
  box.innerHTML=
    '<div class="ov-title">⚠ 체크아웃 미완료 <b>'+list.length+'</b>실</div>'+
    '<div class="ov-sub">퇴실예정일이 지났는데 아직 재실입니다. 투숙 여부를 확인한 뒤 변경하세요. 연장이면 퇴실예정일을 수정합니다.</div>'+
    '<div class="ov-chips"></div>'+
    '<div class="ov-actions"><button type="button" class="chip" id="ovBatchBtn">일괄 선택 후 상태 변경</button></div>';
  const chips=box.querySelector('.ov-chips');
  list.forEach(function(no){
    const b=document.createElement('button');
    b.type='button';b.className='chip ov-chip';b.textContent=no+'호';
    b.addEventListener('click',function(){openRoom(no);});
    chips.appendChild(b);
  });
  const bb=$('ovBatchBtn');
  if(bb)bb.addEventListener('click',function(){
    const nos=list.slice();
    if(!S.batchMode)toggleBatchMode();
    S.batchSelected=new Set(nos);
    updateBatchBar();render();
  });
}
/* 1분마다 11:00 경계·날짜 경계를 확인해 변화가 있을 때만 다시 그린다 */
setInterval(function(){
  if(S.role!=='admin')return;
  const sig=overdueRoomNos().join(',');
  if(sig!==_ovSig)render();
},60000);

function render(){
  let rooms=S.rooms.map(r=>r.status==='cleaned'?{...r,status:'inspection'}:r);
  const _ovList=overdueRoomNos();
  _ovSig=_ovList.join(',');
  window.__ovSet=new Set(_ovList);
  paintOverdueBoard(_ovList);
  if(S.filter!=='all')rooms=rooms.filter(x=>x.status===S.filter);
  if(S.maidFilter)rooms=rooms.filter(x=>x.maidName&&x.maidName.split(',').map(n=>n.trim().toLowerCase()).includes(S.maidFilter.toLowerCase()));

  // ── 메이드 화면 전용 처리 ──
  if(S.role==='maid'){
    rooms=rooms.filter(x=>x.status!=='occupied'&&x.status!=='broken'&&x.status!=='office');
    const isMine=x=>x.maidName&&x.maidName.split(',').map(n=>n.trim().toLowerCase()).includes(S.name.toLowerCase());
    const isMyInspection=x=>x.status==='inspection'&&(x.inspectorName===S.name||!x.inspectorName);
    const _unassigned=rooms.filter(isUnassignedPending).sort((a,b)=>String(a.roomNo).localeCompare(String(b.roomNo),'ko',{numeric:true}));
    rooms=S.isInspector?rooms.filter(x=>isMine(x)||isMyInspection(x)):rooms.filter(isMine);
    const grid=$('roomsGrid');
    grid.innerHTML='';

    if(rooms.length===0&&_unassigned.length===0){
      grid.innerHTML='<div class="empty-state">'+esc(ms('empty'))+'<small>'+esc(ms('emptySub'))+'</small></div>';
      return;
    }

    const sortFn=(a,b)=>String(a.roomNo).localeCompare(String(b.roomNo),'ko',{numeric:true});
    const rank={cleaning:0,uncleaned:1,inspection:2};
    const rk=r=>rank[r.status]===undefined?3:rank[r.status];
    /* 정렬: 정비중(손대고 있는 객실) 먼저 → 오늘 계획 순서(당일 회전→퇴실→점검만) → 계획 없는 객실은 기존 규칙 */
    const ordOf=r=>dpOrder(dpGet(r.roomNo));
    const planSort=(a,b)=>{
      const ca=a.status==='cleaning'?0:1,cb=b.status==='cleaning'?0:1;
      if(ca!==cb)return ca-cb;
      const oa=ordOf(a),ob=ordOf(b);
      if(oa&&ob&&oa!==ob)return oa-ob;
      if(oa&&!ob)return -1;
      if(!oa&&ob)return 1;
      return (rk(a)-rk(b))||sortFn(a,b);
    };
    const pending=rooms.filter(r=>r.status!=='vacant').sort(planSort);
    const done=rooms.filter(r=>r.status==='vacant').sort(sortFn);
    const total=rooms.length;
    const doneCount=done.length;

    let gauge='';
    for(let i=0;i<total;i++)gauge+='<i class="'+(i<doneCount?'f':'')+'"></i>';
    const bar=document.createElement('div');
    bar.className='hk-progress';
    bar.innerHTML=
      '<div class="hk-progress-top">'+
        '<span class="hk-progress-name">'+esc(S.name)+(ms('sfx')?' '+ms('sfx'):'')+' · '+esc(ms('today'))+'</span>'+
        '<span class="hk-progress-count">'+doneCount+'<small> / '+total+'</small></span>'+
      '</div>'+
      '<div class="hk-gauge" role="img" aria-label="'+doneCount+' / '+total+'">'+gauge+'</div>'+
      '<div class="hk-progress-note"><span>'+(pending.length>0?esc(ms('left',pending.length)):esc(ms('allDone')))+'</span></div>';
    grid.appendChild(bar);

    const chip=function(st){return '<span class="hk-chip '+st+'">'+(STATUS_ICON[st]||'')+esc(stL(st))+'</span>';};
    const rowBtn=function(room,isDone){
      const st=room.status==='cleaned'?'inspection':room.status;
      const b=document.createElement('button');
      const it=isDone?null:dpGet(room.roomNo);
      const od=dpOrder(it);
      b.type='button';b.className='hk-row'+(isDone?' is-done':'')+(od?' has-ord':'')+(it&&DP_KIND_KEY[it.kind]?' has-kind':'');b.dataset.room=String(room.roomNo);
      b.innerHTML=(od?'<span class="hk-ord" aria-label="'+esc(ms('ord',od))+'">'+od+'</span>':'')+'<span class="hk-row-no">'+esc(String(room.roomNo))+'</span><span class="hk-row-sub">'+esc(roomSub(room,true))+'</span><span class="hk-row-st '+st+'">'+(it&&DP_KIND_KEY[it.kind]?dpKindTag(it)+'<span class="hk-st-in">'+(STATUS_ICON[st]||'')+esc(stL(st))+'</span>':(STATUS_ICON[st]||'')+esc(stL(st)))+'</span>';
      const no=String(room.roomNo);
      b.onclick=function(){openRoom(no);};
      return b;
    };

    if(pending.length>0){
      const nx=pending[0];
      const nst=nx.status==='cleaned'?'inspection':nx.status;
      const nno=String(nx.roomNo);
      const card=document.createElement('div');
      card.className='hk-next';
      const ctaLabel=nst==='uncleaned'?ms('start'):(nst==='cleaning'?ms('finish'):ms('inspect'));
      const nit=dpGet(nno),nod=dpOrder(nit);
      const nplan=(nit&&DP_KIND_KEY[nit.kind])?'<div class="hk-next-plan">'+dpKindTag(nit)+(nod?'<span class="hk-next-ord">'+esc(ms('ord',nod))+'</span>':'')+'</div>':'';
      card.innerHTML=
        '<div class="hk-next-top"><span class="hk-next-label">'+esc(ms('next'))+'</span>'+chip(nst)+'</div>'+
        '<div><div class="hk-next-no">'+esc(nno)+'</div><div class="hk-next-sub">'+esc(roomSub(nx))+'</div>'+nplan+'</div>'+
        '<button type="button" class="hk-cta" id="hkCta"><span>'+esc(ctaLabel)+'</span></button>'+
        '<button type="button" class="hk-detail-link" id="hkDetail">'+esc(ms('detail'))+'</button>';
      grid.appendChild(card);
      card.querySelector('#hkCta').onclick=function(){quickAdvance(nno);};
      card.querySelector('#hkDetail').onclick=function(){openRoom(nno);};
      if(pending.length>1){
        const qh=document.createElement('div');qh.className='hk-section';qh.textContent=ms('queue')+' · '+(pending.length-1);grid.appendChild(qh);
        const ql=document.createElement('div');ql.className='hk-list';
        pending.slice(1).forEach(function(r){ql.appendChild(rowBtn(r,false));});
        grid.appendChild(ql);
      }
    }else{
      const ac=document.createElement('div');ac.className='hk-allclear';ac.textContent='✓ '+ms('allDone');grid.appendChild(ac);
    }

    if(_unassigned.length>0){
      const uh=document.createElement('div');uh.className='hk-section';uh.textContent=ms('unassigned')+' · '+_unassigned.length;grid.appendChild(uh);
      const us=document.createElement('div');us.className='hk-foot';us.style.textAlign='left';us.textContent=ms('unassignedSub');grid.appendChild(us);
      const ul=document.createElement('div');ul.className='hk-list';
      _unassigned.forEach(function(r){
        const b=document.createElement('button');
        b.type='button';b.className='hk-row';b.dataset.room=String(r.roomNo);
        b.innerHTML='<span class="hk-row-no">'+esc(String(r.roomNo))+'</span><span class="hk-row-sub">'+esc(roomSub(r,true))+'</span><span class="hk-row-st uncleaned">'+(STATUS_ICON.uncleaned||'')+esc(stL('uncleaned'))+'</span>';
        const no=String(r.roomNo);
        b.onclick=function(){openRoom(no);};
        ul.appendChild(b);
      });
      grid.appendChild(ul);
    }

    if(done.length>0){
      const det=document.createElement('details');
      det.style.gridColumn='1/-1';
      const sum=document.createElement('summary');
      sum.className='hk-section done';sum.style.cursor='pointer';
      sum.textContent='✓ '+ms('done')+' · '+done.length;
      det.appendChild(sum);
      const dl=document.createElement('div');dl.className='hk-list';
      done.forEach(function(r){dl.appendChild(rowBtn(r,true));});
      det.appendChild(dl);
      grid.appendChild(det);
    }
    const ft=document.createElement('div');ft.className='hk-foot';ft.textContent=ms('foot');grid.appendChild(ft);
    return;
  }

  // ── 관리자 화면: 층별 단면도 (20F → 3F) ──
  const grid=$('roomsGrid');
  grid.innerHTML='';
  if(rooms.length===0){
    grid.innerHTML='<div class="empty-state">조건에 맞는 객실이 없습니다.<small>다른 상태를 선택해 보세요.</small></div>';
    return;
  }
  const byFloor={};
  rooms.forEach(function(r){
    const f=floorOf(r.roomNo);
    if(!byFloor[f])byFloor[f]=[];
    byFloor[f].push(r);
  });
  Object.keys(byFloor).map(Number).sort(function(a,b){return b-a;}).forEach(function(f){
    const list=byFloor[f].sort(function(a,b){return String(a.roomNo).localeCompare(String(b.roomNo),'ko',{numeric:true});});
    const row=document.createElement('div');
    row.className='floor-row';
    const lab=document.createElement('div');
    lab.className='floor-label';
    lab.innerHTML=f?('<span>'+f+'</span><small>층</small>'):'<small>기타</small>';
    const tiles=document.createElement('div');
    tiles.className='floor-tiles';
    list.forEach(function(room){ tiles.appendChild(buildCard(room,false)); });
    row.appendChild(lab);
    row.appendChild(tiles);
    grid.appendChild(row);
  });
}

function buildCard(room, isDone){
  const no=String(room.roomNo);
  const isSel=S.batchSelected.has(no);
  const isAssignSel=isSel&&S.batchAction==='assign';
  const card=document.createElement('div');
  const st=room.status==='cleaned'?'inspection':room.status;

  const _isUnassignCleaning=(room.status==='cleaning'&&!room.maidName);
  card.className='room-card '+(st||'')+(isSel?' card-selected':'')+(isAssignSel?' assign-sel':'')+(_isUnassignCleaning?' cleaning-unassigned':'')+(isDone?' is-done':'');
  card.setAttribute('role','button');
  card.dataset.room=no;
  card.tabIndex=0;
  card.setAttribute('aria-label',no+'호 '+(SHORT_KR[st]||st||''));

  const badge=bedBadge(room.typeCode);
  const timeStr=fmtCardTime(room.updatedAt);
  const timeHtml=timeStr?'<div class="room-time">'+timeStr+'</div>':'';

  let maidHtml='';
  if(room.maidName){
    const maidNames=room.maidName.split(',').map(n=>n.trim()).filter(Boolean);
    maidHtml=maidNames.map(function(name){
      const mc=getMaidColorIdx(name);
      const color=mc>=0?MAID_COLORS[mc]:null;
      return '<div class="room-maid-badge"><span class="maid-dot"'+(color?' style="background:'+color+'"':'')+'></span>'+esc(name)+'</div>';
    }).join('');
  }else if(room.status==='cleaning'){
    maidHtml='<div class="room-maid-badge warn">⚠ 미배정</div>';
  }

  const _stay=(S.stays||{})[no];
  let stayHtml='';
  if(room.status==='uncleaned'&&_stay){
    if(_stay.statusSource==='timeout')stayHtml='<div class="room-stay-badge stay-unconfirmed">⚠ 퇴실 미확인</div>';
    else if(_stay.statusSource==='url')stayHtml='<div class="room-stay-badge stay-confirmed">✓ 퇴실 확인</div>';
  }else if(room.status==='occupied'&&window.__ovSet&&window.__ovSet.has(no)){
    stayHtml='<div class="room-stay-badge stay-overdue">⚠ 퇴실 미완료</div>';
  }else if(room.status==='occupied'&&_stay&&_stay.checkoutDate){
    stayHtml='<div class="room-stay-badge stay-date'+(_stay.checkoutDate>(S.stayToday||'')?' stay-extended':'')+'">퇴실 '+esc(_stay.checkoutDate.slice(5).replace('-','/'))+'</div>';
  }

  const statusLabel=S.role==='maid'?(KR[st]||st||''):(SHORT_KR[st]||KR[st]||st||'');
  const innerHtml=
    '<div class="room-no">'+esc(no)+'</div>'+
    '<div class="room-type-row"><span class="room-type">'+esc(room.typeCode||'')+'</span>'+badge+'</div>'+
    '<div class="room-status status-'+st+'">'+(STATUS_ICON[st]||'')+statusLabel+'</div>'+
    (room.inspectorName&&room.status==='inspection'?'<div class="room-inspector-badge">🔍 '+esc(room.inspectorName)+'</div>':'')+maidHtml+stayHtml+timeHtml;

  let act;
  if(S.batchMode&&S.role==='admin'){
    card.innerHTML='<div class="card-check" aria-hidden="true">'+(isSel?'☑':'☐')+'</div>'+innerHtml;
    act=function(){toggleBatchSelect(no);};
  }else{
    card.innerHTML=innerHtml;
    act=function(){openRoom(no);};
  }
  card.onclick=act;
  card.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();act();}};
  return card;
}

async function openRoom(no){
if(S.batchMode)return;
no=String(no);
S.room=S.rooms.find(r=>String(r.roomNo)===no);
if(!S.room){toast('오류: 객실 없음 '+no);return;}
if(S.room.status==='cleaned')S.room={...S.room,status:'inspection'};
S.status=S.room.status;
$('mRoomNo').textContent=no+'호';
$('mRoomType').textContent=S.room.typeName||'';
$('maidInput').value=S.room.maidName||'';
$('noteInput').value='';
switchModalTab('status');
const modalTime=$('mModalTime');
if(modalTime){
const ts=fmtCardTime(S.room.updatedAt);
modalTime.textContent=ts?'마지막 변경: '+ts:'';
}
updBtns();
S.roomReadOnly=(S.role==='maid'&&!maidOwns(S.room)&&!(S.isInspector&&S.room.status==='inspection'&&(!S.room.inspectorName||S.room.inspectorName===S.name)));
(function(){
  const sv=$('modalSaveBtn');
  if(sv)sv.style.display=S.roomReadOnly?'none':'';
  document.querySelectorAll('#mPaneStatus .status-btn').forEach(function(b){b.style.visibility=S.roomReadOnly?'hidden':'';});
  let note=$('roomReadOnlyNote');
  if(!note){
    const host=$('mPaneStatus');
    if(host){note=document.createElement('div');note.id='roomReadOnlyNote';note.style.cssText='font-size:13px;color:var(--text2);padding:6px 2px;';host.insertBefore(note,host.firstChild);}
  }
  if(note){note.textContent=S.roomReadOnly?ms('viewOnly'):'';note.style.display=S.roomReadOnly?'':'none';}
})();
document.querySelectorAll('.status-btn-admin').forEach(b=>{
const _isSelfInspect=S.role==='maid'&&S.room&&S.room.maidName&&S.room.maidName.split(',').map(n=>n.trim().toLowerCase()).includes(S.name.toLowerCase())&&S.room.status==='inspection';
const _btnStatus=(b.getAttribute('onclick')||'').replace(/^selStatus\('/,'').replace(/'\)$/,'');
const _showAdmin=S.role==='admin'||(_btnStatus==='vacant'&&(S.isInspector||_isSelfInspect));
b.style.display=_showAdmin?'':'none';
});
if(S.role==='admin'){renderMaidPicker(S.room.maidName||'');}
const inspSec=document.getElementById('inspectorOverrideSection');
const inspPicker=document.getElementById('inspectorOverridePicker');
if(inspSec&&inspPicker&&S.role==='admin'){
  if(S.room.status==='inspection'){
    inspSec.style.display='block';
    inspPicker.dataset.changed='0';
    const _adm=await loadAdminNames(false);
    const _mlow=S.maids.map(m=>String(m).toLowerCase());
    const allNames=[...S.maids,..._adm.filter(a=>!_mlow.includes(String(a).toLowerCase()))];
    inspPicker.innerHTML='<option value="">선택하세요 / Select</option>'+allNames.map(n=>'<option value="'+n+'"'+(S.room.inspectorName===n?' selected':'')+'>'+n+'</option>').join('');
  }else{inspSec.style.display='none';}
}else if(inspSec){inspSec.style.display='none';}
const staySec=$('stayDateSection');
if(staySec){
  if(S.role==='admin'&&(S.room.status==='occupied'||(S.room.status==='uncleaned'&&((S.stays||{})[no]||{}).statusSource==='timeout'))){
    const _st=(S.stays||{})[no];
    $('stayDateInput').value=(_st&&_st.checkoutDate)||'';
    if($('stayTimeInput'))$('stayTimeInput').value=(_st&&_st.checkoutTime)||'';
    if($('stayReasonInput'))$('stayReasonInput').value='';
    $('stayDateInput').min=S.stayToday||'';
    $('stayDateHint').textContent=(_st&&_st.checkoutDate)?'기본값은 입실 다음 날입니다. 연박이면 퇴실 날짜로 바꿔 주세요.':'퇴실예정일 기록이 없습니다. 날짜를 지정하면 자동 전환 대상에 포함됩니다.';
    staySec.style.display='block';
  }else{staySec.style.display='none';}
}
$('notesList').innerHTML='<div style="color:var(--text2);font-size:12px">로딩중...</div>';
$('roomModal').classList.add('open');
try{
const r=await api({action:'getRoomNotes',roomNo:no});
if(r.ok&&r.notes&&r.notes.length){
$('notesList').innerHTML=r.notes.slice().reverse().map(n=>
'<div class="note-item"><div class="note-meta">'+n.sender+' · '+fmt(n.timestamp)+'</div>'+esc(n.note)+'</div>'
).join('');
}else{
$('notesList').innerHTML='<div style="color:var(--text2);font-size:12px">메모 없음</div>';
}
}catch(e){}
try{
const rh=await api({action:'getRoomHistory',roomNo:no,limit:5});
const hl=$('historyList');
if(hl){
if(rh.ok&&rh.history&&rh.history.length){
hl.innerHTML=rh.history.map(h=>'<div class="note-item"><div class="note-meta">'+esc(h.changedBy||'?')+' · '+fmt(h.timestamp)+'</div>'+(KR[h.fromStatus]||h.fromStatus||'?')+' → '+(KR[h.toStatus]||h.toStatus||'?')+'</div>').join('');
}else{
hl.innerHTML='<div style="color:var(--text2);font-size:13px">이력 없음</div>';
}
}
}catch(e){}
}

function renderMaidPicker(currentMaid){
const picker=$('maidPicker');const display=$('maidSelectedDisplay');if(!picker)return;
let selected=new Set(currentMaid?currentMaid.split(',').map(n=>n.trim()).filter(Boolean):[]);
const maids=S.maids&&S.maids.length?S.maids:[];
const COLORS=['color-0','color-1','color-2','color-3','color-4'];
function renderButtons(){
picker.innerHTML='';
maids.forEach(function(name,idx){
const btn=document.createElement('button');
btn.className='maid-pick-btn'+(selected.has(name)?' selected selected-'+COLORS[idx%5]:'');
btn.textContent=name[0].toUpperCase()+name.slice(1);
btn.onclick=function(){
if(selected.has(name))selected.delete(name);else selected.add(name);
const val=Array.from(selected).join(',');
$('maidInput').value=val;
display.textContent=val?'배정: '+val:'배정 없음';
renderButtons();};
picker.appendChild(btn);});
const clr=document.createElement('button');
clr.className='maid-pick-btn-clear';clr.textContent='✕ 해제';
clr.onclick=function(){selected.clear();$('maidInput').value='';display.textContent='배정 없음';renderButtons();};
picker.appendChild(clr);}
renderButtons();
display.textContent=currentMaid?'배정: '+currentMaid:'배정 없음';
}
function closeModal(e){if(e.target.id==='roomModal'){closeRoomModal();}}
async function closeRoomModal(){
  if(stayDirty()){if(!(await guardStayUnsaved()))return;}
  $('roomModal').classList.remove('open');S.room=null;
}
function markOpenCard(){
  var open=$('roomModal')&&$('roomModal').classList.contains('open')&&S.room;
  document.querySelectorAll('.room-card.is-open').forEach(function(c){c.classList.remove('is-open');});
  if(!open)return;
  var no=String(S.room.roomNo);
  document.querySelectorAll('.room-card[data-room]').forEach(function(c){if(c.dataset.room===no)c.classList.add('is-open');});
}
async function quickAdvance(no){
  if(S._advBusy)return;
  no=String(no);
  var room=S.rooms.find(function(r){return String(r.roomNo)===no;});
  if(!room)return;
  if(S.role==='maid'&&!maidOwns(room)&&!(S.isInspector&&room.status==='inspection'&&(!room.inspectorName||room.inspectorName===S.name))){toast(ms('viewOnly'));return;}
  var st=room.status==='cleaned'?'inspection':room.status;
  var next=st==='uncleaned'?'cleaning':(st==='cleaning'?'inspection':null);
  if(!next){openRoom(no);return;}
  S._advBusy=true;showLoad(t('processing'));
  try{
    var r=await api({action:'updateRoom',roomNo:room.roomNo,status:next,updaterName:S.name,updaterRole:S.role});
    hideLoad();
    if(r&&r.ok===false){toast(t('saveFail'));}
    else{toast('✅ '+t('saveSuccess'));}
    await loadRooms(true);
  }catch(e){hideLoad();toast(t('saveFail'));}
  finally{S._advBusy=false;}
}
function selStatus(s){S.status=s;updBtns();}
function switchModalTab(tab){
const map={status:'mPaneStatus',note:'mPaneNote',hist:'mPaneHist'};
Object.keys(map).forEach(function(k){
const pane=$(map[k]);if(pane)pane.classList.toggle('active',k===tab);
});
document.querySelectorAll('.modal-tab-btn').forEach(function(b){
b.classList.toggle('active',b.getAttribute('data-tab')===tab);
});
}

function updBtns(){
const map={occupied:0,uncleaned:1,broken:2,cleaning:3,inspection:4,vacant:5,office:6};
document.querySelectorAll('.status-btn').forEach(b=>b.className=b.className.replace(/\bsel-\S+/g,'').trim());
if(S.status&&map[S.status]!==undefined){
const btns=document.querySelectorAll('.status-btn');
if(btns[map[S.status]])btns[map[S.status]].classList.add('sel-'+S.status);
}
}

async function saveRoom(){
if(stayDirty()){if(!(await guardStayUnsaved()))return;}
return _saveRoomCore();
}
async function _saveRoomCore(){
if(!S.room)return;
if(S.role==='maid'&&S.roomReadOnly){toast(ms('viewOnly'));return;}
const prevStatus=S.room.status;
const _stSaved=S.status;
try{
const calls=[];
if(S.status&&S.status!==prevStatus)
calls.push(api({action:'updateRoom',roomNo:S.room.roomNo,status:S.status,updaterName:S.name,updaterRole:S.role}));
if(S.role==='admin'){
const m=$('maidInput').value.trim();
if(m!==(S.room.maidName||''))calls.push(api({action:'assignMaid',roomNo:S.room.roomNo,maidName:m}));
}
const n=$('noteInput').value.trim();
if(n){
  calls.push(api({action:'addRoomNote',roomNo:S.room.roomNo,sender:S.name,role:S.role,note:n}));
}
const newInsp=document.getElementById('inspectorOverridePicker');
if(newInsp&&S.room&&S.room.status==='inspection'&&newInsp.dataset.changed==='1'){
  calls.push(api({action:'assignInspector',roomNo:S.room.roomNo,inspectorName:newInsp.value}));
}
const _roomSaved=S.room;
const _maidSaved=(S.role==='admin')?$('maidInput').value.trim():null;
try{
  const _ro=S.rooms.find(function(x){return String(x.roomNo)===String(_roomSaved.roomNo);});
  if(_ro){
    if(_stSaved&&_stSaved!==prevStatus)_ro.status=_stSaved;
    if(_maidSaved!==null)_ro.maidName=_maidSaved;
    render();stats();maidStats();
  }
}catch(_e){}
$('roomModal').classList.remove('open');
toast('저장 중...');
const _res=await Promise.all(calls);
const _bad=_res.find(function(x){return x&&x.ok===false;});
if(_bad){toast('저장실패: '+(_bad.error||''));await loadRooms(true);return;}
if(_stSaved==='cleaning'){
const _nm=$('maidInput').value.trim();
const _cm=S.room.maidName||'';
if(!_nm&&!_cm)setTimeout(function(){toast('⚠️ '+S.room.roomNo+'호 메이드 미배정 상태로 정비중 전환되었습니다');},400);
}
const _canInspect=S.role==='admin'||(S.role==='maid'&&(S.isInspector||(S.room.maidName&&S.room.maidName.split(',').map(n=>n.trim().toLowerCase()).includes(S.name.toLowerCase()))));
if(_canInspect&&prevStatus==='inspection'&&_stSaved==='vacant'){
await api({action:'assignMaid',roomNo:S.room.roomNo,maidName:''});
}
await loadRooms(true);toast('✅ 저장완료');
}catch(e){hideLoad();toast('저장실패');try{await loadRooms(true);}catch(_e2){}}
}


function renderTodayMaidBar(tally){
  const bar=$('todayMaidBar');
  if(!bar)return;
  bar.style.display=S.role==='admin'?'flex':'none';
  if(S.role!=='admin')return;
  if(!tally){
    tally={};
    (S.rooms||[]).forEach(function(r){
      if(!r.maidName)return;
      r.maidName.split(',').map(function(n){return n.trim();}).filter(Boolean).forEach(function(n){tally[n]=(tally[n]||0)+1;});
    });
  }else{
    const t2={};Object.keys(tally).forEach(function(n){t2[n]=tally[n].total;});tally=t2;
  }
  bar.innerHTML='';
  const label=document.createElement('span');
  label.textContent='오늘의 메이드:';
  label.className='bar-label';
  bar.appendChild(label);
  const names=Object.keys(tally);
  if(!names.length){
    const em=document.createElement('span');em.className='bar-label';em.textContent='오늘 배정된 메이드가 없습니다';bar.appendChild(em);
    return;
  }
  names.forEach(function(name){
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='chip maid-chip'+(S.maidFilter&&S.maidFilter.toLowerCase()===name.toLowerCase()?' on':'');
    btn.dataset.name=name;
    const mc=(typeof getMaidColorIdx==='function')?getMaidColorIdx(name):-1;
    const dot=document.createElement('span');dot.className='maid-dot';
    if(mc>=0)dot.style.background=MAID_COLORS[mc];else dot.style.background='var(--text2)';
    const nm=document.createElement('span');nm.textContent=name;
    const cnt=document.createElement('span');cnt.className='mc-n';cnt.textContent=tally[name]+'실';
    btn.appendChild(dot);btn.appendChild(nm);btn.appendChild(cnt);
    btn.title=name+' 배정 객실 '+tally[name]+'실 보기';
    btn.addEventListener('click',function(){
      const n=this.dataset.name;
      if(S.maidFilter&&S.maidFilter.toLowerCase()===n.toLowerCase()){S.maidFilter='';updateMaidStatHighlight('');updateStatCardHighlight();}
      else{S.maidFilter=n;updateMaidStatHighlight(n);document.querySelectorAll('.stat-card').forEach(function(c){c.classList.remove('active-filter');});}
      render();
      if(S.maidFilter){const g=$('roomsGrid');if(g&&g.scrollIntoView)g.scrollIntoView({behavior:'smooth',block:'start'});}
    });
    bar.appendChild(btn);
  });
  if(S.maidFilter){
    const clr=document.createElement('button');clr.type='button';clr.className='chip danger';clr.textContent='전체 보기';
    clr.addEventListener('click',function(){S.maidFilter='';updateMaidStatHighlight('');updateStatCardHighlight();render();});
    bar.appendChild(clr);
  }
}
const INSPECTOR_EXCLUDE=['장경순'];
function renderTodayInspectorBar(){
  const bar=$('todayInspectorBar');
  if(!bar)return;
  bar.style.display=S.role==='admin'?'flex':'none';
  if(S.role!=='admin')return;
  bar.innerHTML='';
  const inspectors=Array.isArray(S.maids)?S.maids:[];
  const _lc=function(x){return String(x||'').trim().toLowerCase();};
  const _maidSet=new Set(inspectors.map(_lc));
  const staff=(Array.isArray(S.adminNames)?S.adminNames:[]).filter(function(n){return n&&!_maidSet.has(_lc(n))&&INSPECTOR_EXCLUDE.indexOf(_lc(n))<0;});
  if(!S._adminLoadTried){S._adminLoadTried=true;loadAdminNames().then(function(){try{renderTodayInspectorBar();}catch(e){}});}
  const label=document.createElement('span');
  label.textContent='오늘의 인스펙터:';
  label.className='bar-label';
  bar.appendChild(label);
  if(!inspectors.length&&!staff.length&&S.maids!==undefined&&!S._maidsFailed){const em=document.createElement('span');em.className='bar-label';em.textContent='등록된 메이드가 없습니다';bar.appendChild(em);}
  const _mkChip=function(n,isStaff){
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=isStaff?n+' (관리자)':n;
    btn.dataset.name=n;
    btn.className='chip'+(_lc(S.todayInspector)===_lc(n)?' on':'');
    btn.addEventListener('click',function(){setTodayInspectorUI(this.dataset.name);});
    bar.appendChild(btn);
  };
  inspectors.forEach(function(n){_mkChip(n,false);});
  if(staff.length&&inspectors.length){const s2=document.createElement('span');s2.className='bar-sep';bar.appendChild(s2);}
  staff.forEach(function(n){_mkChip(n,true);});
  const clearBtn=document.createElement('button');
  clearBtn.textContent='해제';
  clearBtn.className='chip danger';
  clearBtn.addEventListener('click',function(){setTodayInspectorUI('');});
  bar.appendChild(clearBtn);
  const sep=document.createElement('span');
  sep.className='bar-sep';
  bar.appendChild(sep);
  const crossBtn=document.createElement('button');
  const crossOn=S.crossInspection;
  crossBtn.textContent=crossOn?'크로스 ON':'크로스 OFF';
  crossBtn.className='chip'+(crossOn?' on':'');
  crossBtn.title='크로스 인스펙션: 정비 메이드와 다른 메이드가 점검';
  crossBtn.addEventListener('click',function(){toggleCrossInspection();});
  bar.appendChild(crossBtn);
}
function setTodayInspectorUI(n){
  S.todayInspector=n;
  api({action:'setTodayInspector',inspector:n});
  renderTodayInspectorBar();
}
async function confirmReset(){
if(!confirm('⚠️ 전체 객실을 공실완료로 초기화합니다.\n재실·공실완료 포함 모든 상태가 초기화됩니다.\n정말 계속하시겠습니까?'))return;
if(!confirm('🔴 재확인: 정말로 전체 초기화하시겠습니까?'))return;
showLoad('초기화...');
try{await api({action:'resetRooms'});await loadRooms(true);hideLoad();toast('✅ 초기화완료');}
catch(e){hideLoad();toast('실패');}
}
async function openMaidMgmtModal(){$('maidMgmtList').innerHTML='<div style="color:var(--text2);font-size:12px">로딩중...</div>';$('maidMgmtModal').classList.add('open');await refreshMaidList();}
async function refreshMaidList(){const r=await api({action:'getMaids'});const box=$('maidMgmtList');if(!r.ok){box.innerHTML='<div style="color:var(--uncleaned)">로드 실패</div>';return;}const maids=r.maids||[];if(!maids.length){box.innerHTML='<div style="color:var(--text2);font-size:12px">등록된 메이드 없음</div>';return;}let pwStatus={};try{const sr=await api({action:'getMaidPasswordStatus'});if(sr.ok)pwStatus=sr.status||{};}catch(e){}box.innerHTML='';maids.forEach(function(name){const row=document.createElement('div');row.className='maid-row';const hasPw=!!pwStatus[name];const lockHtml=hasPw?'<span style="color:var(--vacant);font-size:11px;margin-left:6px;font-weight:600">🔒 설정됨</span>':'<span style="color:var(--text2);font-size:11px;margin-left:6px">🔓 미설정</span>';row.innerHTML='<span class="maid-row-name">👤 '+esc(name[0].toUpperCase()+name.slice(1))+lockHtml+'</span>';const btnWrap=document.createElement('div');btnWrap.style.cssText='display:flex;gap:6px;';if(hasPw){const rb=document.createElement('button');rb.className='maid-del-btn';rb.style.cssText='background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.4);color:var(--cleaning);';rb.textContent='비밀번호 초기화';rb.onclick=function(){resetMaidPw(name);};btnWrap.appendChild(rb);}const btn=document.createElement('button');btn.className='maid-del-btn';btn.textContent='삭제';btn.onclick=function(){removeMaid(name);};btnWrap.appendChild(btn);row.appendChild(btnWrap);box.appendChild(row);});}
async function resetMaidPw(name){if(!confirm(name+' 님의 비밀번호를 초기화하시겠습니까?\n초기화 후 이름만으로 다시 입장할 수 있습니다.'))return;showLoad('초기화 중...');const r=await api({action:'resetMaidPassword',name});hideLoad();if(r.ok){toast('✅ '+name+' 비밀번호 초기화 완료');await refreshMaidList();}else toast('초기화 실패: '+(r.error||''));}
async function syncMaids(){try{const r=await api({action:'getMaids'});if(r&&r.ok&&Array.isArray(r.maids))S.maids=r.maids;}catch(e){}}
window.syncMaids=syncMaids;
async function addMaid(){const inp=$('newMaidInput');const name=inp.value.trim();if(!name)return;showLoad('추가 중...');const r=await api({action:'addMaid',name});hideLoad();if(r.ok){inp.value='';toast('✅ '+name+' 추가완료');await refreshMaidList();await syncMaids();}else toast('추가 실패: '+(r.error||''));}
async function removeMaid(name){if(!confirm(name+' 님을 명단에서 삭제하시겠습니까?\n배정된 객실 및 인스펙터 지정도 자동으로 정리됩니다.'))return;showLoad('삭제 중...');const r=await api({action:'removeMaid',name});if(!r.ok){hideLoad();toast('삭제 실패: '+(r.error||''));return;}try{const rr=await api({action:'getRooms'});const rooms=rr.rooms||rr||[];const nameLc=name.toLowerCase();const maidTargets=rooms.filter(function(x){return x.maidName&&x.maidName.split(',').map(function(n){return n.trim().toLowerCase();}).includes(nameLc);});const inspTargets=rooms.filter(function(x){return x.inspectorName&&x.inspectorName.trim().toLowerCase()===nameLc;});for(const rm of maidTargets){const remain=rm.maidName.split(',').map(function(n){return n.trim();}).filter(function(n){return n&&n.toLowerCase()!==nameLc;}).join(', ');await api({action:'assignMaid',roomNo:rm.roomNo,maidName:remain});}for(const rm of inspTargets){await api({action:'assignInspector',roomNo:rm.roomNo,inspectorName:''});}try{const tr=await api({action:'getTodayInspector'});if(tr.ok&&tr.inspector&&tr.inspector.toLowerCase()===nameLc){await api({action:'setTodayInspector',inspector:''});S.todayInspector='';if(typeof renderTodayInspectorBar==='function')renderTodayInspectorBar();}}catch(e){}if(maidTargets.length||inspTargets.length){const rr2=await api({action:'getRooms'});S.rooms=rr2.rooms||rr2||[];render();}}catch(e){}hideLoad();toast('✅ '+name+' 삭제완료 (배정/인스펙터 정리 포함)');await refreshMaidList();await syncMaids();}
async function toggleCrossInspection(){
  const newVal=!S.crossInspection;
  const r=await api({action:'setCrossInspection',enabled:newVal});
  if(r.ok){S.crossInspection=newVal;renderTodayInspectorBar();toast(newVal?'🔀 크로스 인스펙션 ON':'👤 오늘의 인스펙터 모드');}
  else toast('설정 실패');
}
function closeMaidMgmtModal(e){if(!e||e.target.id==='maidMgmtModal')$('maidMgmtModal').classList.remove('open');}
function openSettingsModal(){$('settingsModal').classList.add('open');}
function closeSettingsModal(e){if(!e||e.target.id==='settingsModal')$('settingsModal').classList.remove('open');}
function openChangePinModal(){
S.pwSetupMode=false;
$('cpCurrent').value='';$('cpNew').value='';$('cpConfirm').value='';$('cpError').textContent='';
$('cpModalTitle').textContent='🔑 관리자 비밀번호 변경';
$('cpCurrentGroup').style.display='block';
$('changePinModal').classList.add('open');
}
function closeChangePinModal(e){if(!e||e.target.id==='changePinModal')$('changePinModal').classList.remove('open');}
async function savePin(){
const nw=$('cpNew').value.trim(),cf=$('cpConfirm').value.trim();
if(!nw||!cf){$('cpError').textContent='모든 항목을 입력하세요';return;}
if(nw.length<4){$('cpError').textContent='새 비밀번호는 4자 이상';return;}
if(nw!==cf){$('cpError').textContent='새 비밀번호가 일치하지 않습니다';return;}
const newHash=await sha256(nw);
if(S.pwSetupMode){
showLoad('설정 중...');
const r=await api({action:'setAdminPassword',name:S.pwSetupName,oldPassword:'',newPassword:newHash});
hideLoad();
if(r.ok){
$('changePinModal').classList.remove('open');
S.role='admin';S.name=r.name||S.pwSetupName;
sessionStorage.setItem('hk_role','admin');sessionStorage.setItem('hk_name',S.name);
toast('✅ 비밀번호 설정 완료');
go();
}else $('cpError').textContent=r.error||'설정 실패';
}else{
const cur=$('cpCurrent').value.trim();
if(!cur){$('cpError').textContent='현재 비밀번호를 입력하세요';return;}
const curHash=await sha256(cur);
showLoad('변경 중...');
const r=await api({action:'setAdminPassword',name:S.name,oldPassword:curHash,newPassword:newHash});
hideLoad();
if(r.ok){$('changePinModal').classList.remove('open');toast('✅ 비밀번호 변경 완료');}
else $('cpError').textContent=r.error||'변경 실패';
}
}
function openMaidPwModal(){
$('mpwCurrent').value='';$('mpwNew').value='';$('mpwConfirm').value='';$('mpwError').textContent='';
const oldGroup=$('maidPwOldGroup');
if(oldGroup)oldGroup.style.display=S.maidPasswordSet?'block':'none';
const desc=$('maidPwModalDesc');
if(desc)desc.textContent=S.maidPasswordSet?'비밀번호를 변경합니다.':'비밀번호를 설정하면 다음 로그인부터 이름+비밀번호로 입장합니다. 설정하지 않아도 계속 이름만으로 입장할 수 있습니다.';
$('maidPwModal').classList.add('open');
}
function closeMaidPwModal(e){if(!e||e.target.id==='maidPwModal')$('maidPwModal').classList.remove('open');}
async function saveMaidPassword(){
const oldRaw=$('mpwCurrent').value.trim();
const newRaw=$('mpwNew').value.trim();
const cfRaw=$('mpwConfirm').value.trim();
if(S.maidPasswordSet&&!oldRaw){$('mpwError').textContent='현재 비밀번호를 입력하세요';return;}
if(!newRaw||newRaw.length<4){$('mpwError').textContent='새 비밀번호는 4자리 이상';return;}
if(newRaw!==cfRaw){$('mpwError').textContent='새 비밀번호가 일치하지 않습니다';return;}
showLoad('비밀번호 저장 중...');
const oldHash=oldRaw?await sha256(oldRaw):'';
const newHash=await sha256(newRaw);
const r=await api({action:'setMaidPassword',name:S.name,oldPassword:oldHash,newPassword:newHash});
hideLoad();
if(r.ok){
S.maidPasswordSet=true;
sessionStorage.setItem('hk_maid_pwset','1');
$('maidPwModal').classList.remove('open');
toast('✅ 비밀번호가 저장되었습니다');
}else{
$('mpwError').textContent=r.error||'저장 실패';
}
}
function fmt(iso){if(!iso)return'';return new Date(iso).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

// ══════════════════════════════════════════════
// 패키지 B — 소리/진동 알림 시스템
// ══════════════════════════════════════════════
let _audioCtx = null;
let _soundEnabled = sessionStorage.getItem('hk_sound') !== '0'; // 기본 ON

function _getAudioCtx(){
  if(!_audioCtx) _audioCtx = new (window.AudioContext||window.webkitAudioContext)();
  // iOS: suspended 상태면 resume
  if(_audioCtx.state === 'suspended') _audioCtx.resume();
  return _audioCtx;
}

// 알림음 생성 (Web Audio API - 파일 없이 순수 코드로 생성)
function playSound(type){
  if(!_soundEnabled) return;
  try{
    const ctx = _getAudioCtx();
    if(type === 'chat'){
      // 채팅 알림: 짧고 맑은 "띵" (카카오톡 스타일)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    } else if(type === 'status'){
      // 상태변경 알림: 두 음 "딩동"
      [0, 0.18].forEach(function(delay, i){
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = i === 0 ? 784 : 523;
        gain.gain.setValueAtTime(0.35, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.25);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.25);
      });
    } else if(type === 'memo'){
      // 메모 알림: 세 음 올림 "띵띵띵"
      [0, 0.15, 0.30].forEach(function(delay){
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = 1047;
        gain.gain.setValueAtTime(0.3, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.12);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.12);
      });
    }
  }catch(e){}
}

function vibrate(pattern){
  if(!_soundEnabled) return;
  if(navigator.vibrate) navigator.vibrate(pattern||[100]);
}


function playStatusAlert(){
  playSound('status');
  vibrate([60,40,60]);
}

function playMemoAlert(){
  playSound('memo');
  vibrate([80,50,80,50,80]);
}

// iOS AudioContext unlock (첫 번째 사용자 인터랙션에서 실행)
function unlockAudio(){
  try{
    const ctx = _getAudioCtx();
    const buf = ctx.createBuffer(1,1,22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    document.removeEventListener('touchstart', unlockAudio);
    document.removeEventListener('click', unlockAudio);
  }catch(e){}
}
document.addEventListener('touchstart', unlockAudio, {once:true});
document.addEventListener('click', unlockAudio, {once:true});

function toggleSound(){
  _soundEnabled = !_soundEnabled;
  sessionStorage.setItem('hk_sound', _soundEnabled ? '1' : '0');
  const btn = $('soundToggleBtn');
  if(btn){
    btn.textContent = _soundEnabled ? '🔔' : '🔕';
    btn.title = _soundEnabled ? '알림 소리 ON' : '알림 소리 OFF';
  }
  toast(_soundEnabled ? '🔔 알림 소리 켜짐' : '🔕 알림 소리 꺼짐');
  if(_soundEnabled) playSound('chat'); // 미리듣기
}
// ── 관리자 관리 모달 ──
async function openAdminMgmtModal(){
  const box=$('adminMgmtList');
  if(box)box.innerHTML='<div style="color:var(--text2);font-size:12px">로딩중...</div>';
  $('adminMgmtModal').classList.add('open');
  await refreshAdminList();
}
function closeAdminMgmtModal(e){
  if(!e||e.target.id==='adminMgmtModal')$('adminMgmtModal').classList.remove('open');
}
async function refreshAdminList(){
  const r=await api({action:'getAdmins'});
  const box=$('adminMgmtList');
  if(!r.ok){box.innerHTML='<div style="color:var(--uncleaned)">로드 실패</div>';return;}
  const admins=r.admins||[];
  S.adminNames=admins.map(String);
  if(!admins.length){box.innerHTML='<div style="color:var(--text2);font-size:12px">등록된 관리자 없음</div>';return;}
  box.innerHTML='';
  admins.forEach(function(name){
    const row=document.createElement('div');
    row.className='maid-row';
    row.innerHTML='<span class="maid-row-name">👔 '+esc(name)+'</span>';
    const btn=document.createElement('button');
    btn.className='maid-del-btn';
    btn.textContent='삭제';
    btn.onclick=function(){removeAdminMember(name);};
    row.appendChild(btn);
    box.appendChild(row);
  });
}
async function addAdminMember(){
  const inp=$('newAdminInput');
  const name=inp.value.trim();
  if(!name)return;
  showLoad('추가 중...');
  const r=await api({action:'addAdmin',name});
  hideLoad();
  if(r.ok){inp.value='';toast('✅ '+name+' 추가완료');await refreshAdminList();}
  else toast('추가 실패: '+(r.error||''));
}
async function removeAdminMember(name){
  if(!confirm(name+' 님을 관리자 명단에서 삭제하시겠습니까?'))return;
  showLoad('삭제 중...');
  const r=await api({action:'removeAdmin',name});
  hideLoad();
  if(r.ok){toast('✅ '+name+' 삭제완료');await refreshAdminList();}
  else toast('삭제 실패: '+(r.error||''));
}

// ── 객실 상태변경 팝업 알림 시스템 (관리자 전용) ──
let _prevRoomMap = null;
let _popupQueue = [];
let _popupRunning = false;

const STATUS_POPUP_ICON = {
  occupied:'●', uncleaned:'●', cleaning:'●',
  inspection:'●', vacant:'●', broken:'●', cleaned:'●', office:'●'
};
const STATUS_POPUP_COLOR = {
  occupied:'#9FB0D3', uncleaned:'#FF8A73', cleaning:'#F2B84B',
  inspection:'#B6A3F0', vacant:'#6FD3A6', broken:'#AEB9BF', cleaned:'#B6A3F0', office:'#A9B3BC'
};

function fmtPopupTime(iso){
  if(!iso)return'';
  const d=new Date(iso);
  const mo=d.getMonth()+1;
  const dy=d.getDate();
  const hh=String(d.getHours()).padStart(2,'0');
  const mm=String(d.getMinutes()).padStart(2,'0');
  return mo+'/'+dy+' '+hh+':'+mm;
}

function detectRoomChanges(newRooms){
  if(S.role!=='admin')return;
  if(_prevRoomMap===null){
    _prevRoomMap={};
    newRooms.forEach(r=>{ _prevRoomMap[String(r.roomNo)]=r.status==='cleaned'?'inspection':r.status; });
    return;
  }
  const changed=[];
  newRooms.forEach(function(r){
    const no=String(r.roomNo);
    const newSt=r.status==='cleaned'?'inspection':r.status;
    const oldSt=_prevRoomMap[no];
    if(oldSt!==undefined && oldSt!==newSt){
      changed.push({roomNo:no,oldSt,newSt,maidName:r.maidName||'',updatedAt:r.updatedAt});
    }
    _prevRoomMap[no]=newSt;
  });
  if(changed.length){
    try{playStatusAlert();}catch(e){}
    changed.forEach(c=>_popupQueue.push(c));
  }
  if(changed.length && !_popupRunning) drainPopupQueue();
}

function drainPopupQueue(){
  if(!_popupQueue.length){_popupRunning=false;return;}
  _popupRunning=true;
  const item=_popupQueue.shift();
  showRoomChangePopup(item, function(){ setTimeout(drainPopupQueue, 280); });
}

function showRoomChangePopup(item, onDone){
  const color=STATUS_POPUP_COLOR[item.newSt]||'#6c8fff';
  const icon=STATUS_POPUP_ICON[item.newSt]||'🔔';
  const label=KR[item.newSt]||item.newSt;
  const timeStr=fmtPopupTime(item.updatedAt);
  const maidStr=item.maidName?'<span style="font-size:12px;font-weight:600;color:#CFC4F5;">'+esc(item.maidName)+'</span>':'';
  const timeEl=timeStr?'<span style="font-size:11px;color:#A9C2C8;">'+timeStr+'</span>':'';

  document.querySelectorAll('.room-change-popup').forEach(function(el){
    const cur=parseInt(el.style.bottom)||80;
    el.style.bottom=(cur+74)+'px';
  });

  const pop=document.createElement('div');
  pop.className='room-change-popup';
  pop.style.cssText=
    'position:fixed;bottom:80px;right:16px;z-index:9999;'+
    'background:#10242E;border:1px solid '+color+';border-left:4px solid '+color+';'+
    'border-radius:12px;padding:12px 16px;min-width:210px;max-width:280px;'+
    'box-shadow:0 4px 24px rgba(0,0,0,.55);transition:bottom .25s ease;'+
    'animation:rcpSlideIn .28s cubic-bezier(.16,1,.3,1);'+
    'cursor:pointer;display:flex;flex-direction:column;gap:5px;';

  pop.innerHTML=
    '<div style="display:flex;align-items:center;gap:8px;">'+
      '<span style="font-size:18px;line-height:1;">'+icon+'</span>'+
      '<span style="font-size:16px;font-weight:700;color:#fff;">'+item.roomNo+'호</span>'+
      '<span style="font-size:12px;font-weight:600;color:'+color+';">'+label+'</span>'+
    '</div>'+
    '<div style="display:flex;align-items:center;gap:6px;padding-left:26px;">'+
      maidStr+
      (maidStr&&timeEl?'<span style="color:#6C8790;font-size:11px;">·</span>':'')+
      timeEl+
    '</div>';

  let tid;
  const remove=function(){
    clearTimeout(tid);
    pop.style.animation='rcpSlideOut .22s ease forwards';
    setTimeout(function(){if(pop.parentNode)pop.parentNode.removeChild(pop);if(onDone)onDone();},220);
  };
  pop.onclick=remove;
  document.body.appendChild(pop);
  tid=setTimeout(remove, 4500);
}
AUTH.restore();
AUTH.initLogin();

// ── 업무일지 다운로드 ──
// 모든 시각은 KST(Asia/Seoul) 기준. 기기 시간대와 무관하게 동작하도록 직접 계산한다.
function kstYmd(dt){
const d=(dt instanceof Date)?dt:new Date(dt);
if(isNaN(d.getTime()))return '';
return new Date(d.getTime()+9*3600000).toISOString().slice(0,10);
}
function openReportModal(){
const today=kstYmd(new Date());
$('reportFrom').value=today;
$('reportTo').value=today;
$('reportModal').classList.add('open');
}
function closeReportModal(){$('reportModal').classList.remove('open');}

function setReportRange(range){
const now=Date.now();
const DAY=86400000;
if(range==='today'){
$('reportFrom').value=kstYmd(new Date(now));$('reportTo').value=kstYmd(new Date(now));
}else if(range==='yesterday'){
const y=kstYmd(new Date(now-DAY));
$('reportFrom').value=y;$('reportTo').value=y;
}else if(range==='7days'){
$('reportFrom').value=kstYmd(new Date(now-6*DAY));$('reportTo').value=kstYmd(new Date(now));
}
}

function fmtTime(ts){
if(!ts)return'';
return new Date(ts).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
function fmtTimeOnly(ts){
if(!ts)return'';
return new Date(ts).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'});
}
function calcDuration(startTs,endTs){
if(!startTs||!endTs)return'';
const diff=new Date(endTs)-new Date(startTs);
if(diff<0)return'';
const h=Math.floor(diff/3600000);
const m=Math.floor((diff%3600000)/60000);
return h>0?h+'시간 '+m+'분':m+'분';
}

// ── 업무일지 보조: 시각 해석 / 소요시간 / 정비 건 조립 ──
function rptFromMs(ms){
const k=new Date(ms+9*3600000).toISOString();
return {ms:ms,ymd:k.slice(0,10),hm:k.slice(11,16)};
}
// 서버가 주는 timestamp를 {ms, ymd, hm}(KST)로 해석. 해석 불가면 null.
// 'YYYY-MM-DD HH:mm(:ss)' 형태(시간대 표기 없음)는 KST로 간주한다.
function rptParseTs(ts){
if(ts===null||ts===undefined||ts==='')return null;
if(typeof ts==='number'){return isFinite(ts)?rptFromMs(ts):null;}
if(ts instanceof Date){return isNaN(ts.getTime())?null:rptFromMs(ts.getTime());}
const s=String(ts).trim();
const m=s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
if(m){
const ms=Date.parse(m[1]+'-'+m[2]+'-'+m[3]+'T'+m[4]+':'+m[5]+':'+(m[6]||'00')+'+09:00');
if(isNaN(ms))return null;
return {ms:ms,ymd:m[1]+'-'+m[2]+'-'+m[3],hm:m[4]+':'+m[5]};
}
const ms2=Date.parse(s);
return isNaN(ms2)?null:rptFromMs(ms2);
}
function rptDur(ms){
if(typeof ms!=='number'||!isFinite(ms)||ms<0)return '';
const total=Math.round(ms/60000);
const h=Math.floor(total/60);
const m=total%60;
return h>0?h+'시간 '+m+'분':m+'분';
}
// 같은 날이면 'HH:mm', 다른 날이면 'MM-DD HH:mm'
function rptHm(t,baseYmd){
if(!t)return '';
return t.ymd===baseYmd?t.hm:t.ymd.slice(5)+' '+t.hm;
}
function rptNormSt(s){
s=String(s===null||s===undefined?'':s).trim();
return s==='cleaned'?'inspection':s;
}

// RoomHistory(상태 변경 이력)에서 "정비 1건"(정비 시작 → 정비 완료 → 검수 완료)을 조립한다.
// 규칙(가정 — 업무일지 하단 주석과 HANDOFF에 명시):
//  · 메이드 = 정비 시작(→cleaning)을 누른 사람(역할 maid). 시작 기록이 없으면 정비 완료(→inspection)를 누른 메이드.
//  · 정비 완료 = →inspection 이력. 소요시간 = 정비 시작 ~ 정비 완료(검수 대기 시간 제외).
//  · 검수 완료 = →vacant 이력. 검수자 = 그 이력의 변경자.
//  · 검수 후 다시 →cleaning이면 같은 건의 재정비(시작은 최초 시각 유지, 재정비 횟수 표시).
//  · 건은 공실완료(vacant)로 닫힌다. 그 전에 다른 상태로 바뀌면 '중단'으로 닫는다.
function buildCleaningSessions(history,rooms){
const typeMap={};
(Array.isArray(rooms)?rooms:[]).forEach(function(rm){
if(!rm||rm.roomNo===undefined||rm.roomNo===null)return;
typeMap[String(rm.roomNo).trim()]=rm.typeName||rm.typeCode||'';
});
const ev=[];
(Array.isArray(history)?history:[]).forEach(function(h,i){
if(!h)return;
const t=rptParseTs(h.timestamp);
if(!t)return;
const no=String(h.roomNo===undefined||h.roomNo===null?'':h.roomNo).trim();
if(!no)return;
ev.push({i:i,t:t,no:no,from:rptNormSt(h.fromStatus),to:rptNormSt(h.toStatus),
by:String(h.changedBy||'').trim(),isMaid:h.role==='maid'});
});
ev.sort(function(a,b){return a.t.ms-b.t.ms||a.i-b.i;});

const open={};
const out=[];
function mk(e){
return {roomNo:e.no,type:typeMap[e.no]||'',maid:'',start:null,done:null,inspDone:null,
inspector:'',redo:0,flags:[]};
}
function close(s){
if(!s.maid)s.maid='';
out.push(s);
}
ev.forEach(function(e){
let s=open[e.no];
if(e.to==='cleaning'){
if(!s){s=mk(e);open[e.no]=s;s.start=e.t;}
else if(s.done){s.redo++;s.done=null;}
else if(!s.start){s.start=e.t;}
if(!s.maid&&e.isMaid&&e.by)s.maid=e.by;
}else if(e.to==='inspection'){
if(!s){s=mk(e);open[e.no]=s;s.flags.push('정비 시작 기록 없음');}
s.done=e.t;
if(!s.maid&&e.isMaid&&e.by)s.maid=e.by;
}else if(e.to==='vacant'){
if(s){
s.inspDone=e.t;s.inspector=e.by;
delete open[e.no];close(s);
}else if(e.from==='inspection'){
const lone=mk(e);
lone.inspDone=e.t;lone.inspector=e.by;
lone.flags.push('정비는 조회 기간 이전');
close(lone);
}
}else{
if(s){
s.flags.push('중단(→'+(e.to||'?')+')');
delete open[e.no];close(s);
}
}
});
Object.keys(open).forEach(function(no){
const s=open[no];
s.flags.push(s.done?'검수 대기':'정비 중');
close(s);
});
out.forEach(function(s){
s.ymd=(s.start||s.done||s.inspDone).ymd;
if(s.redo>0)s.flags.push('재정비 '+s.redo+'회');
});
out.sort(function(a,b){
const ka=(a.start||a.done||a.inspDone).ms,kb=(b.start||b.done||b.inspDone).ms;
return ka-kb;
});
return out;
}

// 업무일지 3개 표(+기존 현황/상세/이력)를 배열 형태로 조립. 화면·네트워크 의존 없음(검증 가능).
function buildReportSheets(r,from,to,nowText){
const rooms=Array.isArray(r&&r.rooms)?r.rooms:[];
const notes=Array.isArray(r&&r.notes)?r.notes:[];
const history=Array.isArray(r&&r.history)?r.history:[];
const KR_S={occupied:'재실',uncleaned:'미정비',cleaning:'정비중',
inspection:'인스펙션필요',vacant:'공실완료',broken:'고장',cleaned:'인스펙션필요',office:'사무실'};
const NO_MAID='미확인';

const sessions=buildCleaningSessions(history,rooms);

// 표 2) 메이드별 요약
const byMaid={};
sessions.forEach(function(s){
if(!s.start&&!s.done)return;
const name=s.maid||NO_MAID;
if(!byMaid[name])byMaid[name]={n:0,done:0,insp:0,durSum:0,durN:0};
const g=byMaid[name];
g.n++;
if(s.done)g.done++;
if(s.inspDone)g.insp++;
if(s.start&&s.done&&s.done.ms>=s.start.ms){g.durSum+=s.done.ms-s.start.ms;g.durN++;}
});
const maidKeys=Object.keys(byMaid).sort(function(a,b){
if(a===NO_MAID)return 1;
if(b===NO_MAID)return -1;
return byMaid[b].n-byMaid[a].n||(a<b?-1:a>b?1:0);
});
const maidRows=maidKeys.map(function(k){
const g=byMaid[k];
return [k,g.n,g.done,g.insp,g.durN?rptDur(g.durSum/g.durN):''];
});
let tn=0,td=0,ti=0,ts=0,tc=0;
maidKeys.forEach(function(k){const g=byMaid[k];tn+=g.n;td+=g.done;ti+=g.insp;ts+=g.durSum;tc+=g.durN;});

// 객실 현황(현재 시점 스냅샷)
const sc={occupied:0,uncleaned:0,cleaning:0,inspection:0,vacant:0,broken:0};
rooms.forEach(function(rm){
const st=rptNormSt(rm.status);
if(sc[st]!==undefined)sc[st]++;
});

const summary=[
['호텔 어라운드 속초 — 업무일지'],
['기간',from+' ~ '+to],
['생성일시',nowText],
[],
['[ 객실 현황 ] (생성 시점 기준)'],
['재실','미정비','정비중','인스펙션필요','공실완료','고장'],
[sc.occupied,sc.uncleaned,sc.cleaning,sc.inspection,sc.vacant,sc.broken],
[],
['[ 메이드별 요약 ] (기간 내 정비 이력 기준)'],
['메이드','정비 건수','정비 완료','검수 완료','평균 소요시간']
];
if(maidRows.length){
maidRows.forEach(function(row){summary.push(row);});
summary.push(['합계',tn,td,ti,tc?rptDur(ts/tc):'']);
}else{
summary.push(['해당 기간 정비 기록이 없습니다.','','','','']);
}
summary.push([]);
summary.push(['※ 정비 건수 = 정비 시작 기록이 있는 건. 소요시간 = 정비 시작 ~ 정비 완료(검수 대기 시간 제외).']);
summary.push(['※ 정비 시작을 관리자가 눌렀거나 기록이 없으면 메이드가 "미확인"으로 표시됩니다. 상세는 [정비내역] 시트.']);

// 표 1) 정비 내역
const logHead=['날짜','메이드','객실','객실 타입','정비 시작','정비 완료','소요시간','검수자','검수 완료','비고'];
const log=[logHead];
sessions.forEach(function(s){
log.push([
s.ymd,
s.maid||NO_MAID,
s.roomNo,
s.type,
rptHm(s.start,s.ymd),
rptHm(s.done,s.ymd),
(s.start&&s.done)?rptDur(s.done.ms-s.start.ms):'',
s.inspector,
rptHm(s.inspDone,s.ymd),
s.flags.join(' / ')
]);
});
if(!sessions.length)log.push(['해당 기간 정비 기록이 없습니다.','','','','','','','','','']);

// 객실 상세(현재 상태 + 메모) — 기존 구성 유지
const noteMap={};
notes.forEach(function(n){
if(!n)return;
const no=String(n.roomNo);
if(!noteMap[no])noteMap[no]=[];
const t=n.timestamp?new Date(n.timestamp).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}):'';
noteMap[no].push('['+t+'] '+n.sender+': '+n.note);
});
const stepMap={};
history.forEach(function(h){
if(!h)return;
const no=String(h.roomNo);
if(!stepMap[no])stepMap[no]={};
const st=rptNormSt(h.toStatus);
if(['cleaning','inspection','vacant'].includes(st)){
stepMap[no][st]=h.timestamp;
}
});
const detail=[
['객실번호','타입','담당 메이드','현재상태','정비시작','인스펙션요청','공실완료','소요시간','메모']
].concat(rooms.map(function(rm){
const no=String(rm.roomNo);
const steps=stepMap[no]||{};
const tCleaning=steps['cleaning']||'';
const tInspection=steps['inspection']||'';
const tVacant=steps['vacant']||'';
return [
rm.roomNo,
rm.typeCode,
rm.maidName||'미배정',
KR_S[rm.status]||rm.status,
fmtTimeOnly(tCleaning),
fmtTimeOnly(tInspection),
fmtTimeOnly(tVacant),
calcDuration(tCleaning,tVacant),
(noteMap[no]||[]).join('\n')
];
}));

// 변경 이력 — 기존 구성 유지(역할 표기만 maid 여부로 판정)
const hist=[
['변경시각','객실번호','이전상태','변경후상태','변경자','역할']
].concat(history.filter(Boolean).map(function(h){
return [
fmtTime(h.timestamp),
h.roomNo,
KR_S[h.fromStatus]||h.fromStatus||'',
KR_S[h.toStatus]||h.toStatus||'',
h.changedBy||'',
h.role==='maid'?'메이드':'관리자'
];
}));

return {summary:summary,log:log,logCount:sessions.length,detail:detail,hist:hist};
}

async function downloadReport(){
const from=$('reportFrom').value;
const to=$('reportTo').value;
if(!from||!to){toast('날짜를 선택하세요');return;}
if(from>to){toast('시작일이 종료일보다 늦습니다');return;}
showLoad('업무일지 생성 중...');
try{
const r=await api({action:'getReportData',dateFrom:from,dateTo:to});
if(!r||!r.ok){hideLoad();toast('데이터 로드 실패');return;}
const nowText=new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
const sh=buildReportSheets(r,from,to,nowText);

const wb=XLSX.utils.book_new();
const ws1=XLSX.utils.aoa_to_sheet(sh.summary);
ws1['!cols']=[{wch:26},{wch:12},{wch:12},{wch:14},{wch:16},{wch:10}];
XLSX.utils.book_append_sheet(wb,ws1,'업무요약');
const wsLog=XLSX.utils.aoa_to_sheet(sh.log);
wsLog['!cols']=[{wch:12},{wch:12},{wch:8},{wch:14},{wch:12},{wch:12},{wch:12},{wch:12},{wch:12},{wch:34}];
if(sh.logCount>0)wsLog['!autofilter']={ref:'A1:J'+(sh.logCount+1)};
XLSX.utils.book_append_sheet(wb,wsLog,'정비내역');
const ws2=XLSX.utils.aoa_to_sheet(sh.detail);
ws2['!cols']=[{wch:10},{wch:12},{wch:16},{wch:14},{wch:12},{wch:12},{wch:12},{wch:12},{wch:40}];
XLSX.utils.book_append_sheet(wb,ws2,'객실상세');
const ws3=XLSX.utils.aoa_to_sheet(sh.hist);
ws3['!cols']=[{wch:18},{wch:10},{wch:14},{wch:14},{wch:12},{wch:8}];
XLSX.utils.book_append_sheet(wb,ws3,'변경이력');
const fname='HK_업무일지_'+from+(from!==to?'~'+to:'')+'.xlsx';
XLSX.writeFile(wb,fname);
hideLoad();closeReportModal();toast('✅ 다운로드 완료');
}catch(e){hideLoad();toast('오류: '+e.message);}
}

async function openInspectorModal(){
  const box=$('inspectorList');
  if(box)box.innerHTML='<div style="color:var(--text2);font-size:12px">로딩중...</div>';
  $('inspectorModal').classList.add('open');
await refreshInspectorList();
}
function closeInspectorModal(e){
if(!e||e.target.id==='inspectorModal')$('inspectorModal').classList.remove('open');
}
async function refreshInspectorList(){
const box=$('inspectorList');
if(!box)return;
const rs=await Promise.all([api({action:'getInspectors'}),api({action:'getMaids'}),loadAdminNames(true)]);
const r=rs[0],rm=rs[1],adminNames=rs[2]||[];
const lower=function(a){return String(a).toLowerCase();};
const inspectors=(r&&r.ok)?(r.inspectors||[]):[];
const maids=(rm&&rm.ok)?(rm.maids||[]):[];
const adminLower=adminNames.map(lower);
const insLower=inspectors.map(lower);
const maidTargets=maids.filter(function(m){return !adminLower.includes(lower(m));});
if(!adminNames.length&&!maidTargets.length){box.innerHTML='<div style="color:var(--text2);font-size:12px">대상 없음</div>';return;}
box.innerHTML='';
function addHeader(text,withTop){
const h=document.createElement('div');
h.style.cssText='font-size:11px;font-weight:600;color:var(--text2);text-transform:uppercase;letter-spacing:.05em;padding:'+(withTop?'10px 0 6px;margin-top:4px;border-top:1px solid var(--border);':'0 0 6px;');
h.textContent=text;
box.appendChild(h);
}
function addRow(name,isAdmin){
const row=document.createElement('div');
row.style.cssText='display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border);';
row.innerHTML='<span style="font-size:14px">'+(isAdmin?'👔':'👤')+' '+esc(name)+'</span>';
if(isAdmin){
const badge=document.createElement('span');
badge.style.cssText='padding:6px 10px;border-radius:8px;font-size:12px;font-weight:600;background:var(--surface2);color:var(--text2);';
badge.textContent='상시 가능 / Always';
row.appendChild(badge);
}else{
const tog=document.createElement('button');
let on=insLower.includes(lower(name));
let busy=false;
const paint=function(){
tog.style.cssText='padding:6px 14px;border-radius:8px;border:none;cursor:pointer;font-size:13px;font-weight:600;transition:all 0.2s;background:'+(on?'var(--vacant)':'var(--surface2)')+';color:'+(on?'#fff':'var(--text2)');
tog.textContent=on?'ON ✓':'OFF';
};
paint();
tog.onclick=async function(){
if(busy)return;
busy=true;
const next=!on;
on=next;paint();tog.style.opacity='0.6';
const res=await api({action:'setInspector',maidName:name,active:next});
if(!res||!res.ok){on=!next;paint();toast('저장 실패 / Save failed: '+((res&&res.error)||'no response'));}
tog.style.opacity='1';
busy=false;
};
row.appendChild(tog);
}
box.appendChild(row);
}
if(adminNames.length){addHeader('관리자 / Admin',false);adminNames.forEach(function(n){addRow(n,true);});}
if(maidTargets.length){addHeader('메이드 / Maid',adminNames.length>0);maidTargets.forEach(function(n){addRow(n,false);});}
}

(function(){
const _bb=$('batchBar');
if(_bb&&window.ResizeObserver){
new ResizeObserver(function(){syncBatchBarPadding();}).observe(_bb);
}
})();

(function(){
  const rm=document.getElementById('roomModal');
  if(rm&&window.MutationObserver)new MutationObserver(markOpenCard).observe(rm,{attributes:true,attributeFilter:['class']});
  const rg=document.getElementById('roomsGrid');
  if(rg&&window.MutationObserver)new MutationObserver(markOpenCard).observe(rg,{childList:true});
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&rm&&rm.classList.contains('open'))closeRoomModal();
  });
})();

/* 직원 포털 연동: 직원 조작을 포털에 알리고, 포털이 로그아웃하면 이 앱도 로그아웃한다.
   메이드 계정은 포털과 무관하므로 제외한다(공용 기기에서 포털 로그아웃이 메이드 화면을 끊지 않게). */
if (window.HaBridge) {
  window.HaBridge.init({
    isActive: function () { return !!(window.AUTH && AUTH.st && AUTH.st.token && AUTH.st.role && AUTH.st.role !== 'maid'); },
    onPortalLogout: function () { logout(); }
  });
}
