/* ============================================================
   MODULE: 70-customers.js
   customers
   ============================================================ */
/* ============================================================
   CUSTOMERS
   ============================================================ */
const CUSTOMERS_PAGE_SIZE=200;
let custQ='',custPage=1,custPages=1,custTotal=0,custRows=[],_custRequest=0,_custSearchTimer=0;
async function renderCustomers(){
  const request=++_custRequest,input=$('#customersSearch'),restoreFocus=input&&document.activeElement===input,cursor=restoreFocus?input.selectionStart:null;
  if(!$('#customersSearch'))$('#content').innerHTML='<div class="card"><div class="card-empty">Loading customers…</div></div>';
  try{
    const params=new URLSearchParams({type:'customers',page:String(custPage),limit:String(CUSTOMERS_PAGE_SIZE),q:custQ.trim()});
    const response=await apiFetch('records&'+params.toString()),data=await response.json();
    if(request!==_custRequest||current!=='customers')return;
    if(!data.ok)throw new Error(data.error||'Cannot load customers');
    custRows=Array.isArray(data.rows)?data.rows:[];custTotal=Number(data.total)||0;custPages=Math.max(1,Number(data.pages)||1);
    if(custPage>custPages){custPage=custPages;return renderCustomers()}
    drawCustomers(restoreFocus,cursor);
  }catch(e){if(request===_custRequest&&current==='customers')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load customers — ${esc(e.message)}</div></div>`}
}
function drawCustomers(restoreFocus,cursor){
  setPageData('customers',custRows);
  const canAdd=hasPermission('customers.add'),canEdit=hasPermission('customers.edit'),canDel=hasPermission('customers.delete');
  const canHistory=hasPermission('customers.history'),canPrivate=hasPermission('customers.view_private');
  const canExport=hasPermission('customers.export');
  const canActions=canEdit||canDel||canHistory,list=custRows;
  $('#content').innerHTML=`
    <div class="toolrow"><div class="search-wrap" style="flex:0 1 280px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="customersSearch" placeholder="Search customers..." value="${esc(custQ)}" oninput="custQ=this.value;custPage=1;clearTimeout(_custSearchTimer);_custSearchTimer=setTimeout(renderCustomers,250)"></div>
      <div class="spacer"></div>${canExport?'<button class="btn btn-ghost btn-sm" onclick="exportCustomersCSV()">Export CSV</button>':''}${canAdd?'<button class="btn btn-sm" onclick="custForm()">+ Add Customer</button>':''}</div>
    <div class="tbl-wrap tbl-compact"><table><tr><th>Customer</th><th>Phone</th>${canPrivate?'<th>Email</th><th>Address</th>':''}<th>Spend</th><th>Orders</th><th>Tier</th>${canActions?'<th style="text-align:right">Actions</th>':''}</tr>
      ${list.length?list.map(c=>{const spent=Number(c.spent)||0,n=Number(c.orders)||0,tier=c.tier||'NEW',tp=tier==='PRESTIGE'?'info':tier==='REGULAR'?'ok':'mut';
        return`<tr><td><b>${esc(c.name)}</b></td><td class="num">${esc(c.phone||'—')}</td>${canPrivate?`<td>${esc(c.email||'—')}</td><td>${esc(c.address||'—')}</td>`:''}<td class="num"><b>PHP ${money0(spent)}</b></td><td class="num">${n}</td><td><span class="pill ${tp}">${tier}</span></td>${canActions?`<td><div class="act">${canHistory?`<button class="icon-btn view" onclick="custHistory(${jsq(c.id)})"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M8 8h8M8 12h8M8 16h5"/></svg></button>`:''}${canEdit?`<button class="icon-btn edit" onclick="custForm(${jsq(c.id)})"><svg viewBox="0 0 24 24"><path d="M11 4H4v16h16v-7 M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></svg></button>`:''}${canDel?`<button class="icon-btn del" onclick="delCust(${jsq(c.id)})"><svg viewBox="0 0 24 24"><path d="M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14"/></svg></button>`:''}</div></td>`:''}</tr>`}).join(''):`<tr><td colspan="${5+(canPrivate?2:0)+(canActions?1:0)}" class="card-empty">No customers found</td></tr>`}
    </table></div>
    <div class="toolrow" style="justify-content:flex-end;margin-top:12px;display:${custPages>1?'flex':'none'}">
      <small>Showing ${custTotal?(custPage-1)*CUSTOMERS_PAGE_SIZE+1:0}–${(custPage-1)*CUSTOMERS_PAGE_SIZE+list.length} of ${custTotal} customers</small>
      <button class="btn btn-ghost btn-sm" onclick="changeCustomersPage(-1)" ${custPage<=1?'disabled':''}>Previous</button>
      <small>Page ${custPage} of ${custPages}</small>
      <button class="btn btn-ghost btn-sm" onclick="changeCustomersPage(1)" ${custPage>=custPages?'disabled':''}>Next</button>
    </div>`;
  if(restoreFocus){const next=$('#customersSearch');next?.focus();if(next&&cursor!==null)next.setSelectionRange(cursor,cursor)}
}
function changeCustomersPage(delta){custPage=Math.max(1,Math.min(custPages,custPage+delta));renderCustomers()}
async function exportCustomersCSV(){
  if(!requireAccess('customers.export'))return;
  try{
    const response=await apiFetch('records-export&type=customers');
    if(!response.ok){const data=await response.json();throw new Error(data.error||'Export failed')}
    const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');
    link.href=url;link.download='customers-'+todayStr()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Customer CSV exported');
  }catch(error){toast(error.message||'Customer export failed')}
}
let custHistoryId='',custHistoryPage=1,custHistoryPages=1,_custHistoryRequest=0;
function custForm(id){if(!requireAccess(id?'customers.edit':'customers.add'))return;const db=load(),c=id?db.customers.find(x=>x.id===id):null;
  const canPrivate=hasPermission('customers.view_private');
  openModal(`<h3>${c?'Edit':'Add'} Customer</h3><div class="msub">${c?'Update details':'New customers start as NEW tier.'}</div>
    <div class="field"><label>Name *</label><input id="c_name" value="${esc(c?.name||'')}"></div>
    <div class="row2"><div class="field"><label>Phone</label><input id="c_phone" value="${esc(c?.phone||'')}"></div>${canPrivate?`<div class="field"><label>Email</label><input id="c_email" value="${esc(c?.email||'')}"></div>`:''}</div>
    ${canPrivate?`<div class="field"><label>Address</label><input id="c_addr" value="${esc(c?.address||'')}"></div>`:''}
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn" onclick="saveCust('${c?c.id:''}')">${c?'Save':'Add'}</button></div>`);
}
function saveCust(id){if(!requireAccess(id?'customers.edit':'customers.add'))return;const name=$('#c_name').value.trim();if(!name)return toast('Name required');const db=load(),before=id?JSON.parse(JSON.stringify(db.customers.find(x=>x.id===id)||{})):null;let cid;const privateFields=hasPermission('customers.view_private')?{email:$('#c_email')?.value.trim()||'',address:$('#c_addr')?.value.trim()||''}:{};if(id){const c=db.customers.find(x=>x.id===id);Object.assign(c,{name,phone:$('#c_phone').value.trim()},privateFields);cid=c.id;toast('Updated')}else{const c=Object.assign({id:uid(),name,phone:$('#c_phone').value.trim(),created:new Date().toISOString()},privateFields);db.customers.push(c);cid=c.id;toast('Customer added')}save(db);logAction(id?'edit':'add','customer',cid,name,before,db.customers.find(c=>c.id===cid));closeModal();renderCustomers()}
async function custHistory(id,page=1){
  if(!requireAccess('customers.history'))return;
  custHistoryId=id;custHistoryPage=page;
  const request=++_custHistoryRequest;
  openModal('<h3>Customer History</h3><div class="card-empty">Loading transactions…</div>');
  try{
    const params=new URLSearchParams({customer_id:id,page:String(custHistoryPage),limit:'200'});
    const response=await apiFetch('customer-transactions&'+params.toString()),data=await response.json();
    if(request!==_custHistoryRequest)return;
    if(!data.ok)throw new Error(data.error||'Cannot load customer history');
    custHistoryPages=Math.max(1,Number(data.pages)||1);
    drawCustHistory(data);
  }catch(e){if(request===_custHistoryRequest)openModal(`<h3>Customer History</h3><div class="card-empty">Cannot load history — ${esc(e.message)}</div><div class="mfoot"><button class="btn" onclick="closeModal()">Close</button></div>`)}
}
function drawCustHistory(data){
  const rows=Array.isArray(data.rows)?data.rows:[];
  openModal(`<h3>${esc(data.customer.name)}</h3><div class="msub">Total: PHP ${money0(data.spent)} &middot; ${Number(data.orders)||0} transactions</div><div style="max-height:42vh;overflow-y:auto">${rows.length?rows.map(t=>`<div class="ls-row"><div><b>${esc(t.ref)}</b><div class="d" style="font-size:10.5px;color:var(--mut2)">${fmtDT(t.date)}</div></div><span class="pill ${t.status==='completed'?'ok':'bad'}">${esc(String(t.status).toUpperCase())}</span><div class="stk"><b>PHP ${money0(t.total)}</b></div></div>`).join(''):'<div class="card-empty">No purchases</div>'}</div>${custHistoryPages>1?`<div class="toolrow" style="justify-content:flex-end"><small>Page ${custHistoryPage} of ${custHistoryPages}</small><button class="btn btn-ghost btn-sm" onclick="custHistoryPageBy(-1)" ${custHistoryPage<=1?'disabled':''}>Previous</button><button class="btn btn-ghost btn-sm" onclick="custHistoryPageBy(1)" ${custHistoryPage>=custHistoryPages?'disabled':''}>Next</button></div>`:''}<div class="mfoot"><button class="btn" onclick="closeModal()">Close</button></div>`);
}
function custHistoryPageBy(delta){custHistory(custHistoryId,Math.max(1,Math.min(custHistoryPages,custHistoryPage+delta)))}
function delCust(id){if(!requireAccess('customers.delete'))return;const db=load(),c=db.customers.find(x=>x.id===id);if(!c)return toast('Customer not found');openModal(`<h3>Delete Customer?</h3><div class="msub">"${esc(c.name)}" — past transactions are preserved.</div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-danger" onclick="confirmDelCust('${id}')">Delete</button></div>`)}
function confirmDelCust(id){if(!requireAccess('customers.delete'))return;const db=load(),c=db.customers.find(x=>x.id===id);if(!c)return toast('Customer not found');const before=JSON.parse(JSON.stringify(c));db.customers=db.customers.filter(x=>x.id!==id);save(db);logAction('delete','customer',id,before.name||id,before);closeModal();renderCustomers();toast('Customer deleted')}

