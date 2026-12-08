/* ============================================================
   MODULE: 86-security.js
   superadmin failed-login monitor and IP blocking
   ============================================================ */
const SECURITY_ATTEMPT_PAGE_SIZE=200;
let securityAttempts=[],securityBlocks=[],securityQuery='',securityServerNow=0,securityCurrentIp='',securityPage=1,securityPages=1,securityTotal=0,securityLockedCount=0,_securityRequest=0,_securitySearchTimer=0;

function fmtSecurityTs(value){
  const seconds=Number(value);
  if(!Number.isFinite(seconds)||seconds<=0)return '—';
  return new Date(seconds*1000).toLocaleString('en-PH',{
    year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'
  });
}

async function renderSecurity(){
  if(!requireAccess('security.view'))return;
  const request=++_securityRequest;
  if(!$('#securitySearch'))$('#content').innerHTML='<div class="card"><div class="card-empty">Loading security events…</div></div>';
  try{
    const params=new URLSearchParams({page:String(securityPage),limit:String(SECURITY_ATTEMPT_PAGE_SIZE),q:securityQuery.trim()});
    const j=await(await apiFetch('security-login-attempts&'+params.toString())).json();
    if(request!==_securityRequest||current!=='security')return;
    if(!j.ok)throw new Error(j.error||'Cannot load security events');
    securityAttempts=Array.isArray(j.attempts)?j.attempts:[];
    securityBlocks=Array.isArray(j.blocks)?j.blocks:[];
    securityTotal=Number(j.total)||0;
    securityPages=Math.max(1,Number(j.pages)||1);
    securityLockedCount=Number(j.locked_count)||0;
    securityServerNow=Number(j.server_now)||Math.floor(Date.now()/1000);
    securityCurrentIp=String(j.client_ip||'');
    drawSecurity();
  }catch(e){
    if(request===_securityRequest&&current==='security')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load security events — ${esc(e.message)}</div></div>`;
  }
}

function drawSecurity(){
  const canManage=hasPermission('security.manage');
  $('#content').innerHTML=`
    <div class="toolrow">
      <div class="search-wrap" style="flex:0 1 320px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="securitySearch" placeholder="Search username or IP..." value="${esc(securityQuery)}"></div>
      <div id="securityLockouts" class="pill ok">0 active lockouts</div>
      <div class="spacer"></div><button class="btn btn-ghost btn-sm" onclick="renderSecurity()">↻ Refresh</button>
    </div>
    ${canManage?`<div class="card"><h3>Permanent IP Block <span class="pill bad">Until unblocked</span></h3>
      <div class="msub">Blocks all POS API requests from this IP until a Superadmin unblocks it. Shared network IPs affect every user behind that address. Your current IP cannot be blocked; this does not stop traffic from reaching Cloudflare.</div>
      <div class="toolrow">
        <div class="field" style="flex:0 1 260px;margin:0"><label>IPv4 or IPv6 address</label><input id="securityBlockIp" maxlength="45" placeholder="e.g. 203.0.113.10"></div>
        <div class="field" style="flex:1 1 300px;margin:0"><label>Reason (optional)</label><input id="securityBlockReason" maxlength="200" placeholder="Repeated failed login attempts"></div>
        <button class="btn btn-danger btn-sm" onclick="blockSecurityIp()">Block IP</button>
      </div>
    </div>`:''}
    <div class="card"><h3>Currently Blocked IPs <span class="grow"></span><small>${securityBlocks.length} active</small></h3>
      <div class="tbl-wrap tbl-compact"><table><thead><tr><th>IP address</th><th>Reason</th><th>Blocked by</th><th>Block duration</th><th></th></tr></thead>
        <tbody>${securityBlocks.length?securityBlocks.map(block=>`<tr><td class="num">${esc(block.ip)}</td><td>${esc(block.reason||'—')}</td><td>${esc(block.created_by_username||block.created_by||'—')}</td><td><span class="pill bad">${block.blocked_until===null?'Permanent':esc(fmtSecurityTs(block.blocked_until))}</span></td><td>${canManage?`<button class="btn btn-ghost btn-sm" onclick="unblockSecurityIp(${jsq(block.ip)})">Unblock</button>`:''}</td></tr>`).join(''):'<tr><td colspan="5" class="card-empty">No active IP blocks</td></tr>'}</tbody>
      </table></div>
    </div>
    <div class="card"><h3>Failed Login Attempts <span class="grow"></span><small id="securityCount"></small></h3>
      <div class="msub">Failed-login counters from the last 24 hours are loaded 200 per page. A matching successful login clears its counter. Passwords are never shown or stored here.</div>
      <div class="tbl-wrap tbl-compact"><table><thead><tr><th>Username</th><th>Source IP</th><th>Failures</th><th>First failure</th><th>Last failure</th><th>Status</th><th></th></tr></thead>
        <tbody id="securityRows"></tbody>
      </table></div>
      <div class="toolrow" id="securityPager" style="justify-content:flex-end">
        <small id="securityPageStatus"></small>
        <button class="btn btn-ghost btn-sm" id="securityPrev">Previous</button>
        <button class="btn btn-ghost btn-sm" id="securityNext">Next</button>
      </div>
    </div>`;
  $('#securitySearch').addEventListener('input',event=>{
    securityQuery=event.target.value;
    securityPage=1;
    clearTimeout(_securitySearchTimer);
    _securitySearchTimer=setTimeout(renderSecurity,250);
  });
  $('#securityPrev').addEventListener('click',()=>changeSecurityPage(-1));
  $('#securityNext').addEventListener('click',()=>changeSecurityPage(1));
  renderSecurityRows();
}

function renderSecurityRows(){
  const lockouts=$('#securityLockouts');
  lockouts.className=`pill ${securityLockedCount?'bad':'ok'}`;
  lockouts.textContent=`${securityLockedCount} active lockouts`;
  const start=securityTotal?(securityPage-1)*SECURITY_ATTEMPT_PAGE_SIZE:0;
  $('#securityCount').textContent=securityTotal?`Showing ${start+1}–${start+securityAttempts.length} of ${securityTotal} matching records`:'0 matching records';
  $('#securityPageStatus').textContent=`Page ${securityPage} of ${securityPages}`;
  $('#securityPager').style.display=securityPages>1?'flex':'none';
  $('#securityPrev').disabled=securityPage<=1;
  $('#securityNext').disabled=securityPage>=securityPages;
  $('#securityRows').innerHTML=securityAttempts.length?securityAttempts.map(row=>{
    const lockedUntil=Number(row.locked_until)||0;
    const active=lockedUntil>securityServerNow;
    const minutes=active?Math.ceil((lockedUntil-securityServerNow)/60):0;
    const isBlocked=securityBlocks.some(block=>block.ip===row.ip);
    const action=row.ip===securityCurrentIp?'<span class="pill info">Current IP</span>':isBlocked?'<span class="pill bad">Blocked</span>':`<button class="btn btn-ghost btn-sm" onclick="selectSecurityIp(${jsq(row.ip)})">Block</button>`;
    return`<tr><td><b>${esc(row.username||'—')}</b></td><td class="num">${esc(row.ip||'—')}</td><td>${Number(row.fails)||0}</td><td style="white-space:nowrap">${esc(fmtSecurityTs(row.first_fail))}</td><td style="white-space:nowrap">${esc(fmtSecurityTs(row.last_fail))}</td><td><span class="pill ${active?'bad':'warn'}">${active?`LOCKED · ${minutes} min`:'Recent failures'}</span></td><td>${action}</td></tr>`;
  }).join(''):'<tr><td colspan="7" class="card-empty">No recent failed login attempts</td></tr>';
}

function changeSecurityPage(delta){
  securityPage=Math.max(1,Math.min(securityPages,securityPage+delta));
  renderSecurity();
}

function selectSecurityIp(ip){
  const field=$('#securityBlockIp');
  field.value=ip;
  if(!$('#securityBlockReason').value)$('#securityBlockReason').value='Repeated failed login attempts';
  field.focus();
}

function blockSecurityIp(){
  if(!requireAccess('security.manage'))return;
  if(!securityCurrentIp)return toast('Cannot verify your current IP; blocking is disabled for safety');
  const ip=String($('#securityBlockIp').value||'').trim();
  const reason=String($('#securityBlockReason').value||'').trim();
  if(!ip)return toast('Enter an IP address to block');
  if(ip===securityCurrentIp)return toast('You cannot block your current IP');
  openModal(`<h3>Permanently block this IP?</h3><div class="msub"><b>${esc(ip)}</b><br>${esc(reason||'Blocked by Superadmin')}<br>This blocks all POS API requests from this address until a Superadmin manually unblocks it. Other users sharing the same public IP will also be blocked.</div>
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-danger" onclick="confirmSecurityBlock(${jsq(ip)},${jsq(reason)})">Block permanently</button></div>`);
}

async function confirmSecurityBlock(ip,reason){
  if(!requireAccess('security.manage'))return;
  try{
    const j=await(await apiFetch('security-block-ip',{method:'POST',body:JSON.stringify({ip,reason})})).json();
    if(!j.ok)throw new Error(j.error||'Could not block IP');
    closeModal();
    $('#securityBlockIp').value='';
    $('#securityBlockReason').value='';
    await renderSecurity();
    toast('IP blocked until a Superadmin unblocks it');
  }catch(e){
    closeModal();
    toast(e.message||'Could not block IP');
  }
}

function unblockSecurityIp(ip){
  if(!requireAccess('security.manage'))return;
  openModal(`<h3>Unblock this IP?</h3><div class="msub"><b>${esc(ip)}</b><br>Requests from this address will be allowed again.</div>
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn" onclick="confirmSecurityUnblock(${jsq(ip)})">Unblock</button></div>`);
}

async function confirmSecurityUnblock(ip){
  if(!requireAccess('security.manage'))return;
  try{
    const j=await(await apiFetch('security-unblock-ip',{method:'POST',body:JSON.stringify({ip})})).json();
    if(!j.ok)throw new Error(j.error||'Could not unblock IP');
    closeModal();
    await renderSecurity();
    toast('IP unblocked');
  }catch(e){
    closeModal();
    toast(e.message||'Could not unblock IP');
  }
}
