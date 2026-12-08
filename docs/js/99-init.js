/* ============================================================
   MODULE: 99-init.js
   bootstrap / init
   ============================================================ */
/* ============================================================
   INIT
   ============================================================ */
function localData(){try{const r=JSON.parse(localStorage.getItem(DB_KEY));return r&&r.items?r:null}catch(e){return null}}
async function boot(){
  applySidebar();
  if(!authToken()){
    localStorage.removeItem(SESSION_KEY);DB=null;
    syncDbTools();$('#login').style.display='flex';$('#logUser').focus();
    return;
  }
  loadQueuedWrites();
  dbStatus('saving','Connecting.');  try{
    const r=await apiFetch('bootstrap');
    const j=await r.json();
    if(!j.ok)throw new Error(j.error||'Database error');
    if(await pushQueued()){
      const fresh=await (await apiFetch('bootstrap')).json();
      DB=fresh.db;resetSyncBase(DB);dbStatus('ok','MySQL connected');
      toast('Queued changes synced to MySQL');
    }else if(j.empty){
      DB=j.db;resetSyncBase(DB);
      dbStatus('err','Database empty');
      const err=$('#loginErr');if(err){err.style.display='block';err.textContent='Database has no users — import POS-Server\\database.sql in phpMyAdmin.'}
      toast('Database empty — import POS-Server\\database.sql');
    }else{DB=j.db;resetSyncBase(DB);dbStatus(_writeQueue.length?'pending':'ok',_writeQueue.length?'Pending changes':'MySQL connected')}
  }catch(e){
    if(e.name==='SessionExpired'){
      console.warn('[POS] session expired');
      localStorage.removeItem(SESSION_KEY);DB=null;OFFLINE=false;
      dbStatus('err','Please sign in again');
      syncDbTools();$('#login').style.display='flex';$('#app').style.display='none';$('#logUser').focus();
      const err=$('#loginErr');if(err){err.style.display='block';err.textContent='Session expired - please sign in again.'}
      return;
    }
    console.error('[POS] MySQL bootstrap failed:',e);
    OFFLINE=true;
    let old=null;try{const q=localStorage.getItem(OFFLINE_KEY);if(q)old=JSON.parse(q)}catch(e){}
    if(!old)old=localData();
    const initial=old?cloneDB(old):emptyDB();resetSyncBase(initial);
    DB=old?migrate(initial):initial;
    dbStatus('err','DB offline - queued');
    if(!old){const err=$('#loginErr');if(err){err.style.display='block';err.textContent='Database offline with no local data - import POS-Server\\database.sql, or open this page with a ?api=<tunnel URL> parameter.'}}
  }
  applyRoleLabels(DB?.roles);
  syncSessionPermissions();
  const s=session();
  if(s){const db=load();if(db.users.find(u=>u.id===s.id)){syncDbTools();$('#login').style.display='none';$('#app').style.display='block';$('#userName').textContent=s.name;$('#userRole').textContent=ROLE_LABEL[s.role]||s.role_name||s.role;go('dashboard');return}localStorage.removeItem(SESSION_KEY)}
  syncDbTools();$('#login').style.display='flex';$('#logUser').focus();
  if(_writeQueue.length&&!OFFLINE){clearTimeout(_syncTimer);_syncTimer=setTimeout(()=>flushDB(),1000)}
}
setInterval(()=>{const el=$('#clock');if(el){const d=new Date();el.innerHTML=d.toLocaleTimeString('en-PH',{hour:'2-digit',minute:'2-digit'})+'<em>'+d.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})+'</em>'}},1000);
boot();
// The phpMyAdmin shortcut only makes sense when running on this machine.
if(!IS_LOCAL){const pma=$('#pmaLink');if(pma)pma.style.display='none';}
