/* ============================================================
   MODULE: 50-ingredients.js
   ingredient CRUD + batches
   ============================================================ */
/* ============================================================
   INGREDIENTS
   ============================================================ */
const INGREDIENTS_PAGE_SIZE=200;
let ingQ='',ingCat='All',editIng=null,ingPage=1,ingPages=1,ingTotal=0,ingRows=[],_ingRequest=0,_ingSearchTimer=0;
async function renderIngredients(){
  const request=++_ingRequest,input=$('#ingredientsSearch'),restoreFocus=input&&document.activeElement===input,cursor=restoreFocus?input.selectionStart:null;
  if(!$('#ingredientsSearch'))$('#content').innerHTML='<div class="card"><div class="card-empty">Loading ingredients…</div></div>';
  try{
    const params=new URLSearchParams({type:'ingredients',page:String(ingPage),limit:String(INGREDIENTS_PAGE_SIZE),q:ingQ.trim(),category:ingCat});
    const response=await apiFetch('records&'+params.toString()),data=await response.json();
    if(request!==_ingRequest||current!=='ingredients')return;
    if(!data.ok)throw new Error(data.error||'Cannot load ingredients');
    ingRows=Array.isArray(data.rows)?data.rows:[];ingTotal=Number(data.total)||0;ingPages=Math.max(1,Number(data.pages)||1);
    if(ingPage>ingPages){ingPage=ingPages;return renderIngredients()}
    drawIngredients(restoreFocus,cursor);
  }catch(e){if(request===_ingRequest&&current==='ingredients')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load ingredients — ${esc(e.message)}</div></div>`}
}
function drawIngredients(restoreFocus,cursor){
  setPageData('ingredients',ingRows);
  const canAdd=hasPermission('ingredients.add'),canEdit=hasPermission('ingredients.edit'),canAdjust=hasPermission('ingredients.stock_adjust');
  const canDel=hasPermission('ingredients.delete'),canExport=hasPermission('ingredients.export'),canCats=hasPermission('ingredients.categories_manage');
  const canActions=canEdit||canAdjust||canDel;
  const db=load();
  const list=ingRows;
  $('#content').innerHTML=`
    <div class="toolrow"><div class="search-wrap" style="flex:0 1 300px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="ingredientsSearch" placeholder="Search ingredients..." value="${esc(ingQ)}" oninput="ingQ=this.value;ingPage=1;clearTimeout(_ingSearchTimer);_ingSearchTimer=setTimeout(renderIngredients,250)"></div>
      <select style="padding:9px 12px;border:1.5px solid var(--border);border-radius:10px;background:var(--surface);font-weight:700" onchange="ingCat=this.value;ingPage=1;renderIngredients()">${ingCats().map(c=>`<option ${ingCat===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
      <div class="spacer"></div>${canAdd?'<button class="btn btn-sm" onclick="ingForm()">+ Add Ingredient</button>':''}
      ${canCats?'<button class="btn btn-ghost btn-sm" onclick="manageCategories(\'ingredient\')">Manage Categories</button>':''}
      ${canExport?'<button class="btn btn-ghost btn-sm" onclick="exportIngCSV()">Export CSV</button>':''}
    </div>
    <div class="tbl-wrap tbl-compact"><table><tr><th>Ingredient</th><th>Category</th><th>Unit</th><th>Stock</th><th>Expiry</th><th>Status</th>${canActions?'<th style="text-align:right">Actions</th>':''}</tr>
      ${list.length?list.map(g=>{const es=expStatus(g.expiry);const st=es?es.st:(g.stock<=0?'bad':g.stock<=g.minStock?'warn':'ok');const lb=es?es.lb:(g.stock<=0?'OUT':g.stock<=g.minStock?'LOW':'IN STOCK');const bc=Number(g.batch_count)||db.ingredients.filter(x=>x.name.toLowerCase()===String(g.name||'').toLowerCase()).length;
        return`<tr><td><b>${esc(g.name)}</b>${bc>1?`<span class="pill info" style="margin-left:6px">BATCH ×${bc}</span>`:''}</td><td><span class="pill brand" style="background:${catColor(g.category)}15;color:${catColor(g.category)}">${esc(g.category)}</span></td><td class="num">${esc(g.unit)}</td><td class="num"><b>${qty(g.stock)}</b></td><td class="num" style="white-space:nowrap">${g.expiry?fmtD(g.expiry):'—'}</td><td><span class="pill ${st}">${lb}</span></td>${canActions?`<td><div class="act">${canAdjust?`<button class="icon-btn view" title="Stock in" onclick="stockInG('${g.id}')"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>`:''}${canEdit?`<button class="icon-btn edit" title="Edit" onclick="ingForm('${g.id}')"><svg viewBox="0 0 24 24"><path d="M11 4H4v16h16v-7 M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></svg></button>`:''}${canDel?`<button class="icon-btn del" title="Delete" onclick="delIng('${g.id}')"><svg viewBox="0 0 24 24"><path d="M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14"/></svg></button>`:''}</div></td>`:''}</tr>`}).join(''):`<tr><td colspan="${6+(canActions?1:0)}" class="card-empty">No ingredients found</td></tr>`}
    </table></div>
    <div class="toolrow" style="justify-content:flex-end;margin-top:12px;display:${ingPages>1?'flex':'none'}">
      <small>Showing ${ingTotal?(ingPage-1)*INGREDIENTS_PAGE_SIZE+1:0}–${(ingPage-1)*INGREDIENTS_PAGE_SIZE+list.length} of ${ingTotal} ingredients</small>
      <button class="btn btn-ghost btn-sm" onclick="changeIngredientsPage(-1)" ${ingPage<=1?'disabled':''}>Previous</button>
      <small>Page ${ingPage} of ${ingPages}</small>
      <button class="btn btn-ghost btn-sm" onclick="changeIngredientsPage(1)" ${ingPage>=ingPages?'disabled':''}>Next</button>
    </div>`;
  if(restoreFocus){const next=$('#ingredientsSearch');next?.focus();if(next&&cursor!==null)next.setSelectionRange(cursor,cursor)}
}
function changeIngredientsPage(delta){ingPage=Math.max(1,Math.min(ingPages,ingPage+delta));renderIngredients()}
function ingForm(id){if(!requireAccess(id?'ingredients.edit':'ingredients.add'))return;const db=load();editIng=id?db.ingredients.find(g=>g.id===id):null;const g=editIng||{};
  openModal(`<h3>${editIng?'Edit Ingredient':'Add Ingredient'}</h3><div class="msub">${editIng?'Update ingredient details.':'New ingredient.'}</div>
    <div class="field"><label>Name *</label><input id="g_name" value="${esc(g.name||'')}"></div>
    <div class="field"><label>Category *</label>
      <select id="g_cat" onchange="catChanged('ingredient','g',this)">${catOptions('ingredient',g.category||'')}</select>
      <div id="g_cat_box" style="display:none;margin-top:7px;gap:6px"><input id="g_cat_new" placeholder="New category name" style="flex:1" onkeydown="if(event.key==='Enter'){event.preventDefault();commitNewCat('ingredient','g')}"><button type="button" class="btn btn-xs" onclick="commitNewCat('ingredient','g')">Add</button></div>
    </div>
    <div class="row2"><div class="field"><label>Unit</label><input id="g_unit" value="${esc(g.unit||'kg')}"></div><div class="field"><label>Stock</label><input id="g_stock" type="number" min="0" step="0.01" value="${g.stock!=null?g.stock:0}"></div></div>
    <div class="row2"><div class="field"><label>Expiry date</label><input id="g_exp" type="date" value="${g.expiry||''}"></div><div class="field"><label>Low-stock alert</label><input id="g_min" type="number" min="0" value="${g.minStock!=null?g.minStock:3}"></div></div>
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn" onclick="saveIng()">${editIng?'Save':'Add Ingredient'}</button></div>`);
  $('#g_cat').dataset.prev=$('#g_cat').value;
}
function saveIng(){
  if(!requireAccess(editIng?'ingredients.edit':'ingredients.add'))return;
  const name=$('#g_name').value.trim(),cat=$('#g_cat').value,unit=$('#g_unit').value.trim()||'kg',stock=parseFloat($('#g_stock').value||0),min=parseInt($('#g_min').value||3),exp=$('#g_exp').value||'';
  if(!name)return toast('Name required');
  const db=load(),wasEdit=!!editIng,before=wasEdit?JSON.parse(JSON.stringify(editIng)):null;let id;
  if(!wasEdit && db.ingredients.some(x=>x.name.toLowerCase()===name.toLowerCase() && (x.expiry||'')===exp))return toast('Same ingredient + expiry already exists — use Stock In instead');
  if(wasEdit){const g=db.ingredients.find(x=>x.id===editIng.id);Object.assign(g,{name,category:cat,unit,minStock:min,expiry:exp});id=g.id;toast('Ingredient updated')}
  else{const g={id:uid(),name,category:cat,unit,stock,minStock:min,expiry:exp};db.ingredients.push(g);id=g.id;toast('Ingredient added')}
  editIng=null;save(db);logAction(wasEdit?'edit':'add','ingredient',id,name+' · '+cat,before,db.ingredients.find(g=>g.id===id));closeModal();renderIngredients();
}
function stockInG(id){if(!requireAccess('ingredients.stock_adjust'))return;const g=ingRows.find(x=>String(x.id)===String(id));if(!g)return toast('Ingredient not found');openModal(`<h3>Stock In</h3><div class="msub">${esc(g.name)} &middot; current stock: <b>${qty(g.stock)}</b> ${esc(g.unit)}</div><div class="field"><label>Quantity</label><input id="gadd" type="number" min="0" step="0.01" value="10"></div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn" onclick="saveStockInG('${id}')">Add</button></div>`)}
async function saveStockInG(id){
  if(!requireAccess('ingredients.stock_adjust'))return;
  const q=parseFloat($('#gadd').value||0),g=ingRows.find(x=>String(x.id)===String(id));
  if(q<=0)return toast('Enter quantity');
  if(!g)return toast('Ingredient not found');
  const before={stock:g.stock};
  try{
    const data=await(await apiFetch('stock-adjust',{method:'POST',body:JSON.stringify({type:'ingredients',id,quantity:q})})).json();
    if(!data.ok)throw new Error(data.error||'Cannot add stock');
    g.stock=Number(data.stock);setPageData('ingredients',ingRows);
    logAction('stock','ingredient',id,g.name+' +'+qty(q)+' '+g.unit,before,{stock:g.stock});
    closeModal();await renderIngredients();toast('+'+qty(q)+' '+g.unit+' added');
  }catch(e){toast(e.message||'Cannot add stock')}
}
function delIng(id){if(!requireAccess('ingredients.delete'))return;const db=load(),g=db.ingredients.find(x=>x.id===id);openModal(`<h3>Delete Ingredient?</h3><div class="msub">"${esc(g.name)}" will be removed permanently.</div><div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-danger" onclick="confirmDelIng('${id}')">Delete</button></div>`)}
function confirmDelIng(id){if(!requireAccess('ingredients.delete'))return;const db=load(),g=db.ingredients.find(x=>x.id===id),before=g?JSON.parse(JSON.stringify(g)):null;db.ingredients=db.ingredients.filter(x=>x.id!==id);save(db);logAction('delete','ingredient',id,before?.name||id,before);closeModal();renderIngredients();toast('Ingredient deleted')}
async function exportIngCSV(){
  if(!requireAccess('ingredients.export'))return;
  try{
    const response=await apiFetch('records-export&type=ingredients');
    if(!response.ok){const data=await response.json();throw new Error(data.error||'Export failed')}
    const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');
    a.href=url;a.download='ingredients-'+todayStr()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV exported');
  }catch(e){toast(e.message||'CSV export failed')}
}

