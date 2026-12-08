/* ============================================================
   MODULE: 90-reports.js
   reports
   ============================================================ */
function reportDateKey(date){const p=n=>String(n).padStart(2,'0');return `${date.getFullYear()}-${p(date.getMonth()+1)}-${p(date.getDate())}`}
function reportSalesSeries(daily,now=new Date()){
  const first=new Date(now.getFullYear(),now.getMonth(),1),daysInMonth=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
  const salesByDate=new Map((daily||[]).map(row=>[row.date,Number(row.sales)||0]));
  const bins=Array.from({length:daysInMonth},(_,i)=>{
    const date=new Date(first);date.setDate(date.getDate()+i);
    const key=reportDateKey(date);
    return{
      sum:salesByDate.get(key)||0,
      label:String(date.getDate()),
      title:date.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'}),
    };
  });
  return{title:`Monthly Sales — ${first.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}`,bins};
}
let _reportsRequest=0;
async function renderReports(){
  const request=++_reportsRequest;
  $('#content').innerHTML='<div class="card"><div class="card-empty">Loading reports…</div></div>';
  try{
    const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),1),end=new Date(now.getFullYear(),now.getMonth()+1,0);
    const params=new URLSearchParams({start:reportDateKey(start),end:reportDateKey(end)});
    const data=await(await apiFetch('reports&'+params.toString())).json();
    if(request!==_reportsRequest||current!=='reports')return;
    if(!data.ok)throw new Error(data.error||'Cannot load reports');
    drawReports(data,now);
  }catch(e){if(request===_reportsRequest&&current==='reports')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load reports — ${esc(e.message)}</div></div>`}
}
function drawReports(data,now){
  const best=Array.isArray(data.bestSellers)?data.bestSellers:[];
  const topCat=Array.isArray(data.categories)?data.categories:[];
  const chart=reportSalesSeries(data.daily,now),chartMax=Math.max(0,...chart.bins.map(day=>day.sum)),chartScale=chartMax||1;
  const chartTicks=chartMax?Array.from({length:5},(_,i)=>chartScale*(1-i/4)):[];
  const chartView=chartMax?`
      <div class="sales-chart" role="group" aria-label="${esc(chart.title)} by day in PHP">
        <div class="sales-chart-axis" aria-hidden="true">${chartTicks.map(value=>`<span>PHP ${money0(value)}</span>`).join('')}</div>
        <div class="sales-chart-main" style="--day-count:${chart.bins.length}">
          <div class="sales-chart-plot">${chart.bins.map(day=>`<div class="sales-chart-day${day.sum>0?'':' is-zero'}" title="${esc(day.title+' · PHP '+money0(day.sum))}" aria-label="${esc(day.title+' · PHP '+money0(day.sum))}" tabindex="0"><i style="height:${Math.max(day.sum>0?1:0,(day.sum/chartScale)*100)}%"></i></div>`).join('')}</div>
          <div class="sales-chart-labels" aria-hidden="true">${chart.bins.map(day=>`<span>${esc(day.label)}</span>`).join('')}</div>
        </div>
      </div>`:'<div class="sales-chart-empty">No completed sales this month</div>';
  const inventory=data.inventory||{};
  const grand=Number(data.summary?.sales)||0,orders=Number(data.summary?.orders)||0;
  const itemCount=Number(inventory.items)||0,units=Number(inventory.units)||0,inventoryValue=Number(inventory.value)||0;
  $('#content').innerHTML=`
    <div class="kpi-row">
      <div class="kpi"><div class="icon" style="background:var(--grad)"><svg viewBox="0 0 24 24"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div><div><b>PHP ${money0(grand)}</b><br><small>Sales This Month</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#0EA5E9,#0284C7)"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M8 8h8M8 12h8M8 16h5"/></svg></div><div><b>${orders}</b><br><small>Orders This Month</small></div></div>
      <div class="kpi"><div class="icon" style="background:var(--grad-warm)"><svg viewBox="0 0 24 24"><path d="M4 6h16v14H4z M4 6l2-3h12l2 3"/></svg></div><div><b>${qty(units)}</b><br><small>Units in Stock</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#7C3AED,#6D28D9)"><svg viewBox="0 0 24 24"><path d="M3 3v18h18"/></svg></div><div><b>PHP ${money0(inventoryValue)}</b><br><small>Inventory Value</small></div></div>
    </div>
    <div class="card"><h3>${chart.title}</h3>${chartView}</div>
    <div class="grid-2" style="margin-top:16px">
      <div class="card"><h3>Best Sellers This Month</h3>${best.length?best.map((item,index)=>`<div class="ls-row"><span class="pill mut" style="min-width:22px;justify-content:center">${index+1}</span><b style="min-width:0;flex:1">${esc(item.name)}</b><div class="stk">${qty(item.qty)} sold</div><div class="stk"><b>PHP ${money0(item.sales)}</b></div></div>`).join(''):'<div class="card-empty">No data yet</div>'}</div>
      <div class="card"><h3>Menu by Category</h3><table><tr><th>Category</th><th>Items</th><th>Units</th><th>Value</th><th>Share</th></tr>
        ${topCat.map(category=>`<tr><td><b>${esc(category.category)}</b></td><td class="num">${category.count}</td><td class="num">${qty(category.stock)}</td><td class="num"><b>PHP ${money0(category.value)}</b></td><td style="width:120px"><div class="ls-row" style="border:none;padding:0"><div class="bar"><i style="width:${itemCount?(category.count/itemCount*100):0}%;background:var(--grad)"></i></div></div></td></tr>`).join('')}
      </table></div>
    </div>`;
}
