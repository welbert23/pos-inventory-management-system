/* ============================================================
   MODULE: 90-reports.js
   reports
   ============================================================ */
/* ============================================================
   REPORTS
   ============================================================ */
const SALES_PERIODS={day:{label:'1 Day',title:'1-Day Sales'},week:{label:'1 Week',title:'7-Day Sales'},month:{label:'1 Month',title:'30-Day Sales'},year:{label:'1 Year',title:'12-Month Sales'}};
let salesChartPeriod='week';
function reportDate(value){const date=new Date(String(value||'').replace(' ','T'));return Number.isNaN(date.getTime())?null:date}
function reportDateKey(date){const p=n=>String(n).padStart(2,'0');return `${date.getFullYear()}-${p(date.getMonth()+1)}-${p(date.getDate())}`}
function reportAddMonths(date,amount){
  const result=new Date(date),day=result.getDate();
  result.setDate(1);result.setMonth(result.getMonth()+amount);
  result.setDate(Math.min(day,new Date(result.getFullYear(),result.getMonth()+1,0).getDate()));
  return result;
}
function reportSalesSeries(done,period,now=new Date()){
  if(!SALES_PERIODS[period])period='week';
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),tomorrow=new Date(today);
  tomorrow.setDate(tomorrow.getDate()+1);
  let bins=[];
  if(period==='day'){
    const todayKey=reportDateKey(today);
    bins=Array.from({length:12},(_,i)=>{
      const start=i*2,end=start+2,p=n=>String(n).padStart(2,'0');
      return{sum:0,label:start%4===0?p(start):'',title:`${todayKey} ${p(start)}:00–${p(end)}:00`};
    });
    done.forEach(t=>{const date=reportDate(t.date);if(date&&reportDateKey(date)===todayKey)bins[Math.floor(date.getHours()/2)].sum+=Number(t.total||0)});
    return{title:SALES_PERIODS[period].title,bins};
  }
  if(period==='week'||period==='month'){
    const count=period==='week'?7:30,start=new Date(today);
    start.setDate(start.getDate()-count+1);
    const indices=new Map();
    bins=Array.from({length:count},(_,i)=>{
      const date=new Date(start);date.setDate(date.getDate()+i);
      indices.set(reportDateKey(date),i);
      return{
        sum:0,
        label:period==='week'?date.toLocaleDateString('en-PH',{weekday:'short'}):(i%5===0||i===count-1?String(date.getDate()):''),
        title:date.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'}),
      };
    });
    done.forEach(t=>{const date=reportDate(t.date),index=date?indices.get(reportDateKey(date)):undefined;if(index!==undefined)bins[index].sum+=Number(t.total||0)});
    return{title:SALES_PERIODS[period].title,bins};
  }
  const start=reportAddMonths(tomorrow,-12);
  bins=Array.from({length:12},(_,i)=>{
    const from=reportAddMonths(start,i),to=reportAddMonths(start,i+1),last=new Date(to);
    last.setDate(last.getDate()-1);
    return{
      start:from,
      end:to,
      sum:0,
      label:from.toLocaleDateString('en-PH',{month:'short'}),
      title:`${from.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})} – ${last.toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})}`,
    };
  });
  done.forEach(t=>{
    const date=reportDate(t.date);if(!date)return;
    const index=bins.findIndex(bin=>date>=bin.start&&date<bin.end);
    if(index>=0)bins[index].sum+=Number(t.total||0);
  });
  return{title:SALES_PERIODS[period].title,bins};
}
function renderReports(){
  const db=load(),done=db.transactions.filter(t=>t.status==='completed');
  const byItem={};done.forEach(t=>t.items.forEach(i=>{byItem[i.name]=byItem[i.name]||{qty:0,sales:0};byItem[i.name].qty+=i.qty;byItem[i.name].sales+=i.qty*i.price}));
  const best=Object.entries(byItem).sort((a,b)=>b[1].qty-a[1].qty).slice(0,8);
  const topCat=[...new Set(db.items.map(i=>i.category))].map(cat=>{const items=db.items.filter(i=>i.category===cat);return{cat,count:items.length,stock:items.reduce((s,i)=>s+i.stock,0),value:items.reduce((s,i)=>s+i.stock*i.price,0)}}).sort((a,b)=>b.value-a.value);
  const chart=reportSalesSeries(done,salesChartPeriod),maxDay=Math.max(1,...chart.bins.map(d=>d.sum));
  const grand=done.reduce((s,t)=>s+t.total,0);
  const invValue=db.items.reduce((s,i)=>s+i.stock*i.price,0);
  $('#content').innerHTML=`
    <div class="kpi-row">
      <div class="kpi"><div class="icon" style="background:var(--grad)"><svg viewBox="0 0 24 24"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div><div><b>PHP ${money0(grand)}</b><br><small>Total Sales</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#0EA5E9,#0284C7)"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M8 8h8M8 12h8M8 16h5"/></svg></div><div><b>${done.length}</b><br><small>Completed Orders</small></div></div>
      <div class="kpi"><div class="icon" style="background:var(--grad-warm)"><svg viewBox="0 0 24 24"><path d="M4 6h16v14H4z M4 6l2-3h12l2 3"/></svg></div><div><b>${db.items.reduce((s,i)=>s+i.stock,0)}</b><br><small>Units in Stock</small></div></div>
      <div class="kpi"><div class="icon" style="background:linear-gradient(135deg,#7C3AED,#6D28D9)"><svg viewBox="0 0 24 24"><path d="M3 3v18h18"/></svg></div><div><b>PHP ${money0(invValue)}</b><br><small>Inventory Value</small></div></div>
    </div>
    <div class="grid-2">
      <div class="card"><h3>${chart.title}<span class="grow"></span><select aria-label="Sales period" onchange="salesChartPeriod=this.value;renderReports()" style="padding:6px 8px;border:1.5px solid var(--border);border-radius:8px;background:var(--surface);font-size:11px;font-weight:700">${Object.entries(SALES_PERIODS).map(([key,period])=>`<option value="${key}" ${salesChartPeriod===key?'selected':''}>${period.label}</option>`).join('')}</select></h3><div class="chart">${chart.bins.map(d=>`<div class="bar" title="${esc(d.title+' · PHP '+money0(d.sum))}"><em>${chart.bins.length<=12?'PHP '+money0(d.sum):''}</em><i style="height:${Math.max(3,(d.sum/maxDay)*100)}%"></i><span>${esc(d.label)}</span></div>`).join('')}</div></div>
      <div class="card"><h3>Best Sellers</h3>${best.length?best.map(([n,v],idx)=>`<div class="ls-row"><span class="pill mut" style="min-width:22px;justify-content:center">${idx+1}</span><b style="min-width:0;flex:1">${esc(n)}</b><div class="stk">${v.qty} sold</div><div class="stk"><b>PHP ${money0(v.sales)}</b></div></div>`).join(''):'<div class="card-empty">No data yet</div>'}</div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Menu by Category</h3><table><tr><th>Category</th><th>Items</th><th>Units</th><th>Value</th><th>Share</th></tr>
      ${topCat.map(c=>`<tr><td><b>${esc(c.cat)}</b></td><td class="num">${c.count}</td><td class="num">${c.stock}</td><td class="num"><b>PHP ${money0(c.value)}</b></td><td style="width:120px"><div class="ls-row" style="border:none;padding:0"><div class="bar" style="flex:1"><i style="width:${db.items.length?(c.count/db.items.length*100):0}%;background:var(--grad)"></i></div></div></td></tr>`).join('')}
    </table></div>`;
}

