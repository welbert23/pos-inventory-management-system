/* ============================================================
   MODULE: 85-logs.js
   activity log / audit viewer
   ============================================================ */
/* ============================================================
   ACTIVITY LOG (audit trail)
   ============================================================ */
const ACTIVITY_LOG_PAGE_SIZE=200;
let _logsCache=[],_logActions=[],_logsTotal=0,_logsPages=1,logQ='',logFilter='All',logPage=1,_logsRequest=0,_logSearchTimer=0;
const LOG_ACTION_FILTERS=['add','edit','delete','stock','sale','void','punch','category'];
const logActionKey=action=>String(action||'').trim().toLowerCase();
function fmtLogTs(s){
  if(!s)return '';
  const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if(!m)return s;
  const mos=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let h=+m[4];const ap=h>=12?'PM':'AM';h=h%12||12;
  return `${mos[+m[2]-1]} ${+m[3]}, ${m[1]} · ${h}:${m[5]} ${ap}`;
}
async function renderLogs(){
  const request=++_logsRequest;
  $('#content').innerHTML='<div class="card"><div class="card-empty">Loading activity log…</div></div>';
  try{
    const params=new URLSearchParams({limit:String(ACTIVITY_LOG_PAGE_SIZE),page:String(logPage),q:logQ.trim(),action_filter:logFilter});
    const j=await(await apiFetch('logs&'+params.toString())).json();
    if(request!==_logsRequest||current!=='logs')return;
    if(!j.ok)throw new Error(j.error||'Cannot load logs');
    _logsCache=Array.isArray(j.logs)?j.logs:[];
    _logActions=Array.isArray(j.actions)?j.actions.map(logActionKey).filter(Boolean):[];
    _logsTotal=Number(j.total)||0;
    _logsPages=Math.max(1,Number(j.pages)||1);
    drawLogs();
  }catch(e){if(request===_logsRequest&&current==='logs')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load activity log — ${esc(e.message)}</div></div>`}
}
function drawLogs(){
  const actionFilters=[...new Set([...LOG_ACTION_FILTERS,..._logActions])];
  const filters=[{value:'All',label:'All'},...actionFilters.map(action=>({value:action,label:action.replace(/_/g,' ').toUpperCase()}))];
  const visibleRows=_logsCache;
  const start=_logsTotal?(logPage-1)*ACTIVITY_LOG_PAGE_SIZE:0;
  const count=_logsTotal?`Showing ${start+1}–${start+visibleRows.length} of ${_logsTotal} matching entries`:'0 entries';
  const pc=a=>a==='delete'?'bad':a==='edit'?'info':a==='stock'?'ok':a==='void'?'warn':'mut';
  $('#content').innerHTML=`
    <div class="toolrow activity-log-tools">
      <div class="search-wrap" style="flex:0 1 150px;min-width:130px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input placeholder="Search logs..." value="${esc(logQ)}" oninput="logQ=this.value;logPage=1;clearTimeout(_logSearchTimer);_logSearchTimer=setTimeout(renderLogs,250)"></div>
      ${filters.map(filter=>`<button type="button" class="cat-pill ${logFilter===filter.value?'active':''}" aria-pressed="${logFilter===filter.value}" onclick="logFilter='${filter.value}';logPage=1;renderLogs()">${filter.label}</button>`).join('')}
      <div class="spacer"></div><button class="btn btn-ghost btn-sm activity-log-refresh" onclick="renderLogs()">↻ Refresh</button>
    </div>
    <div class="card"><h3>Activity Log <span class="grow"></span><small>${count}</small></h3>
      <div class="tbl-wrap tbl-compact"><table><tr><th>When</th><th>User</th><th>Role</th><th>Action</th><th>Module</th><th>Details</th><th></th></tr>
        ${visibleRows.length?visibleRows.map(l=>`<tr><td class="num" style="white-space:nowrap" title="${esc(l.ts)}">${esc(fmtLogTs(l.ts))}</td><td><b>${esc(l.actor_name||'Unknown')}</b><small style="display:block;color:var(--mut2);font-size:9.5px">@${esc(l.actor_username||'—')}</small></td><td>${esc(l.actor_role||'—')}</td><td><span class="pill ${pc(l.action)}">${esc(l.action.toUpperCase())}</span></td><td>${esc(l.entity)}</td><td style="max-width:340px">${esc(l.summary)}</td><td>${(l.before_json||l.after_json)?`<button class="icon-btn view" title="View changes" onclick="viewLog(${l.id})"><svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>`:''}</td></tr>`).join(''):`<tr><td colspan="7" class="card-empty">${_logsTotal?'No matching activity records':'No activity recorded yet'}</td></tr>`}
      </table></div>
      <div class="toolrow" style="justify-content:flex-end;margin:12px 0 0;display:${_logsPages>1?'flex':'none'}">
        <small>Page ${logPage} of ${_logsPages}</small>
        <button class="btn btn-ghost btn-sm" onclick="changeLogPage(-1)" ${logPage<=1?'disabled':''}>Previous</button>
        <button class="btn btn-ghost btn-sm" onclick="changeLogPage(1)" ${logPage>=_logsPages?'disabled':''}>Next</button>
      </div>
    </div>`;
}
function changeLogPage(delta){logPage=Math.max(1,Math.min(_logsPages,logPage+delta));renderLogs()}
function viewLog(id){
  const l=_logsCache.find(x=>x.id===id);if(!l)return;
  const pretty=s=>{try{return JSON.stringify(JSON.parse(s),null,2)}catch(e){return s||'—'}};
  openModal(`<h3>${esc(l.action.toUpperCase())} · ${esc(l.entity)}</h3><div class="msub">${esc(l.actor_name)} (${esc(l.actor_role)}) &middot; <span title="${esc(l.ts)}">${esc(fmtLogTs(l.ts))}</span><br>${esc(l.summary)}</div>
    <div style="font-size:10px;font-weight:800;letter-spacing:.06em;color:var(--mut2);margin:10px 0 4px">BEFORE</div><pre style="max-height:24vh;overflow:auto;background:var(--bg);border:2px solid var(--border);border-radius:10px;padding:10px;font-size:10px">${esc(pretty(l.before_json))}</pre>
    <div style="font-size:10px;font-weight:800;letter-spacing:.06em;color:var(--mut2);margin:10px 0 4px">AFTER</div><pre style="max-height:24vh;overflow:auto;background:var(--bg);border:2px solid var(--border);border-radius:10px;padding:10px;font-size:10px">${esc(pretty(l.after_json))}</pre>
    <div class="mfoot"><button class="btn" onclick="closeModal()">Close</button></div>`,true);
}

