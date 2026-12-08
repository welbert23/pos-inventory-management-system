/* ============================================================
   MODULE: 90-reports.js
   reports
   ============================================================ */
/* ============================================================
   REPORTS
   ============================================================ */
function reportDate(value){const date=new Date(String(value||'').replace(' ','T'));return Number.isNaN(date.getTime())?null:date}
function reportDateKey(date){const p=n=>String(n).padStart(2,'0');return `${date.getFullYear()}-${p(date.getMonth()+1)}-${p(date.getDate())}`}
function reportSalesSeries(done,now=new Date()){
  const first=new Date(now.getFullYear(),now.getMonth(),1),daysInMonth=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
  const indices=new Map(),bins=Array.from({length:daysInMonth},(_,i)=>{
    const date=new Date(first);date.setDate(date.getDate()+i);
    indices.set(reportDateKey(date),i);
    return{
      sum:0,
      label:String(date.getDate()),
      title:date.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'}),
    };
  });
  done.forEach(t=>{const date=reportDate(t.date),index=date?indices.get(reportDateKey(date)):undefined;if(index!==undefined)bins[index].sum+=Number(t.total||0)});
  return{title:`Monthly Sales — ${first.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}`,bins};
}
function renderReports(){
  const db=load(),now=new Date();
  const done=db.transactions.filter(t=>{
    const date=reportDate(t.date);
    return t.status==='completed'&&date&&date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth();
  });
  const byItem={};done.forEach(t=>t.items.forEach(i=>{byItem[i.name]=byItem[i.name]||{qty:0,sales:0};byItem[i.name].qty+=i.qty;byItem[i.name].sales+=i.qty*i.price}));
  const best=Object.entries(byItem).sort((a,b)=>b[1].qty-a[1].qty).slice(0,8);
  const topCat=[...new Set(db.items.map(i=>i.category))].map(cat=>{const items=db.items.filter(i=>i.category===cat);return{cat,count:items.length,stock:items.reduce((s,i)=>s+i.stock,0),value:items.reduce((s,i)=>s+i.stock*i.price,0)}}).sort((a,b)=>b.value-a.value);
  const chart=reportSalesSeries(done,now),chartMax=Math.max(0,...chart.bins.map(d=>d.sum)),chartScale=chartMax||1;
  const chartTicks=chartMax?Array.from({length:5},(_,i)=>chartScale*(1-i/4)):[];
  const chartView=chartMax?`
      <div class="sales-chart" role="group" aria-label="${esc(chart.title)} by day in PHP">
        <div class="sales-chart-axis" aria-hidden="true">${chartTicks.map(value=>`<span>PHP ${money0(value)}</span>`).join('')}</div>
        <div class="sales-chart-main" style="--day-count:${chart.bins.length}">
          <div class="sales-chart-plot">${chart.bins.map(d=>`<div class="sales-chart-day${d.sum>0?'':' is-zero'}" title="${esc(d.title+' · PHP '+money0(d.sum))}" aria-label="${esc(d.title+' · PHP '+money0(d.sum))}" tabindex="0"><i style="height:${Math.max(d.sum>0?1:0,(d.sum/chartScale)*100)}%"></i></div>`).join('')}</div>
          <div class="sales-chart-labels" aria-hidden="true">${chart.bins.map(d=>`<span>${esc(d.label)}</span>`).join('')}</div>
        </div>
      </div>`:'<div class="sales-chart-empty">No completed sales this month</div>';
  const grand=done.reduce((s,t)=>s+t.total,0);
  const invValue=db.items.reduce((s,i)=>s+i.stock*i.price,0);
  $('#content').innerHTML=`
    <div class="kpi-row">
      <div class="kpi"><div class="icon" style="background:var(--grad)"><svg viewBox="0 0 24 24"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div><div><b>PHP ${money0(grand)}</b><br><small>Sales This Month</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#0EA5E9,#0284C7)"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M8 8h8M8 12h8M8 16h5"/></svg></div><div><b>${done.length}</b><br><small>Orders This Month</small></div></div>
      <div class="kpi"><div class="icon" style="background:var(--grad-warm)"><svg viewBox="0 0 24 24"><path d="M4 6h16v14H4z M4 6l2-3h12l2 3"/></svg></div><div><b>${db.items.reduce((s,i)=>s+i.stock,0)}</b><br><small>Units in Stock</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#7C3AED,#6D28D9)"><svg viewBox="0 0 24 24"><path d="M3 3v18h18"/></svg></div><div><b>PHP ${money0(invValue)}</b><br><small>Inventory Value</small></div></div>
    </div>
    <div class="card"><h3>${chart.title}</h3>${chartView}</div>
    <div class="grid-2" style="margin-top:16px">
      <div class="card"><h3>Best Sellers This Month</h3>${best.length?best.map(([n,v],idx)=>`<div class="ls-row"><span class="pill mut" style="min-width:22px;justify-content:center">${idx+1}</span><b style="min-width:0;flex:1">${esc(n)}</b><div class="stk">${v.qty} sold</div><div class="stk"><b>PHP ${money0(v.sales)}</b></div></div>`).join(''):'<div class="card-empty">No data yet</div>'}</div>
      <div class="card"><h3>Menu by Category</h3><table><tr><th>Category</th><th>Items</th><th>Units</th><th>Value</th><th>Share</th></tr>
        ${topCat.map(c=>`<tr><td><b>${esc(c.cat)}</b></td><td class="num">${c.count}</td><td class="num">${c.stock}</td><td class="num"><b>PHP ${money0(c.value)}</b></td><td style="width:120px"><div class="ls-row" style="border:none;padding:0"><div class="bar" style="flex:1"><i style="width:${db.items.length?(c.count/db.items.length*100):0}%;background:var(--grad)"></i></div></div></td></tr>`).join('')}
      </table></div>
    </div>`;
}

