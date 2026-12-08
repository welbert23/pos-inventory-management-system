/* ============================================================
   MODULE: 97-archive.js
   explicit CSV export and verified historical-data purge
   ============================================================ */
const ARCHIVE_DATASETS=[
  {key:'sales',label:'Sales and sale line items',detail:'Transactions and their item-level rows'},
  {key:'activity',label:'Activity log',detail:'Audit events'},
  {key:'attendance',label:'Attendance',detail:'Punch and attendance records'},
  {key:'security',label:'Failed-login history',detail:'Long-term failed-login events'},
];
const ARCHIVE_CSV_ROW_LIMIT=100000;
let archiveFrom='',archiveUntil='',archiveCounts={},archiveJobs=[],archiveSelected=new Set(['sales','activity','attendance','security']),archiveActiveJob=null,_archiveRequest=0;

async function archiveJson(action,options){
  const response=await apiFetch(action,options||{});
  const data=await response.json();
  if(!data.ok)throw new Error(data.error||'Archive request failed');
  return data;
}

function archiveDefaultDates(){
  const today=new Date(),start=new Date(today);
  start.setFullYear(start.getFullYear()-1);
  const dateInput=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  archiveFrom=dateInput(start);
  archiveUntil=dateInput(today);
}

async function renderArchive(){
  if(!requireAccess('archive.export'))return;
  if(!archiveFrom)archiveDefaultDates();
  const request=++_archiveRequest;
  $('#content').innerHTML='<div class="card"><div class="card-empty">Loading record counts…</div></div>';
  try{
    const params=new URLSearchParams({from:archiveFrom,until:archiveUntil});
    const data=await archiveJson('archive-preview&'+params.toString());
    if(request!==_archiveRequest||current!=='archive')return;
    archiveCounts=data.counts||{};archiveJobs=data.jobs||[];
    drawArchive();
  }catch(error){
    if(request===_archiveRequest&&current==='archive')$('#content').innerHTML=`<div class="card"><div class="card-empty">Cannot load record counts — ${esc(error.message)}</div></div>`;
  }
}

function archiveCount(key){
  const counts=archiveActiveJob?.counts||archiveCounts;
  if(key==='sales')return Number(counts.transactions)||0;
  if(key==='sale_items')return Number(counts.transaction_items)||0;
  return Number(counts[key])||0;
}
function archivePartCount(key,counts){
  const count=key==='sales'?Number(counts.transactions)||0:key==='sale_items'?Number(counts.transaction_items)||0:Number(counts[key])||0;
  return Math.max(1,Math.ceil(count/ARCHIVE_CSV_ROW_LIMIT));
}
function archivePartRows(key,part,counts){
  const count=key==='sales'?Number(counts.transactions)||0:key==='sale_items'?Number(counts.transaction_items)||0:Number(counts[key])||0;
  return Math.max(0,Math.min(ARCHIVE_CSV_ROW_LIMIT,count-(part-1)*ARCHIVE_CSV_ROW_LIMIT));
}
function archivePartExported(job,key,part){
  const exported=job?.exported?.[key];
  return Array.isArray(exported)?exported.map(Number).includes(part):exported===true;
}

function drawArchive(){
  const canPurge=hasPermission('archive.purge');
  const active=archiveActiveJob;
  const fileKeys=(active?.datasets||[]).flatMap(dataset=>dataset==='sales'?['sales','sale_items']:[dataset])
    .flatMap(key=>Array.from({length:archivePartCount(key,active?.counts||{})},(_,index)=>({key,part:index+1,total:archivePartCount(key,active?.counts||{})})));
  const exportNames={sales:'Sales transactions CSV',sale_items:'Sales line items CSV',activity:'Activity log CSV',attendance:'Attendance CSV',security:'Failed-login history CSV'};
  const statusText={prepared:'Export required',ready_to_purge:'Ready to purge',purging:'Purge in progress',purged:'Purged'};
  $('#content').innerHTML=`
    <div class="card">
      <h3>Historical Data Archive</h3>
      <div class="msub">Create exact CSV snapshots for selected historical rows. Large datasets are split into CSV parts of at most 100,000 data rows each for Excel compatibility. Deletion is blocked until each part is downloaded and you confirm the displayed record counts. InnoDB may retain allocated disk space after rows are deleted.</div>
      <div class="toolrow">
        <div class="field" style="flex:0 1 190px;margin:0"><label>From</label><input id="archiveFrom" type="date" value="${esc(archiveFrom)}"></div>
        <div class="field" style="flex:0 1 190px;margin:0"><label>Through</label><input id="archiveUntil" type="date" value="${esc(archiveUntil)}"></div>
        <button class="btn btn-ghost btn-sm" onclick="previewArchive()">Refresh counts</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin:14px 0">
        ${ARCHIVE_DATASETS.map(dataset=>`<label class="card" style="margin:0;padding:12px;display:flex;gap:9px;align-items:flex-start"><input type="checkbox" class="archive-dataset" value="${dataset.key}" ${archiveSelected.has(dataset.key)?'checked':''}><span><b>${dataset.label}</b><small style="display:block;color:var(--mut2);margin-top:4px">${dataset.detail}<br>Current count: ${Number(archiveCounts[dataset.key==='sales'?'sales':dataset.key])||0}${dataset.key==='sales'?` sales · ${Number(archiveCounts.sale_items)||0} lines`:''}</small></span></label>`).join('')}
      </div>
      <div class="toolrow"><div class="spacer"></div><button class="btn" onclick="createArchiveJob()">Prepare CSV export</button></div>
    </div>
    ${active?`<div class="card"><h3>Active archive job <span class="pill ${active.status==='purged'?'ok':active.status==='purging'?'warn':'info'}">${statusText[active.status]||esc(active.status)}</span></h3>
      <div class="msub">Job ${esc(active.job_id||active.id)} · ${esc(active.date_from)} through ${esc(active.date_until)}. Each CSV contains the fixed records selected when this job was created.</div>
      <div class="tbl-wrap tbl-compact"><table><tr><th>Dataset</th><th>Rows</th><th>Exported</th><th></th></tr>
        ${fileKeys.map(file=>`<tr><td>${exportNames[file.key]} · Part ${file.part}/${file.total}</td><td class="num">${archivePartRows(file.key,file.part,active.counts)}</td><td>${archivePartExported(active,file.key,file.part)?'<span class="pill ok">Requested</span>':'<span class="pill warn">Not yet requested</span>'}</td><td><button class="btn btn-ghost btn-sm" onclick="downloadArchiveCsv('${file.key}',${file.part})" ${active.status==='purged'||active.status==='purging'?'disabled':''}>Download CSV</button></td></tr>`).join('')}
      </table></div>
      ${canPurge&&['prepared','ready_to_purge'].includes(active.status)?`<label style="display:flex;align-items:flex-start;gap:8px;margin:12px 0"><input id="archiveAck" type="checkbox"><span>I downloaded and verified every listed CSV and confirm the exact counts above before deletion.</span></label><div class="toolrow"><div class="spacer"></div><button class="btn btn-ghost" onclick="acknowledgeArchive()">Confirm exports and counts</button>${active.status==='ready_to_purge'?'<button class="btn btn-danger" onclick="purgeArchiveBatch()">Delete next safe batch</button>':''}</div>`:''}
      ${active.status==='purging'?'<div class="msub">Deletion is resumable. Continue with the next batch; parent sales are deleted only after their line items.</div><button class="btn btn-danger btn-sm" onclick="purgeArchiveBatch()">Continue deleting next batch</button>':''}
    </div>`:''}
    <div class="card"><h3>Recent archive jobs</h3><div class="tbl-wrap tbl-compact"><table><tr><th>Created</th><th>Dates</th><th>Datasets</th><th>Status</th><th></th></tr>
      ${archiveJobs.length?archiveJobs.map(job=>`<tr><td>${esc(job.created_at)}</td><td>${esc(job.date_from)} – ${esc(job.date_until)}</td><td>${esc(job.datasets.map(key=>ARCHIVE_DATASETS.find(item=>item.key===key)?.label||key).join(', '))}</td><td><span class="pill ${job.status==='purged'?'ok':job.status==='purging'?'warn':'info'}">${esc(statusText[job.status]||job.status)}</span></td><td>${['prepared','ready_to_purge','purging'].includes(job.status)?`<button class="btn btn-ghost btn-sm" onclick="resumeArchiveJob('${esc(job.id)}')">Resume</button>`:''}</td></tr>`).join(''):'<tr><td colspan="5" class="card-empty">No archive jobs yet</td></tr>'}
    </table></div></div>`;
  document.querySelectorAll('.archive-dataset').forEach(input=>input.addEventListener('change',()=>{
    archiveSelected=new Set([...document.querySelectorAll('.archive-dataset:checked')].map(item=>item.value));
  }));
}

async function previewArchive(){
  const from=$('#archiveFrom')?.value||'',until=$('#archiveUntil')?.value||'';
  if(!from||!until||from>until)return toast('Choose a valid date range');
  archiveFrom=from;archiveUntil=until;
  await renderArchive();
}

async function createArchiveJob(){
  if(!requireAccess('archive.export'))return;
  archiveFrom=$('#archiveFrom')?.value||archiveFrom;archiveUntil=$('#archiveUntil')?.value||archiveUntil;
  archiveSelected=new Set([...document.querySelectorAll('.archive-dataset:checked')].map(item=>item.value));
  if(!archiveSelected.size)return toast('Select at least one dataset');
  try{
    const data=await archiveJson('archive-create',{method:'POST',body:JSON.stringify({from:archiveFrom,until:archiveUntil,datasets:[...archiveSelected]})});
    archiveActiveJob={job_id:data.job_id,date_from:data.date_from,date_until:data.date_until,datasets:data.datasets,counts:data.counts,exported:{},status:'prepared'};
    toast('Archive export prepared');await renderArchive();
  }catch(error){toast(error.message||'Cannot prepare archive export')}
}

async function downloadArchiveCsv(dataset,part){
  if(!requireAccess('archive.export'))return;
  const job=archiveActiveJob;if(!job)return toast('Select an archive job first');
  try{
    const response=await apiFetch('archive-export&'+new URLSearchParams({job_id:job.job_id||job.id,dataset,part:String(part)}).toString());
    if(!response.ok){
      const error=await response.json();throw new Error(error.error||'Cannot download CSV');
    }
    const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=`archive-${job.job_id||job.id}-${dataset}-part-${part}.csv`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    job.exported=job.exported||{};job.exported[dataset]=Array.isArray(job.exported[dataset])?job.exported[dataset]:[];
    if(!job.exported[dataset].map(Number).includes(part))job.exported[dataset].push(part);
    toast('CSV download started');drawArchive();
  }catch(error){toast(error.message||'Cannot download CSV')}
}

async function acknowledgeArchive(){
  if(!requireAccess('archive.purge'))return;
  const job=archiveActiveJob;if(!job)return toast('Select an archive job first');
  if(!$('#archiveAck')?.checked)return toast('Confirm that you downloaded and checked every CSV');
  try{
    await archiveJson('archive-export-ack',{method:'POST',body:JSON.stringify({job_id:job.job_id||job.id,counts:job.counts,acknowledged:true})});
    job.status='ready_to_purge';toast('Exports and counts confirmed');drawArchive();
  }catch(error){toast(error.message||'Cannot confirm archive exports')}
}

async function purgeArchiveBatch(){
  if(!requireAccess('archive.purge'))return;
  const job=archiveActiveJob;if(!job)return toast('Select an archive job first');
  try{
    const data=await archiveJson('archive-purge',{method:'POST',body:JSON.stringify({job_id:job.job_id||job.id})});
    job.status=data.status;
    toast(data.done?'Archive purge complete':`${data.deleted} records deleted; continue to resume`);
    await renderArchive();
    if(data.status==='purging')resumeArchiveJob(job.job_id||job.id);
  }catch(error){toast(error.message||'Cannot purge archive records')}
}

function resumeArchiveJob(id){
  const job=archiveJobs.find(item=>item.id===id);
  if(!job)return toast('Archive job not found');
  archiveActiveJob=job;
  archiveActiveJob.job_id=job.id;
  archiveFrom=job.date_from;archiveUntil=job.date_until;
  archiveSelected=new Set(job.datasets||[]);
  drawArchive();
}
