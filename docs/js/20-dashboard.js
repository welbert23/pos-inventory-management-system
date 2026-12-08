/* ============================================================
   MODULE: 20-dashboard.js
   dashboard
   ============================================================ */
let dashboardData=null,dashboardAlertPage=1,_dashboardRequest=0;

async function renderDashboard(){
  const request=++_dashboardRequest;
  $('#content').innerHTML='<div class="card"><div class="card-empty">Loading dashboard…</div></div>';
  try{
    const params=new URLSearchParams({date:todayStr()});
    const data=await(await apiFetch('dashboard&'+params.toString())).json();
    if(request!==_dashboardRequest||current!=='dashboard')return;
    if(!data.ok)throw new Error(data.error||'Cannot load dashboard');
    dashboardData=data;dashboardAlertPage=1;drawDashboard();
  }catch(e){if(request===_dashboardRequest&&current==='dashboard')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load dashboard — ${esc(e.message)}</div></div>`}
}

function drawDashboard(){
  if(!dashboardData)return;
  const meU=me(),summary=dashboardData.summary||{},allAlerts=Array.isArray(dashboardData.alerts)?dashboardData.alerts:[];
  const alertPageSize=5,pageCount=Math.max(1,Math.ceil(allAlerts.length/alertPageSize));
  dashboardAlertPage=Math.max(1,Math.min(pageCount,dashboardAlertPage));
  const alerts=allAlerts.slice((dashboardAlertPage-1)*alertPageSize,dashboardAlertPage*alertPageSize).map(row=>{
    const exp=expStatus(row.expiry);
    if(exp)return{t:row.name,sub:`${row.type==='item'?'Menu':'Ingredient'} · expires ${fmtD(row.expiry)}`,pill:exp.lb,cls:exp.st};
    if(row.stock<=0)return{t:row.name,sub:row.type==='item'?'Menu · no stock':`Ingredient · ${row.unit}`,pill:'OUT',cls:'bad'};
    if(row.stock<=row.minStock){
      const unit=row.type==='item'?'left':`${row.unit} left`;
      return{t:row.name,sub:`${row.type==='item'?'Menu':'Ingredient'} · ${qty(row.stock)} ${unit}`,pill:'LOW',cls:'warn',pct:row.minStock?Math.min(100,100*row.stock/row.minStock):10};
    }
    return null;
  }).filter(Boolean);
  const recent=Array.isArray(dashboardData.recent)?dashboardData.recent:[];
  const greeting=new Date().getHours()<12?'Good morning':new Date().getHours()<17?'Good afternoon':'Good evening';
  const alertLabel=dashboardData.alertsLimited?`Showing ${alerts.length} of ${Number(dashboardData.alertsTotal)||0} alerts`:`${Number(dashboardData.alertsTotal)||0} alerts`;

  $('#content').innerHTML=`
    <div class="welcome"><h2>${greeting}, ${esc(meU.name?.split(' ')[0]||'there')}</h2></div>
    <div class="kpi-row">
      <div class="kpi"><div class="icon" style="background:var(--grad)"><svg viewBox="0 0 24 24"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div><div><b>PHP ${money0(summary.sales||0)}</b><br><small>Today's Sales</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#0EA5E9,#0284C7)"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M4 9h16 M9 4v5 M15 4v5"/></svg></div><div><b>${Number(summary.orders)||0}</b><br><small>Transactions Today</small></div></div>
      <div class="kpi"><div class="icon" style="background:var(--grad-warm)"><svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg></div><div><b>${Number(summary.lowOut)||0}</b><br><small>Low / Out of Stock</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#7C3AED,#6D28D9)"><svg viewBox="0 0 24 24"><path d="M4 3h16v18H4z M8 7h8M8 11h8M8 15h5"/></svg></div><div><b>${Number(summary.items)||0}</b><br><small>Menu Items</small></div></div>
    </div>
    <div class="grid-2">
      <div class="card dashboard-panel"><h3>Low Stock Alert <span class="grow"></span><small>${alertLabel}</small></h3>
        <div class="dashboard-list dashboard-alerts">${alerts.length?alerts.map(a=>`<div class="ls-row"><b>${esc(a.t)}</b><span class="d" style="flex:1;font-size:10px;color:var(--mut2)">${esc(a.sub)}</span>${a.pct!=null?`<div class="bar"><i style="width:${a.pct}%;background:var(--accent)"></i></div>`:''}<div class="stk"><span class="pill ${a.cls}">${a.pill}</span></div></div>`).join(''):'<div class="card-empty">All items well stocked</div>'}</div>
        ${dashboardData.alertsLimited?'<small style="color:var(--mut2)">More alerts exist. Open Inventory or Ingredients to search and page through all records.</small>':''}
        ${pageCount>1?`<div class="toolrow dashboard-pagination" style="justify-content:flex-end"><button class="btn btn-ghost btn-sm" onclick="changeDashboardAlertPage(-1)" ${dashboardAlertPage<=1?'disabled':''}>Previous</button><small>Page ${dashboardAlertPage} of ${pageCount}</small><button class="btn btn-ghost btn-sm" onclick="changeDashboardAlertPage(1)" ${dashboardAlertPage>=pageCount?'disabled':''}>Next</button></div>`:''}
      </div>
      <div class="card dashboard-panel"><h3>Recent Sales <span class="grow"></span><button class="btn btn-ghost btn-xs" onclick="go('sales')">View all</button></h3>
        <div class="dashboard-list dashboard-recent">${recent.length?recent.map(t=>`<div class="recent-row"><div><b>${esc(t.ref)}</b><div class="d">${fmtDT(t.date)}</div></div><span class="pill ${t.status==='completed'?'ok':'bad'}">${esc(String(t.status).toUpperCase())}</span><div class="tot">PHP ${money0(t.total)}</div></div>`).join(''):'<div class="card-empty">No sales yet</div>'}</div>
      </div>
    </div>`;
}
function changeDashboardAlertPage(delta){dashboardAlertPage+=delta;drawDashboard()}
