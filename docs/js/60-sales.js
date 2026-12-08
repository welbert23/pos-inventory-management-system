/* ============================================================
   MODULE: 60-sales.js
   sales history + void
   ============================================================ */
const SALES_HISTORY_PAGE_SIZE=200;
let salesFilter='all',salesQ='',salesPage=1,salesRows=[],salesTotal=0,salesPages=1,salesSummary={},_salesRequest=0,_salesSearchTimer=0;

async function renderSales(){
  const request=++_salesRequest;
  const input=$('#salesSearch'),restoreFocus=input&&document.activeElement===input;
  const cursor=restoreFocus?input.selectionStart:null;
  if(!$('#salesSearch'))$('#content').innerHTML='<div class="card"><div class="card-empty">Loading sales history…</div></div>';
  try{
    const params=new URLSearchParams({
      type:'transactions',page:String(salesPage),limit:String(SALES_HISTORY_PAGE_SIZE),
      q:salesQ.trim(),filter:salesFilter,date:todayStr(),
    });
    const j=await(await apiFetch('records&'+params.toString())).json();
    if(request!==_salesRequest||current!=='sales')return;
    if(!j.ok)throw new Error(j.error||'Cannot load sales');
    salesRows=Array.isArray(j.rows)?j.rows:[];
    salesTotal=Number(j.total)||0;
    salesPages=Math.max(1,Number(j.pages)||1);
    if(salesPage>salesPages){salesPage=salesPages;return renderSales()}
    salesSummary=j.summary||{};
    drawSales(restoreFocus,cursor);
  }catch(e){
    if(request===_salesRequest&&current==='sales')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load sales history — ${esc(e.message)}</div></div>`;
  }
}

function drawSales(restoreFocus,cursor){
  const canVoid=hasPermission('sales.void'),canExport=hasPermission('sales.export');
  const start=salesTotal?(salesPage-1)*SALES_HISTORY_PAGE_SIZE:0;
  const cashierNameForSale=t=>t.cashier||t.cashierId||'';
  $('#content').innerHTML=`
    <div class="kpi-row">
      <div class="kpi"><div class="icon" style="background:var(--grad)"><svg viewBox="0 0 24 24"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div><div><b>PHP ${money0(salesSummary.todaySales||0)}</b><br><small>Today's Completed</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#0EA5E9,#0284C7)"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M4 9h16"/></svg></div><div><b>${Number(salesSummary.totalOrders)||0}</b><br><small>Total Orders</small></div></div>
      <div class="kpi"><div class="icon" style="background:var(--grad-warm)"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></div><div><b>${Number(salesSummary.cancelled)||0}</b><br><small>Cancelled</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#7C3AED,#6D28D9)"><svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 8v6 M22 11h-6"/></svg></div><div><b>${Number(salesSummary.cashiers)||0}</b><br><small>Cashiers</small></div></div>
    </div>
    <div class="toolrow"><div class="search-wrap" style="flex:0 1 280px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="salesSearch" placeholder="Search ref or customer..." value="${esc(salesQ)}" oninput="salesQ=this.value;salesPage=1;clearTimeout(_salesSearchTimer);_salesSearchTimer=setTimeout(renderSales,250)"></div>
      ${[['all','All'],['today','Today'],['completed','Completed'],['cancelled','Cancelled']].map(([k,l])=>`<div class="cat-pill ${salesFilter===k?'active':''}" onclick="salesFilter='${k}';salesPage=1;renderSales()">${l}</div>`).join('')}
      <div class="spacer"></div>${canExport?'<button class="btn btn-ghost btn-sm" onclick="exportSalesCSV()">Export CSV</button>':''}
    </div>
    <div class="tbl-wrap tbl-compact"><table><tr><th>Ref</th><th>Date</th><th>Cashier</th><th>Customer</th><th>Order</th><th>Order Note</th><th>Items</th><th>Total</th><th>Status</th><th style="text-align:right">Actions</th></tr>
      ${salesRows.length?salesRows.map(t=>`<tr><td><b>${esc(t.ref)}</b></td><td class="num">${fmtDT(t.date)}</td><td>${esc(cashierNameForSale(t))}</td><td>${esc(t.customer||'Walk-in')}</td><td><span class="pill info">${esc(t.orderType||'Dine-in')}</span></td><td class="note-cell" title="${esc(t.note||'')}">${t.note?esc(t.note):'<span style="color:var(--mut2)">—</span>'}</td><td class="num">${t.items.reduce((s,i)=>s+i.qty,0)}</td><td class="num"><b>PHP ${money0(t.total)}</b></td><td><span class="pill ${t.status==='completed'?'ok':'bad'}">${esc(String(t.status).toUpperCase())}</span></td><td><div class="act"><button class="icon-btn view" onclick="viewSale(${jsq(t.id)})"><svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>${canVoid&&t.status==='completed'?`<button class="icon-btn del" onclick="voidSale(${jsq(t.id)})" title="Void"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`:''}</div></td></tr>`).join(''):`<tr><td colspan="10" class="card-empty">No orders found</td></tr>`}
    </table></div>
    <div class="toolrow" style="justify-content:flex-end;margin-top:12px;display:${salesPages>1?'flex':'none'}">
      <small>Showing ${salesTotal?start+1:0}–${start+salesRows.length} of ${salesTotal} orders</small>
      <button class="btn btn-ghost btn-sm" onclick="changeSalesPage(-1)" ${salesPage<=1?'disabled':''}>Previous</button>
      <small>Page ${salesPage} of ${salesPages}</small>
      <button class="btn btn-ghost btn-sm" onclick="changeSalesPage(1)" ${salesPage>=salesPages?'disabled':''}>Next</button>
    </div>`;
  if(restoreFocus){
    const next=$('#salesSearch');
    next?.focus();
    if(next&&cursor!==null)next.setSelectionRange(cursor,cursor);
  }
}

function changeSalesPage(delta){salesPage=Math.max(1,Math.min(salesPages,salesPage+delta));renderSales()}
function viewSale(id){const t=salesRows.find(x=>x.id===id);if(t)showReceiptModal(t)}
function voidSale(id){const t=salesRows.find(x=>x.id===id);if(!t)return;
  openModal(`<h3>Void this order?</h3><div class="msub">${esc(t.ref)} &middot; PHP ${money0(t.total)} by ${esc(t.cashier||t.cashierId||'')}. Food is already prepared — menu and ingredient stocks are NOT returned; only this sale is removed from totals.</div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Keep</button><button class="btn btn-danger" onclick="confirmVoid(${jsq(id)})">Void Order</button></div>`);
}
async function confirmVoid(id){
  if(!requireAccess('sales.void','No permission to void sales'))return;
  try{
    const j=await(await apiFetch('sale-void',{method:'POST',body:JSON.stringify({id})})).json();
    if(!j.ok)throw new Error(j.error||'Could not void order');
    closeModal();await renderSales();toast('Order voided — no stock returned');
  }catch(e){toast(e.message||'Could not void order')}
}
async function exportSalesCSV(){
  if(!requireAccess('sales.export'))return;
  try{
    const params=new URLSearchParams({filter:salesFilter,q:salesQ.trim(),date:todayStr()});
    const response=await apiFetch('sales-export&'+params.toString());
    if(!response.ok){const j=await response.json();throw new Error(j.error||'Export failed')}
    const a=document.createElement('a'),url=URL.createObjectURL(await response.blob());
    a.href=url;a.download='sales-'+todayStr()+'.csv';a.click();URL.revokeObjectURL(url);toast('CSV exported');
  }catch(e){toast(e.message||'CSV export failed')}
}
