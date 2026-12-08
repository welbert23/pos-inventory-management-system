/* ============================================================
   MODULE: 00-core.js
   core - constants, helpers, categories, MySQL layer, audit, migration
   ============================================================ */

/* ============================================================
   SALES & INVENTORY POS - Point of Sales & Inventory Management System
   MySQL-backed, role-aware — index.html + styles.css + app.js
   ============================================================ */
const DB_KEY='sipos_db_v2',SESSION_KEY='sipos_session_v1';
const ROLE_LABEL={superadmin:'Superadmin',client:'Client',cashier:'Cashier',inventory:'Inventory'};
const CAN={
  manageUsers:r=>r==='superadmin',
  viewReports:r=>r==='superadmin'||r==='client',
  usePOS:r=>r==='superadmin'||r==='client'||r==='cashier',
  salesOps:r=>r==='superadmin'||r==='client',
  manageSchedules:r=>r==='superadmin'||r==='client',
  editStock:r=>r==='superadmin'||r==='client'||r==='inventory',
  deleteStock:r=>r==='superadmin'||r==='client',
  manageStock:r=>r==='superadmin'||r==='client'
};
let _catColorCache={key:'',map:{}};
function hslHex(h,s,l){
  s/=100;l/=100;
  const k=n=>(n+h/30)%12;
  const a=s*Math.min(l,1-l);
  const f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));
  const v=n=>Math.round(255*f(n)).toString(16).padStart(2,'0');
  return '#'+v(0)+v(8)+v(4);
}
function catColorAt(i){
  const hue=(i*137.508)%360,tier=Math.floor(i/360);
  return hslHex(hue,68-(tier%3)*8,38+(Math.floor(tier/3)%2)*12);
}
function catColorMap(){
  const db=load(),cats=[];
  const push=c=>{if(c&&!cats.some(x=>x.toLowerCase()===String(c).toLowerCase()))cats.push(c)};
  (db.itemCats||[]).forEach(push);
  (db.items||[]).forEach(i=>push(i.category));
  (db.ingCats||[]).forEach(push);
  (db.ingredients||[]).forEach(g=>push(g.category));
  const key=cats.join('\u0001');
  if(_catColorCache.key===key)return _catColorCache.map;
  const map={};cats.forEach((c,i)=>map[c]=catColorAt(i));
  _catColorCache={key,map};
  return map;
}
function catColor(c){return catColorMap()[c]||'#6B7280'}
function itemCats(){const db=load();return ['All',...new Set([...(db.itemCats||[]),...(db.items||[]).map(i=>i.category).filter(Boolean)])]}
function ingCats(){const db=load();return ['All',...new Set([...(db.ingCats||[]),...(db.ingredients||[]).map(g=>g.category).filter(Boolean)])]}
function addCategory(kind,name){
  const db=load(),key=kind==='item'?'itemCats':'ingCats',clean=String(name||'').trim();
  if(!clean)return '';
  if(!db[key])db[key]=[];
  const found=db[key].find(c=>c.toLowerCase()===clean.toLowerCase());
  if(found)return found;
  db[key].push(clean);return clean;
}
function catOptions(kind,selected){
  const list=(kind==='item'?itemCats():ingCats()).slice(1);
  return list.map(c=>`<option ${c===selected?'selected':''}>${esc(c)}</option>`).join('')+'<option value="__new__">+ Add new category…</option>';
}
function catChanged(kind,p,sel){
  if(sel.value==='__new__'){
    const prev=sel.dataset.prev||sel.options[0]?.value||'';
    $('#'+p+'_cat_box').style.display='flex';
    $('#'+p+'_cat_new').focus();
    sel.value=prev;
  }else{
    sel.dataset.prev=sel.value;
    $('#'+p+'_cat_box').style.display='none';
  }
}
function commitNewCat(kind,p){
  if(!requireEdit())return;
  const inp=$('#'+p+'_cat_new'),name=inp?.value.trim();
  if(!name)return toast('Enter category name');
  const list=kind==='item'?itemCats():ingCats();
  if(list.some(c=>c.toLowerCase()===name.toLowerCase()))return toast('Category already exists');
  const final=addCategory(kind,name);
  save(load());logAction('category',kind,final,final);
  const sel=$('#'+p+'_cat');
  sel.innerHTML=catOptions(kind,final);
  sel.dataset.prev=final;
  inp.value='';
  $('#'+p+'_cat_box').style.display='none';
  toast('Category added — '+final);
}
function manageCategories(kind){
  if(!requireSuper())return;
  if(!['item','ingredient'].includes(kind))return toast('Unknown category type');
  renderCategoryManager(kind);
}
function renderCategoryManager(kind){
  const db=load(),label=kind==='item'?'Item':'Ingredient';
  const cats=(kind==='item'?itemCats():ingCats()).slice(1);
  const records=kind==='item'?db.items:db.ingredients;
  const rows=cats.map((name,index)=>{
    const used=records.filter(record=>String(record.category||'').toLowerCase()===name.toLowerCase()).length;
    return`<tr><td><input id="managedCategory${index}" maxlength="60" value="${esc(name)}"></td><td class="num">${used}</td><td><div class="act"><button class="btn btn-ghost btn-sm" onclick="renameManagedCategory(${jsq(kind)},${jsq(name)},${index})">Rename</button>${used?'<span class="pill mut">In use</span>':`<button class="btn btn-ghost btn-sm" onclick="deleteManagedCategory(${jsq(kind)},${jsq(name)})">Delete</button>`}</div></td></tr>`;
  }).join('');
  openModal(`<h3>Manage ${label} Categories</h3><div class="msub">Rename updates linked ${kind==='item'?'items':'ingredients'}. Categories in use cannot be deleted; move their records first.</div>
    <div class="tbl-wrap tbl-compact"><table><thead><tr><th>Category</th><th>Records</th><th>Actions</th></tr></thead><tbody>${rows||'<tr><td colspan="3" class="card-empty">No categories</td></tr>'}</tbody></table></div>
    <div class="toolrow" style="margin-top:12px"><input id="newManagedCategory" maxlength="60" placeholder="New category name" style="flex:1"><button class="btn btn-sm" onclick="addManagedCategory(${jsq(kind)})">Add category</button></div>
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Done</button></div>`,true);
}
function refreshCategoryPage(kind){
  if(kind==='item'){invCat='All';renderInventory()}
  else{ingCat='All';renderIngredients()}
}
function addManagedCategory(kind){
  if(!requireSuper())return;
  const input=$('#newManagedCategory'),name=String(input.value||'').trim();
  if(!name)return toast('Enter a category name');
  if(name.length>60)return toast('Category name is too long');
  const db=load(),list=kind==='item'?db.itemCats:db.ingCats;
  if(list.some(category=>category.toLowerCase()===name.toLowerCase()))return toast('Category already exists');
  list.push(name);
  save(db);logAction('add','category',kind+':'+name,name,null,{name});
  refreshCategoryPage(kind);renderCategoryManager(kind);toast('Category added');
}
function renameManagedCategory(kind,oldName,index){
  if(!requireSuper())return;
  const input=$('#managedCategory'+index),name=String(input.value||'').trim();
  if(!name)return toast('Enter a category name');
  if(name.length>60)return toast('Category name is too long');
  if(name.toLowerCase()===oldName.toLowerCase())return;
  const db=load(),list=kind==='item'?db.itemCats:db.ingCats;
  const all=kind==='item'?itemCats().slice(1):ingCats().slice(1);
  if(all.some(category=>category.toLowerCase()===name.toLowerCase()))return toast('Category already exists');
  const categoryIndex=list.findIndex(category=>category.toLowerCase()===oldName.toLowerCase());
  if(categoryIndex<0)list.push(name);
  else list[categoryIndex]=name;
  const records=kind==='item'?db.items:db.ingredients;
  let updated=0;
  records.forEach(record=>{if(String(record.category||'').toLowerCase()===oldName.toLowerCase()){record.category=name;updated++}});
  save(db);logAction('edit','category',kind+':'+oldName,'Renamed category to '+name,{name:oldName},{name,updated_records:updated});
  refreshCategoryPage(kind);renderCategoryManager(kind);toast('Category renamed');
}
function deleteManagedCategory(kind,name){
  if(!requireSuper())return;
  const db=load(),records=kind==='item'?db.items:db.ingredients;
  const used=records.filter(record=>String(record.category||'').toLowerCase()===name.toLowerCase()).length;
  if(used)return toast('Move linked records to another category first');
  const list=kind==='item'?db.itemCats:db.ingCats,index=list.findIndex(category=>category.toLowerCase()===name.toLowerCase());
  if(index<0)return toast('Category no longer exists');
  list.splice(index,1);
  save(db);logAction('delete','category',kind+':'+name,name,{name});
  refreshCategoryPage(kind);renderCategoryManager(kind);toast('Category deleted');
}
function expStatus(exp){if(!exp)return null;const d=new Date(exp),t=new Date();if(exp<todayStr())return{st:'bad',lb:'EXPIRED'};const days=Math.floor((d-t)/864e5);if(days<=3)return{st:'warn',lb:'EXP SOON'};return null}
const qty=n=>Number.isInteger(n)?n:Number(Number(n||0).toFixed(2));
/* --- helpers --- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Safe value for inline event handlers, e.g. onclick="pick(${jsq(id)})".
// JSON-encodes first, then HTML-escapes so the browser decodes back to a valid
// JavaScript string literal instead of breaking out of the handler.
const jsq=s=>esc(JSON.stringify(String(s??'')));
const money=n=>'PHP '+Number(n||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const money0=n=>Number(n||0).toLocaleString('en-PH',{maximumFractionDigits:2});
const todayStr=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
const fmtDT=iso=>{const d=new Date(iso);return d.toLocaleString('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})};
const fmtD=iso=>{const d=new Date(iso);return d.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const refNo=()=>{const db=load();const n=db.meta.seq+1;db.meta.seq=n;save(db);return'QF-'+new Date().toISOString().slice(0,10).replace(/-/g,'')+'-'+String(n).padStart(4,'0')};
let _toastTimer;
function toast(msg){const t=$('#toast'),tx=$('#toastTxt');tx.textContent=msg;t.classList.add('show');clearTimeout(_toastTimer);_toastTimer=setTimeout(()=>t.classList.remove('show'),2500)}
const hideToast=()=>{const t=$('#toast');if(t)t.classList.remove('show');clearTimeout(_toastTimer)};

/* --- storage: MySQL via api.php (every change is a real SQL write) --- */
const IS_GH_PAGES = /\.github\.io$/i.test(location.hostname);
const IS_LOCAL = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/i.test(location.hostname);
const IS_TUNNEL = /\.trycloudflare\.com$/i.test(location.hostname);
const API_QUERY = new URLSearchParams(location.search).get('api');
const API_LIST_KEY = 'sipos_api_urls_v1';
function normalizeApiUrl(value){
  const s=String(value||'').trim();
  if(!/^https?:\/\//i.test(s)||/[?]/.test(s)) return s;
  const base=s.replace(/\/+$/,'');
  return /\.php$/i.test(base)?base:(base+'/pos-server/api.php');
}
function parseApiList(value){
  if(!value) return [];
  return String(value).split(',').map(normalizeApiUrl).filter(s=>/^https?:\/\//i.test(s));
}
let API_CHOICES=[];
try{const saved=JSON.parse(localStorage.getItem(API_LIST_KEY)||'[]');if(Array.isArray(saved))API_CHOICES=saved.filter(s=>typeof s==='string')}catch(e){}
const QUERIED_APIS=parseApiList(API_QUERY);
if(QUERIED_APIS.length){
  API_CHOICES=QUERIED_APIS.concat(API_CHOICES.filter(u=>!QUERIED_APIS.includes(u))).slice(0,5);
  try{localStorage.setItem(API_LIST_KEY,JSON.stringify(API_CHOICES));localStorage.setItem('sipos_api_url',API_CHOICES[0])}catch(e){}
}
if (IS_GH_PAGES) history.replaceState(null, '', location.pathname);
const CONFIGURED_APIS=parseApiList(window.POS_API_URL);
const FALLBACK_APIS=parseApiList((()=>{try{return localStorage.getItem('sipos_api_url')||''}catch(e){return''}})());
let APIS;
if(IS_GH_PAGES){
  APIS = QUERIED_APIS.length ? QUERIED_APIS
    : (CONFIGURED_APIS.length ? CONFIGURED_APIS
    : (API_CHOICES.length ? API_CHOICES
    : (FALLBACK_APIS.length ? FALLBACK_APIS : ['api.php'])));
}else if(IS_LOCAL){
  APIS=['http://localhost/pos-server/api.php'];
}else if(IS_TUNNEL){
  APIS=['/pos-server/api.php'];
}else{
  APIS=[CONFIGURED_APIS[0]||'api.php'];
}
const API=APIS[0];
function rememberApi(i){
  if(i<=0||i>=APIS.length)return;
  const chosen=APIS[i];
  APIS=[chosen].concat(APIS.filter((_,n)=>n!==i));
  try{localStorage.setItem(API_LIST_KEY,JSON.stringify(APIS.slice(0,5)));localStorage.setItem('sipos_api_url',chosen)}catch(e){}
}
const TOKEN_KEY = 'sipos_token_v1';
function authToken(){return localStorage.getItem(TOKEN_KEY)||''}
function authHeaders(extra={}){return Object.assign({'Content-Type':'application/json','X-POS-Token':authToken()},extra||{})}
const RETRYABLE_STATUS=new Set([502,503,504,524]);
async function apiFetch(action,opts={}){
  let lastErr=null;
  for(let i=0;i<APIS.length;i++){
    try{
      const r=await fetch(APIS[i]+'?action='+action,Object.assign({cache:'no-store'},opts,{headers:authHeaders(opts.headers||{})}));
      if(RETRYABLE_STATUS.has(r.status)&&i<APIS.length-1){lastErr=new Error('Tunnel '+r.status+' at '+APIS[i]);continue}
      rememberApi(i);
      if(r.status===401){
        localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(SESSION_KEY);
        const e=new Error('Session expired');e.name='SessionExpired';throw e;
      }
      return r;
    }catch(e){if(e.name==='SessionExpired')throw e;lastErr=e}
  }
  throw lastErr||new Error('No API endpoint available');
}
const OFFLINE_KEY='sipos_offline_queue_v1';
let DB=null, OFFLINE=false, _syncTimer=null, _syncing=false, _dirty=false;

function emptyDB(){return{meta:{seq:0,seed:''},itemCats:[],ingCats:[],items:[],ingredients:[],transactions:[],customers:[],users:[]}}
function load(){if(!DB)DB=emptyDB();return DB}
function session(){try{return JSON.parse(localStorage.getItem(SESSION_KEY))}catch(e){return null}}
const SIDE_HIDDEN_KEY='sipos_side_hidden_v1';
function applySidebar(){
  const hidden=localStorage.getItem(SIDE_HIDDEN_KEY)==='1';
  const app=$('#app');if(app)app.classList.toggle('sidebar-hidden',hidden);
  const btn=$('#sideToggle');
  if(btn){btn.setAttribute('aria-expanded',hidden?'false':'true');btn.title=hidden?'Show menu':'Hide menu';btn.setAttribute('aria-label',hidden?'Show menu':'Hide menu')}
}
function toggleSidebar(){
  const hidden=localStorage.getItem(SIDE_HIDDEN_KEY)!=='1';
  localStorage.setItem(SIDE_HIDDEN_KEY,hidden?'1':'0');
  applySidebar();
}

function dbStatus(kind,txt){const el=$('#dbChip');if(!el)return;el.className='dbchip '+kind;el.innerHTML='<i></i><span>'+txt+'</span>'}
function syncDbTools(){const el=$('#dbTools');if(!el)return;const s=session();el.style.display=s&&s.role==='superadmin'?'flex':'none'}
function requireSuper(){const s=session();if(!s||s.role!=='superadmin'){toast('Superadmin only');return false}return true}
function logAction(action,entity,entityId,summary,before,after){
  const s=session()||{},u=(DB?.users||[]).find(x=>x.id===s.id)||s;
  const payload={ts:new Date().toISOString(),actor_id:u.id||'',actor_name:u.name||'',actor_username:u.username||'',actor_role:u.role||'',action,entity,entity_id:String(entityId||''),summary:summary||'',before:before?JSON.stringify(before):null,after:after?JSON.stringify(after):null};
  apiFetch('audit',{method:'POST',body:JSON.stringify(payload),keepalive:true}).catch(e=>console.error('[POS] audit log failed:',e));
}
function save(db){DB=db;if(OFFLINE){localStorage.setItem(OFFLINE_KEY,JSON.stringify(db));dbStatus('err','DB offline — queued');return}_dirty=true;dbStatus('pending','Saving…');clearTimeout(_syncTimer);_syncTimer=setTimeout(()=>flushDB(),100)}
async function flushDB(force){
  if(OFFLINE||!DB||_syncing||(!_dirty&&!force))return;
  _syncing=true;_dirty=false;
  const snapshot=JSON.stringify(DB);
  dbStatus('saving','Saving…');
  try{
    const r=await apiFetch('save',{method:'POST',body:snapshot});
    const j=await r.json();
    if(!j.ok)throw new Error(j.error||'Database error');
    localStorage.removeItem(OFFLINE_KEY);
    // Don't keep a newly typed plaintext password in the client copy once the
    // server has hashed it. Further saves send '***', which the API treats as
    // "keep the stored hash".
    (DB.users||[]).forEach(u=>{if(u.password&&u.password!=='***')u.password='***'});
    dbStatus('ok','MySQL connected');
  }catch(e){
    console.error('[POS] MySQL save failed:',e);
    localStorage.setItem(OFFLINE_KEY,snapshot);
    dbStatus('err','DB offline — queued');_dirty=true;
  }finally{_syncing=false;if(_dirty&&!OFFLINE)_syncTimer=setTimeout(()=>flushDB(),1500)}
}
async function pushQueued(){
  const q=localStorage.getItem(OFFLINE_KEY);
  if(!q)return false;
  try{
    const r=await apiFetch('save',{method:'POST',body:q});
    const j=await r.json();
    if(!j.ok)throw new Error(j.error||'Database error');
    localStorage.removeItem(OFFLINE_KEY);
    return true;
  }catch(e){console.error('[POS] queued sync failed:',e);return false}
}
async function importLocal(){
  if(!requireSuper())return;
  const old=localData();
  if(!old)return toast('No saved local data in this browser');
  if(!confirm('Overwrite the MySQL tables with the data saved in this browser?'))return;
  OFFLINE=false;
  DB=migrate(old);
  save(DB);
  clearTimeout(_syncTimer);
  await flushDB(true);
  go(current);
  toast('Imported into MySQL');
}
async function refreshDB(){
  if(!requireSuper())return;
  dbStatus('saving','Refreshing…');
  try{
    const r=await apiFetch('bootstrap');
    const j=await r.json();
    if(!j.ok)throw new Error(j.error||'Database error');
    OFFLINE=false;_dirty=false;clearTimeout(_syncTimer);
    if(await pushQueued())toast('Queued changes synced to MySQL');
    const fresh=await (await apiFetch('bootstrap')).json();
    DB=fresh.db;
    dbStatus('ok','MySQL connected');
    go(current);toast('Loaded latest data from MySQL');
  }catch(e){console.error(e);dbStatus('err','DB offline');toast('Cannot reach MySQL')}
}
function cashierName(t,db){const u=t.cashierId&&db.users.find(x=>x.id===t.cashierId);return u?u.name:(t.cashier||'')}
function migrate(db){
  let changed=false;
  ['itemCats','ingCats','items','ingredients','transactions','customers','users'].forEach(k=>{
    if(!Array.isArray(db[k])){db[k]=[];changed=true}
  });
  if(!db.meta||typeof db.meta!=='object'){db.meta={seq:0,seed:''};changed=true}
  if(typeof db.meta.seq!=='number'){db.meta.seq=0;changed=true}
  (db.transactions||[]).forEach(t=>{
    if(!t.cashierId&&t.cashier){
      const u=db.users.find(x=>x.name===t.cashier);
      if(u){t.cashierId=u.id;t.cashier=u.name;changed=true}
    }else if(t.cashierId){
      const u=db.users.find(x=>x.id===t.cashierId);
      if(u&&t.cashier!==u.name){t.cashier=u.name;changed=true}
    }
  });
  [...(db.items||[]),...(db.ingredients||[])].forEach(i=>{if(i.expiry===undefined){i.expiry='';changed=true}});
  if(changed)save(db);
  return db;
}

