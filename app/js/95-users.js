/* ============================================================
   MODULE: 95-users.js
   user management
   ============================================================ */
/* ============================================================
   USERS
   ============================================================ */
const USERS_PAGE_SIZE=200;
let usersQ='',usersPage=1,usersPages=1,usersTotal=0,usersRows=[],_usersRequest=0,_usersSearchTimer=0;
let _userRoleDraft=null;
async function renderUsers(){
  const request=++_usersRequest,input=$('#usersSearch'),restoreFocus=input&&document.activeElement===input,cursor=restoreFocus?input.selectionStart:null;
  if(!$('#usersSearch'))$('#content').innerHTML='<div class="card"><div class="card-empty">Loading users…</div></div>';
  try{
    const params=new URLSearchParams({type:'users',page:String(usersPage),limit:String(USERS_PAGE_SIZE),q:usersQ.trim()});
    const response=await apiFetch('records&'+params.toString()),data=await response.json();
    if(request!==_usersRequest||current!=='users')return;
    if(!data.ok)throw new Error(data.error||'Cannot load users');
    usersRows=Array.isArray(data.rows)?data.rows:[];usersTotal=Number(data.total)||0;usersPages=Math.max(1,Number(data.pages)||1);
    if(usersPage>usersPages){usersPage=usersPages;return renderUsers()}
    drawUsers(restoreFocus,cursor);
  }catch(e){if(request===_usersRequest&&current==='users')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load users — ${esc(e.message)}</div></div>`}
}
function drawUsers(restoreFocus,cursor){
  const meU=session();
  const canManage=hasPermission('users.manage'),canRoles=hasPermission('roles.manage');
  const roles=Array.isArray(DB.roles)?DB.roles:[];
  const roleAccess=u=>{
    const role=roles.find(item=>item.role_key===u.role);
    if(u.role==='superadmin')return 'Full access';
    const permissions=role?.permissions||[];
    const categories=[...new Set(permissions.map(permission=>permission.split('.')[0]))];
    const labels={dashboard:'Dashboard',pos:'Point of Sale',inventory:'Inventory',ingredients:'Ingredients',recipes:'Recipes',customers:'Customers',sales:'Sales',reports:'Reports',attendance:'Attendance',activity:'Activity',security:'Security',users:'Users',archive:'Archive'};
    return categories.length?categories.map(category=>labels[category]||category).join(', '):'No access granted';
  };
  $('#content').innerHTML=`
    <div class="toolrow">${canManage?'':'<span class="pill info">User directory</span>'}<div class="search-wrap" style="flex:0 1 260px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="usersSearch" placeholder="Search users..." value="${esc(usersQ)}" oninput="usersQ=this.value;usersPage=1;clearTimeout(_usersSearchTimer);_usersSearchTimer=setTimeout(renderUsers,250)"></div><div class="spacer"></div>${canRoles?'<button class="btn btn-ghost btn-sm" onclick="showRoles()">Manage Roles</button>':''}${canManage?'<button class="btn btn-sm" onclick="userForm()">+ Add User</button>':''}</div>
    <div class="tbl-wrap tbl-compact"><table><tr><th>User</th><th>Username</th><th>Role</th><th>Access</th>${canManage?'<th style="text-align:right">Actions</th>':''}</tr>
      ${usersRows.map(u=>{const role=roles.find(item=>item.role_key===u.role);
        return`<tr><td><b>${esc(u.name)}</b> ${u.id===meU?.id?'<span class="pill info">YOU</span>':''}</td><td class="num">${esc(u.username)}</td><td><span class="pill ${u.role==='superadmin'?'mut':u.role==='client'?'info':'warn'}">${esc(role?.name||ROLE_LABEL[u.role]||u.role)}</span></td><td style="color:var(--mut)">${esc(roleAccess(u))}</td>${canManage?`<td><div class="act"><button class="icon-btn edit" onclick="userForm('${u.id}')"><svg viewBox="0 0 24 24"><path d="M11 4H4v16h16v-7 M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 4 1-4z"/></svg></button>${u.id!==meU?.id?`<button class="icon-btn del" onclick="delUser('${u.id}')"><svg viewBox="0 0 24 24"><path d="M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14"/></svg></button>`:''}</div></td>`:''}</tr>`}).join('')}
    </table></div>`;
  const list=$('#content .tbl-wrap');
  if(list)list.insertAdjacentHTML('afterend',`<div class="toolrow" style="justify-content:flex-end;margin-top:12px;display:${usersPages>1?'flex':'none'}"><small>Showing ${(usersPage-1)*USERS_PAGE_SIZE+1}–${(usersPage-1)*USERS_PAGE_SIZE+usersRows.length} of ${usersTotal} users</small><button class="btn btn-ghost btn-sm" onclick="changeUsersPage(-1)" ${usersPage<=1?'disabled':''}>Previous</button><small>Page ${usersPage} of ${usersPages}</small><button class="btn btn-ghost btn-sm" onclick="changeUsersPage(1)" ${usersPage>=usersPages?'disabled':''}>Next</button></div>`);
  if(restoreFocus){const next=$('#usersSearch');next?.focus();if(next&&cursor!==null)next.setSelectionRange(cursor,cursor)}
}
function changeUsersPage(delta){usersPage=Math.max(1,Math.min(usersPages,usersPage+delta));renderUsers()}
function userForm(id,draft){
  if(!requireAccess('users.manage'))return;
  if(!draft)_userRoleDraft=null;
  const db=load(),u=id?db.users.find(x=>x.id===id):null;
  const roles=Array.isArray(db.roles)?db.roles:[];
  if(u&&!roles.some(role=>role.role_key===u.role))return toast('User role is not available');
  const selectedRole=draft?.role||u?.role||roles[0]?.role_key||'';
  let addRoleValue='__add_role__';
  while(roles.some(role=>role.role_key===addRoleValue))addRoleValue+='_';
  const canAddRole=hasPermission('roles.manage');
  openModal(`<h3>${u?'Edit':'Add'} User</h3><div class="msub">${u?'Update account':'Create user account'}</div>
    <div class="field"><label>Name *</label><input id="u_name" value="${esc(draft?.name||u?.name||'')}"></div>
    <div class="row2"><div class="field"><label>Username *</label><input id="u_user" value="${esc(draft?.username||u?.username||'')}"></div><div class="field"><label class="${u?'password-hint':''}">Password ${u?'(blank to keep)':'*'}</label><input id="u_pass" type="text" value="${esc(draft?.password||'')}"></div></div>
    <div class="field"><label>Role</label><select id="u_role" data-previous-role="${esc(selectedRole)}" onchange="handleUserRoleChange(this,${jsq(u?.id||'')},${jsq(addRoleValue)})" style="width:100%;padding:11px;border:1.5px solid var(--border);border-radius:11px;background:var(--surface);font-weight:700">${roles.map(role=>`<option value="${esc(role.role_key)}" ${selectedRole===role.role_key?'selected':''}>${esc(role.name)}</option>`).join('')}${canAddRole?`<option value="${esc(addRoleValue)}">+ Add Role</option>`:''}</select></div>
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn" onclick="saveUser('${u?u.id:''}')">${u?'Save':'Add'}</button></div>`);
}
function handleUserRoleChange(select,id,addRoleValue){
  if(select.value===addRoleValue){beginUserRoleCreation(id,select.dataset.previousRole||'');return}
  select.dataset.previousRole=select.value;
}
function beginUserRoleCreation(id,selectedRole){
  if(!requireAccess('roles.manage'))return;
  _userRoleDraft={
    id:id||'',
    name:$('#u_name')?.value||'',
    username:$('#u_user')?.value||'',
    password:$('#u_pass')?.value||'',
    role:selectedRole||$('#u_role')?.value||'',
  };
  roleForm('',true);
}
function returnFromRoleEditor(){
  const draft=_userRoleDraft;
  _userRoleDraft=null;
  if(draft){userForm(draft.id,draft);return}
  showRoles();
}
function saveUser(id){if(!requireAccess('users.manage'))return;const name=$('#u_name').value.trim(),usr=$('#u_user').value.trim(),pass=$('#u_pass').value,role=$('#u_role').value;if(!name||!usr)return toast('Name and username required');const db=load(),before=id?JSON.parse(JSON.stringify(db.users.find(x=>x.id===id)||{})):null;const clean=u=>u?Object.assign({},u,{password:'***'}):u;let uid2;
  if(id){const u=db.users.find(x=>x.id===id);if(db.users.some(x=>x.username.toLowerCase()===usr.toLowerCase()&&x.id!==id))return toast('Username taken');const roleChanged=u.role!==role;u.name=name;u.username=usr;u.role=role;if(roleChanged)clearPageViewCache();if(pass)u.password=pass;uid2=u.id;
    if(u.id===session()?.id){const s=session();s.role=role;s.name=name;localStorage.setItem(SESSION_KEY,JSON.stringify(s))}toast('User updated')}
  else{if(!pass)return toast('Password required');if(db.users.some(x=>x.username.toLowerCase()===usr.toLowerCase()))return toast('Username taken');const u={id:uid(),username:usr,password:pass,name,role};db.users.push(u);uid2=u.id;toast('User added')}
  save(db);logAction(id?'edit':'add','user',uid2,usr+' · '+ROLE_LABEL[role],clean(before),clean(db.users.find(u=>u.id===uid2)));closeModal();renderUsers()}
function delUser(id){if(!requireAccess('users.manage'))return;const db=load(),u=db.users.find(x=>x.id===id);if(!u)return toast('User not found');if(u.role==='superadmin'&&db.users.filter(x=>x.role==='superadmin').length<=1)return toast("Can't delete only superadmin");
  openModal(`<h3>Delete User?</h3><div class="msub">"${esc(u.name)}" will lose access.</div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-danger" onclick="confirmDelUser('${id}')">Delete</button></div>`)}
function confirmDelUser(id){if(!requireAccess('users.manage'))return;const db=load(),u=db.users.find(x=>x.id===id);if(!u)return toast('User not found');const before=Object.assign({},u,{password:'***'});db.users=db.users.filter(x=>x.id!==id);save(db);logAction('delete','user',id,u.username||id,before);closeModal();renderUsers();toast('User deleted')}

async function loadRoles(){
  const response=await apiFetch('roles'),data=await response.json();
  if(!data.ok)throw new Error(data.error||'Cannot load roles');
  return data;
}
async function showRoles(){
  if(!requireAccess('roles.manage'))return;
  try{
    const data=await loadRoles();
    DB.roles=data.roles||[];applyRoleLabels(DB.roles);
    const roleRows=DB.roles.map(role=>`<tr><td><b>${esc(role.name)}</b><small style="display:block;color:var(--mut2)">${esc(role.role_key)}${role.is_system?' · built-in':''}</small></td><td class="num">${role.permissions.includes('*')?'All':role.permissions.length}</td><td><div class="act">${role.role_key==='superadmin'?'Protected':`<button class="icon-btn edit" title="Edit permissions" onclick="roleForm('${esc(role.role_key)}')"><svg viewBox="0 0 24 24"><path d="M11 4H4v16h16v-7 M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 4 1-4z"/></svg></button>`}${role.is_system||role.role_key==='superadmin'?'':`<button class="icon-btn del" title="Delete role" onclick="deleteRole('${esc(role.role_key)}')"><svg viewBox="0 0 24 24"><path d="M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14"/></svg></button>`}</div></td></tr>`).join('');
    openModal(`<h3>Roles & Permissions</h3><div class="msub">Select the exact actions allowed for each role. Superadmin access is protected.</div><div class="tbl-wrap tbl-compact"><table><tr><th>Role</th><th>Permissions</th><th></th></tr>${roleRows}</table></div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Close</button><button class="btn" onclick="roleForm('')">+ Add Role</button></div>`);
    window._roleCatalog=data.catalog||{};
  }catch(error){toast(error.message||'Cannot load roles')}
}
async function roleForm(key,returnToUser=false){
  if(!requireAccess('roles.manage'))return;
  if(!returnToUser)_userRoleDraft=null;
  try{
    const data=await loadRoles(),role=(data.roles||[]).find(item=>item.role_key===key)||null;
    if(key&&!role)return toast('Role not found');
    const locked=['users.manage','roles.manage'];
    const groups=Object.entries(data.catalog||{}).map(([,group])=>`<section style="margin:12px 0"><b>${esc(group.label)}</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-top:7px">${group.permissions.map(permission=>{
      const isLocked=locked.includes(permission.key);
      const checked=role?.permissions?.includes('*')||role?.permissions?.includes(permission.key);
      return`<label style="display:flex;align-items:flex-start;gap:7px;font-size:12px;${isLocked?'opacity:.55':''}"><input type="checkbox" class="role-permission" value="${esc(permission.key)}" ${checked?'checked':''} ${isLocked?'disabled':''}><span>${esc(permission.label)}${isLocked?' (Superadmin only)':''}</span></label>`;
    }).join('')}</div></section>`).join('');
    openModal(`<h3>${role?'Edit Role':'Create Role'}</h3><div class="msub">New custom roles start with no permissions.</div><div class="field"><label>Role name *</label><input id="r_name" maxlength="60" value="${esc(role?.name||'')}"></div><div style="max-height:52vh;overflow:auto">${groups}</div><div class="mfoot"><button class="btn btn-ghost" onclick="${returnToUser?'returnFromRoleEditor()':'showRoles()'}">Back</button><button class="btn" onclick="saveRole('${esc(key)}')">Save Role</button></div>`,true);
  }catch(error){toast(error.message||'Cannot load role editor')}
}
async function saveRole(key){
  if(!requireAccess('roles.manage'))return;
  const name=$('#r_name')?.value.trim();
  if(!name)return toast('Role name is required');
  const permissions=[...document.querySelectorAll('.role-permission:checked')].map(input=>input.value);
  try{
    const response=await apiFetch('roles',{method:'POST',body:JSON.stringify({operation:'save',role_key:key,name,permissions})});
    const data=await response.json();if(!data.ok)throw new Error(data.error||'Cannot save role');
    closeModal();await refreshRoleData();toast('Role saved');
    const draft=_userRoleDraft;
    if(draft){
      _userRoleDraft=null;
      userForm(draft.id,Object.assign({},draft,{role:data.role?.role_key||draft.role}));
    }else renderUsers();
  }catch(error){toast(error.message||'Cannot save role')}
}
function deleteRole(key){
  if(!requireAccess('roles.manage'))return;
  const role=(DB.roles||[]).find(item=>item.role_key===key);
  if(!role||role.is_system)return toast('Built-in roles cannot be deleted');
  openModal(`<h3>Delete Role?</h3><div class="msub">Delete "${esc(role.name)}"? Reassign any users with this role first.</div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-danger" onclick="confirmDeleteRole('${esc(key)}')">Delete</button></div>`);
}
async function confirmDeleteRole(key){
  if(!requireAccess('roles.manage'))return;
  try{
    const response=await apiFetch('roles',{method:'POST',body:JSON.stringify({operation:'delete',role_key:key})});
    const data=await response.json();if(!data.ok)throw new Error(data.error||'Cannot delete role');
    closeModal();await refreshRoleData();toast('Role deleted');renderUsers();
  }catch(error){toast(error.message||'Cannot delete role')}
}
async function refreshRoleData(){
  const data=await loadRoles();DB.roles=data.roles||[];applyRoleLabels(DB.roles);syncSessionPermissions();clearPageViewCache();
}

