/* ============================================================
   MODULE: 45-recipes.js
   item recipes / BOM
   ============================================================ */
/* --- recipe / BOM --- */
let _rec=[],_recItem=null,_recIngredients=[],_recIngredientQuery='',_recIngredientRequest=0,_recIngredientTimer=0;
function recForm(id){if(!hasPermission('recipes.view')&&!hasPermission('recipes.edit'))return toast('No permission to view recipes');
  const canEdit=hasPermission('recipes.edit');
  const db=load();_recItem=db.items.find(i=>i.id===id);if(!_recItem)return;
  _rec=(_recItem.recipe||[]).map(r=>({name:r.name,qty:r.qty}));
  _recIngredientQuery='';_recIngredients=[];
  if(!_rec.length)_rec.push({name:'',qty:0.2});
  openModal(`<h3>Recipe / BOM</h3><div class="msub">${esc(_recItem.name)} &middot; ingredients consumed per sale</div>
    ${canEdit?'<div class="search-wrap" style="margin-bottom:8px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input id="recIngredientSearch" placeholder="Search ingredients..." oninput="searchRecipeIngredients(this.value)"></div>':''}
    <div style="max-height:40vh;overflow-y:auto;padding-right:4px"><div style="display:flex;flex-direction:column;gap:6px" id="recRows"></div>
    ${canEdit?'<button class="btn btn-ghost btn-xs" style="width:100%;margin-top:8px" onclick="addIngRow()">+ Add ingredient row</button>':''}
    <div style="margin-top:8px;font-size:9.5px;letter-spacing:.06em;color:var(--mut2);font-family:var(--font-m);font-weight:700;text-transform:uppercase">Auto-deduct every sale &middot; voided orders do not return stock — food already prepared</div></div>
    <div class="mfoot"><button class="btn btn-ghost" onclick="closeModal()">Close</button>${canEdit?'<button class="btn" onclick="saveRecipe()">Save Recipe</button>':''}</div>`,true);
  renderRecRows();
  if(canEdit)searchRecipeIngredients('');
}
function renderRecRows(){
  const box=$('#recRows');if(!box)return;
  const canEdit=hasPermission('recipes.edit');
  box.innerHTML=_rec.map((r,i)=>{
    const hasSelected=_recIngredients.some(g=>g.name===r.name);
    const missing=r.name&&!hasSelected?`<option value="${esc(r.name)}" selected>${esc(r.name)} (not in results)</option>`:'';
    const options=_recIngredients.map(g=>`<option value="${esc(g.name)}" ${g.name===r.name?'selected':''}>${esc(g.name)} (${qty(g.stock)} ${esc(g.unit)} left)</option>`).join('');
    return `<div class="rec-row" style="display:flex;gap:6px;align-items:center">
    <select ${canEdit?'':'disabled'} style="flex:1;padding:8px;border:1.5px solid var(--border);border-radius:10px;background:var(--surface);font-weight:700;font-family:var(--font-m);font-size:11px" onchange="_rec[${i}].name=this.value">${missing}<option value="">Select ingredient</option>${options}</select>
    <input id="rec_q_${i}" type="number" min="0" step="0.01" value="${qty(r.qty)}" ${canEdit?'':'readonly'} style="width:70px;padding:8px;border:1.5px solid var(--border);border-radius:10px;background:var(--surface);font-weight:700;font-family:var(--font-m);font-size:11px;text-align:center">
    ${canEdit?'<button class="icon-btn del" title="Remove" onclick="rmRecRow('+i+')"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>':''}</div>`;
  }).join('');
}
function searchRecipeIngredients(query){
  _recIngredientQuery=String(query||'').trim();
  clearTimeout(_recIngredientTimer);
  _recIngredientTimer=setTimeout(()=>loadRecipeIngredients(_recIngredientQuery),180);
}
async function loadRecipeIngredients(query){
  if(!hasPermission('ingredients.view'))return;
  const request=++_recIngredientRequest;
  try{
    const params=new URLSearchParams({type:'ingredients',page:'1',limit:'200',q:query});
    const data=await(await apiFetch('records&'+params.toString())).json();
    if(request!==_recIngredientRequest||query!==_recIngredientQuery)return;
    if(!data.ok)throw new Error(data.error||'Cannot search ingredients');
    const unique=new Map();
    (Array.isArray(data.rows)?data.rows:[]).forEach(g=>{if(!unique.has(g.name))unique.set(g.name,g)});
    _recIngredients=[...unique.values()];
    renderRecRows();
  }catch(e){if(request===_recIngredientRequest)toast(e.message||'Cannot search ingredients')}
}
function addIngRow(){if(!requireAccess('recipes.edit'))return;_rec.push({name:'',qty:0.2});renderRecRows()}
function rmRecRow(i){if(!requireAccess('recipes.edit'))return;_rec.splice(i,1);if(!_rec.length)_rec.push({name:'',qty:0.2});renderRecRows()}
function saveRecipe(){if(!requireAccess('recipes.edit'))return;
  const db=load(),it=db.items.find(x=>x.id===_recItem.id);if(!it)return closeModal();
  const rec=[];
  document.querySelectorAll('#recRows .rec-row').forEach(row=>{
    const sel=row.querySelector('select'),q=parseFloat(row.querySelector('input').value||0);
    if(sel&&sel.value&&q>0)rec.push({name:sel.value,qty:q});
  });
  const before={recipe:JSON.parse(JSON.stringify(it.recipe||[]))};it.recipe=rec;save(db);logAction('edit','recipe',it.id,it.name+' — '+rec.length+' ingredients',before,{recipe:rec});closeModal();renderInventory();toast('Recipe saved');
}

