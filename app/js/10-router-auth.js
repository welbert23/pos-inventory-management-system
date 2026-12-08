/* ============================================================
   MODULE: 10-router-auth.js
   routing + login / logout
   ============================================================ */
/* ============================================================
   ROUTING
   ============================================================ */
const NAV=[
  {key:'dashboard',label:'Dashboard',icon:'M3 3h18v18H3z M3 9h18 M9 21V9',show:()=>hasPermission('dashboard.view')},
  {key:'pos',label:'Point of Sale',icon:'M4 3h13v18H4z M17 8h3v8h-3 M8 21h5',show:()=>CAN.usePOS(me().role)},
  {key:'inventory',label:'Inventory',icon:'M4 6h16v14H4z M4 6l2-3h12l2 3 M9 13h6',show:()=>hasPermission('inventory.view')},
  {key:'ingredients',label:'Ingredients',icon:'M12 3c2 4 5 5 5 9a5 5 0 0 1-10 0c0-4 3-5 5-9z M12 12a3 3 0 0 1 3 3 M12 21v-3',show:()=>hasPermission('ingredients.view')},
  {key:'sales',label:'Sales History',icon:'M4 4h16v16H4z M4 9h16 M9 4v5 M15 4v5',show:()=>hasPermission('sales.view')},
  {key:'customers',label:'Customers',icon:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 4-6 8-6s8 2 8 6',show:()=>hasPermission('customers.view')},
  {key:'attendance',label:'Time In/Out',icon:'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',show:()=>hasPermission('attendance.view')},
  {key:'reports',label:'Reports',icon:'M4 20V10 M10 20V4 M16 20v-8 M22 20H2',show:()=>CAN.viewReports(me().role)},
  {key:'users',label:'Users',icon:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 8v6 M22 11h-6',show:()=>CAN.manageUsers(me().role)},
  {key:'logs',label:'Activity Log',icon:'M12 8v4l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',show:()=>hasPermission('activity.view')},
  {key:'security',label:'Security',icon:'M12 3l8 3v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3z M9 12l2 2 4-4',show:()=>hasPermission('security.view')},
  {key:'archive',label:'Archive',icon:'M3 4h18v4H3z M5 8v12h14V8 M10 12h4',show:()=>hasPermission('archive.export')},
];
const TITLES={dashboard:'Dashboard',pos:'Point of Sale',inventory:'Inventory',ingredients:'Ingredients',sales:'Sales History',customers:'Customers',attendance:'Time In/Out',reports:'Reports',users:'User Management',logs:'Activity Log',security:'Security',archive:'Data Archive'};
let current='dashboard';
const _pageViewCache=Object.create(null),_pageViewReady=new Set();
function clearPageViewCache(){for(const key of Object.keys(_pageViewCache))delete _pageViewCache[key];_pageViewReady.clear()}
function me(){return session()||{role:'cashier'}}
function requireEdit(){if(!CAN.editStock(me().role)){toast('Read-only — no add/edit access');return false}return true}
function requireDelete(){if(!CAN.deleteStock(me().role)){toast('Delete not allowed for your role');return false}return true}
function renderNav(){
  const nav=$('#nav');
  nav.innerHTML=NAV.filter(n=>n.show()).map(n=>
    `<div class="ni ${n.key===current?'active':''}" onclick="go('${n.key}')"><svg viewBox="0 0 24 24"><path d="${n.icon}"/></svg>${n.label}</div>`
  ).join('');
}
function go(k){
  hideToast();
  const target=NAV.find(item=>item.key===k);
  if(target&&!target.show())k=NAV.find(item=>item.show())?.key||'';
  if(!k){current='';renderNav();$('#pageTitle').textContent='No access';$('#content').innerHTML='<div class="card"><div class="card-empty">Your role has no page access. Ask a Superadmin to update it.</div></div>';return}
  const content=$('#content');
  if(current&&current!==k&&_pageViewReady.has(current)&&content)_pageViewCache[current]=content.innerHTML;
  current=k;renderNav();$('#pageTitle').textContent=TITLES[k];
  const fns={dashboard:renderDashboard,pos:renderPOS,inventory:renderInventory,ingredients:renderIngredients,sales:renderSales,customers:renderCustomers,attendance:renderAttendance,reports:renderReports,users:renderUsers,logs:renderLogs,security:renderSecurity,archive:renderArchive};
  const cachedView=_pageViewCache[k];
  if(cachedView!==undefined)content.innerHTML=cachedView;
  const pending=fns[k]();
  if(cachedView!==undefined)content.innerHTML=cachedView;
  Promise.resolve(pending).then(()=>{
    if(current!==k)return;
    _pageViewCache[k]=$('#content').innerHTML;
    _pageViewReady.add(k);
  }).catch(error=>console.error('[POS] menu render failed:',error));
  if(k==='pos')setTimeout(()=>$('#posSearch')?.focus(),60);
}

/* --- auth --- */
async function doLogin(){
  const u=$('#logUser').value.trim(),p=$('#logPass').value.trim(),err=$('#loginErr');
  if(err){err.style.display='none'}
  if(!u||!p){if(err){err.style.display='block';err.textContent='Username and password are required.'}return}
  try{
    const r=await apiFetch('login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});
    const j=await r.json();
    if(!j.ok)throw new Error(j.error||'Invalid username or password');
    localStorage.setItem(TOKEN_KEY,j.token);
    localStorage.setItem(SESSION_KEY,JSON.stringify(j.user));
    const b=await apiFetch('bootstrap');
    const bj=await b.json();
    if(!bj.ok)throw new Error(bj.error||'Database error');
    DB=bj.db;applyRoleLabels(DB.roles);syncSessionPermissions();OFFLINE=false;dbStatus('ok','MySQL connected');syncDbTools();
    $('#login').style.display='none';$('#app').style.display='block';
    applySidebar();
    const user=j.user;
    $('#userName').textContent=user.name;    $('#userRole').textContent=ROLE_LABEL[user.role]||user.role_name||user.role;
    go('dashboard');toast('Welcome back, '+user.name.split(' ')[0]+'!')
  }catch(e){
    localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(SESSION_KEY);
    if(err){err.style.display='block';err.textContent=e.name==='SessionExpired'?'Session expired - try again.':(e.message||'Login failed.')}
  }
}
async function doLogout(){try{await apiFetch('logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})}catch(e){}clearPageViewCache();localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(SESSION_KEY);syncDbTools();$('#app').style.display='none';$('#login').style.display='flex';$('#logUser').value='';$('#logPass').value='';$('#loginErr').style.display='none';current='dashboard'}document.addEventListener('keydown',e=>{if(e.key==='Enter'&&getComputedStyle($('#login')).display!=='none'&&document.activeElement.id?.startsWith('log'))doLogin()});

