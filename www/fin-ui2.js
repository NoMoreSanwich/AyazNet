/* AyazNet finance screens, part 2: company bills, business expenses, salaries, personal spending, cash accounts. */
let pcat=0,pdate='',expCat='all';
const customCats=sc=>S.fin.filter(x=>x.kind==='cat'&&x.scope===sc);
const bizCatNames=()=>[...BIZ_CATS,...customCats('biz').map(c=>c.name)];
const persCats=()=>[...PERS_CATS.map(c=>({name:c[0],grp:c[1]})),...customCats('pers').map(c=>({name:c.name,grp:c.grp||'personal'}))];
const jq=t=>esc(t).replace(/&#39;/g,'').replace(/\\/g,'');
const delFin=(id,label)=>ask('Delete '+label+'?',()=>{del('fin',id);draw()});
const fld=(id,l,v,t,x)=>`<label>${l}<input id="${id}" type="${t||'text'}" value="${esc(v==null?'':v)}" ${x||''}></label>`;
const sel=(id,l,opts,v)=>`<label>${l}<select id="${id}">${opts.map(o=>{const a=Array.isArray(o)?o:[o,o];return`<option value="${esc(a[0])}"${a[0]===v?' selected':''}>${esc(a[1])}</option>`}).join('')}</select></label>`;
const finRows=(kinds,r)=>S.fin.filter(x=>kinds.includes(x.kind)&&x.date>=r.from&&x.date<=r.to).sort((a,b)=>(b.date+b.ts).toString().localeCompare((a.date+a.ts).toString()));

/* ---------- company payments ---------- */
function fCo(){
  const rows=FIN.companyMonths(S),unpaid=FIN.companyUnpaid(S);
  const card=r=>`<div class="card"><div class="cardh"><b>${nm(r.month)}</b>${pill(r.status)}</div>`
   +`<div class="mini"><div><small>Bill</small>${money(r.due)}</div><div><small>Paid</small>${money(r.paid)}</div><div><small>Remaining</small>${money(r.rem)}</div></div>`
   +r.pays.sort((a,b)=>b.date.localeCompare(a.date)).map(p=>`<div class="row"><div class="gr"><b>${money(p.amt)}</b><small>${fdate(p.date)} · ${esc(p.method)}${p.ref?' · Ref '+esc(p.ref):''}</small>${p.note?`<small>${esc(p.note)}</small>`:''}</div><button class="b s g" onclick="coPayForm('${p.month}','${p.id}')">Edit</button><button class="b s d" onclick="delFin('${p.id}','this payment')">Delete</button></div>`).join('')
   +r.legacy.map(o=>`<div class="row"><div class="gr"><b>${money(o.amt)}</b> <span class="tag leg">From Money out</span><small>${fdate(o.date)}${o.note?' · '+esc(o.note):''}</small></div></div>`).join('')
   +`<div class="r" style="margin-top:10px"><button class="b s g" onclick="coBillForm('${r.month}')">${r.due?'Edit bill':'Set bill'}</button><button class="b s" onclick="coPayForm('${r.month}')">Add payment</button></div></div>`;
  return `<div class="kpis"><div class="kpi out hero"><small>Unpaid company bills</small><b>${money(unpaid)}</b></div><div class="kpi in"><small>Paid to company, all time</small><b>${money(sum(rows,r=>r.paid))}</b></div></div>`
   +`<div class="qa"><button class="b" onclick="coPayForm('${month}')">+ Payment to company</button><button class="b g" onclick="coBillForm('${month}')">+ Monthly bill</button></div>`
   +(rows.length?rows.map(card).join(''):'<div class="card"><b>No company bills yet</b><p class="mu">Add the monthly bill from your internet company, then record each payment against it. You can pay one bill in several parts.</p></div>');
}
function coBillForm(m){
  const b=S.fin.find(x=>x.id==='cb_'+m);
  modal(`<h3>${b?'Edit':'Add'} company bill</h3>${fld('cb1','Billing month',m,'month')}${fld('cb2','Total amount due',b?b.due:'','number','inputmode="decimal"')}${fld('cb3','Notes (optional)',b?b.note:'')}<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveCoBill()">Save</button></div>`);
}
function saveCoBill(){
  const m=$('#cb1').value,due=$('#cb2').value;
  if(!m){toast('Choose the billing month');return}if(!okAmt(due))return;
  finSave({id:'cb_'+m,kind:'company_bill',month:m,due:Number(due),note:$('#cb3').value.trim()});closeM();month=m;draw();
}
function coPayForm(m,id){
  const p=id?S.fin.find(x=>x.id===id):null,bill=S.fin.find(x=>x.id==='cb_'+(p?p.month:m)),paid=FIN.companyMonths(S).find(r=>r.month===(p?p.month:m));
  modal(`<h3>${p?'Edit':'Add'} payment to company</h3>${bill?`<p class="mu" style="margin:-4px 0 6px">Bill ${money(bill.due)} · paid ${money(paid?paid.paid:0)} · remaining ${money(paid?paid.rem:bill.due)}</p>`:''}`
   +fld('cp1','Billing month',p?p.month:m,'month')+fld('cp2','Amount paid',p?p.amt:(paid&&paid.rem?paid.rem:''),'number','inputmode="decimal"')+fld('cp3','Payment date',p?p.date:today(),'date')
   +sel('cp4','Payment method',METHODS,p?p.method:'Bank transfer')+fld('cp5','Transaction reference',p?p.ref:'')+fld('cp6','Notes (optional)',p?p.note:'')
   +`<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveCoPay('${id||''}')">Save</button></div>`);
}
function saveCoPay(id){
  const m=$('#cp1').value,amt=$('#cp2').value,d=$('#cp3').value,ref=$('#cp5').value.trim();
  if(!m){toast('Choose the billing month');return}if(!okAmt(amt)||!okDate(d))return;
  if(ref&&S.fin.some(x=>x.kind==='company_pay'&&x.month===m&&x.ref===ref&&x.id!==id)){toast('This reference is already recorded for '+nm(m));return}
  if(!id&&!once('cp|'+m+'|'+amt+'|'+d+'|'+ref))return;
  finSave({id:id||undefined,kind:'company_pay',month:m,amt:Number(amt),date:d,method:$('#cp4').value,ref,note:$('#cp6').value.trim()});closeM();draw();toast('Payment saved');
}

/* ---------- business expenses ---------- */
let attData=null;
function readAtt(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const sc=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*sc));c.height=Math.max(1,Math.round(im.height*sc));c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.6))};im.onerror=()=>rej(new Error('That file is not a picture'));im.src=r.result};r.onerror=rej;r.readAsDataURL(file)})}
async function pickAtt(inp){
  const f=inp.files&&inp.files[0];if(!f)return;
  try{const d=await readAtt(f);if(d.length>600000){toast('Picture is too big. Use a smaller photo');return}attData=d;$('#ep').innerHTML=`<img class="att" src="${d}" alt="Attachment"> <button class="b s d" type="button" onclick="attData=null;$('#ep').innerHTML=''">Remove</button>`}
  catch(e){toast(e.message||'Could not read that file')}
}
function showAtt(id){const x=S.fin.find(y=>y.id===id);if(x&&x.att)modal(`<img class="attbig" src="${x.att}" alt="Attachment"><div class="r"><button class="b g" onclick="closeM()">Close</button></div>`)}
function fExp(){
  const r=rangeOf(),E=FIN.flows(S);
  let L=S.fin.filter(x=>x.kind==='expense'&&x.scope==='biz'&&x.date>=r.from&&x.date<=r.to).map(x=>({x,legacy:false,cat:x.cat,date:x.date,amt:x.amt,title:x.title,cls:x.cls||'bizexp'}));
  S.out.filter(o=>FIN.legacyClass(o)==='bizexp'&&o.date>=r.from&&o.date<=r.to).forEach(o=>L.push({x:o,legacy:true,cat:o.cat,date:o.date,amt:o.amt,title:o.note||o.cat,cls:'bizexp'}));
  const cats=[...new Set(L.map(o=>o.cat))];window.ctab=cats;const total=sum(L.filter(o=>o.cls==='bizexp'),o=>o.amt);
  if(expCat!=='all'&&!cats.includes(expCat))expCat='all';
  L=L.filter(o=>expCat==='all'||o.cat===expCat).sort((a,b)=>b.date.localeCompare(a.date));
  const ct=FIN.catTotals(E,r.from,r.to,['bizexp']);
  return periodBar()
   +`<div class="kpis"><div class="kpi out hero"><small>Business expenses</small><b>${money(total)}</b></div><div class="kpi"><small>Entries</small><b style="font-size:20px">${L.length}</b></div></div>`
   +`<div class="qa"><button class="b" onclick="expForm()">+ Expense</button><button class="b g" onclick="catMgr('biz')">Categories</button></div>`
   +(cats.length?`<div class="scrollx"><button class="chip ${expCat==='all'?'on':''}" onclick="expCat='all';draw()">All</button>${cats.map((c,i)=>`<button class="chip ${expCat===c?'on':''}" onclick="expCat=ctab[${i}];draw()">${esc(c)}</button>`).join('')}</div>`:'')
   +(ct.length?`<div class="card"><div class="cardh"><b>By category</b></div>${hbars(ct)}</div>`:'')
   +`<div class="card">${L.map(o=>`<div class="row"><div class="gr"><b>${esc(o.title||o.cat)}</b>${o.legacy?' <span class="tag leg">Money out</span>':''}${o.cls!=='bizexp'?` <span class="tag leg">counted as ${o.cls==='company'?'company payment':'salary'}</span>`:''}<small>${esc(o.cat)} · ${fdate(o.date)}${o.legacy?'':' · '+esc(o.x.method)}</small>${!o.legacy&&o.x.note?`<small>${esc(o.x.note)}</small>`:''}</div>${!o.legacy&&o.x.att?`<img class="att" src="${o.x.att}" alt="Attachment" onclick="showAtt('${o.x.id}')">`:''}<b class="num" style="color:var(--out)">${money(o.amt)}</b>${o.legacy?'':`<button class="b s g" onclick="expForm('${o.x.id}')">Edit</button><button class="b s d" onclick="delFin('${o.x.id}','${jq(o.title||o.cat)}')">Delete</button>`}</div>`).join('')||'<p class="mu">No business expenses in this period.</p>'}</div>`
;
}
function expForm(id){
  const e=id?S.fin.find(x=>x.id===id):null;attData=e&&e.att?e.att:null;
  modal(`<h3>${e?'Edit':'Add'} business expense</h3>${fld('e1','Expense title',e?e.title:'')}${sel('e2','Category',bizCatNames(),e?e.cat:'Miscellaneous')}${fld('e3','Amount',e?e.amt:'','number','inputmode="decimal"')}${fld('e4','Date',e?e.date:today(),'date')}${sel('e5','Payment method',METHODS,e?e.method:'Cash')}${fld('e6','Description (optional)',e?e.note:'')}`
   +`<label>Receipt picture (optional)<input id="e7" type="file" accept="image/*" onchange="pickAtt(this)"></label><div id="ep">${attData?`<img class="att" src="${attData}" alt="Attachment"> <button class="b s d" type="button" onclick="attData=null;$('#ep').innerHTML=''">Remove</button>`:''}</div>`
   +`<p class="hint" id="eh"></p><div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveExp('${id||''}')">Save</button></div>`);
}
function saveExp(id){
  const t=$('#e1').value.trim(),cat=$('#e2').value,amt=$('#e3').value,d=$('#e4').value;
  if(!t){toast('Enter a title');return}if(!okAmt(amt)||!okDate(d))return;
  if(!id&&!once('ex|'+t+'|'+amt+'|'+d))return;
  const o={id:id||undefined,kind:'expense',scope:'biz',title:t,cat,amt:Number(amt),date:d,method:$('#e5').value,note:$('#e6').value.trim(),att:attData||''};
  const cl=BIZ_CLS[cat];if(cl)o.cls=cl;else o.cls='';
  finSave(o);closeM();draw();toast(cl==='company'?'Saved. Counted as a company payment':cl==='salary'?'Saved. Counted under salaries':'Expense saved');
}
function catMgr(sc){
  const L=customCats(sc),defs=sc==='biz'?BIZ_CATS:sc==='out'?[...FIN.OUT_BIZ,...FIN.OUT_PERS]:PERS_CATS.map(c=>c[0]);
  modal(`<h3>${sc==='biz'?'Business':sc==='out'?'Money out':'Personal'} categories</h3><p class="small">Built in: ${defs.map(esc).join(', ')}</p>`
   +`<div class="card">${L.map(c=>`<div class="row"><div class="gr"><b>${esc(c.name)}</b>${sc==='pers'?`<small>${c.grp==='house'?'Household':'Personal'}</small>`:sc==='out'?`<small>${(c.grp==='pers'||(c.grp!=='biz'&&c.acct==='pers'))?'Personal & household':'Business'}</small>`:''}</div><button class="b s g" onclick="catEdit('${c.id}')">Rename</button><button class="b s d" onclick="catDel('${c.id}')">Delete</button></div>`).join('')||'<p class="mu">No custom categories yet.</p>'}</div>`
   +`<label>New category<input id="nc1" placeholder="For example Rent"></label>${sc==='pers'?sel('nc2','Counts as',[['house','Household'],['personal','Personal']],'personal'):sc==='out'?sel('nc2','Type',[['biz','Business expense'],['pers','Personal & household expense']],'biz'):''}<div class="r"><button class="b g" onclick="closeM()">Close</button><button class="b" onclick="catAdd('${sc}')">Add category</button></div>`);
}
function catAdd(sc){
  const n=$('#nc1').value.trim();if(!n){toast('Enter a category name');return}
  const all=sc==='biz'?bizCatNames():sc==='out'?[...FIN.OUT_BIZ,...FIN.OUT_PERS].concat(customCats('out').map(c=>c.name)):persCats().map(c=>c.name);
  if(all.some(x=>x.toLowerCase()===n.toLowerCase())){toast('That category already exists');return}
  finSave({kind:'cat',scope:sc,name:n,grp:(sc==='pers'||sc==='out')?$('#nc2').value:''});catMgr(sc);
}
function catEdit(id){
  const c=S.fin.find(x=>x.id===id);
  modal(`<h3>Rename category</h3>${fld('nc1','Name',c.name)}<p class="small">Entries already saved with the old name are moved to the new name.</p><div class="r"><button class="b g" onclick="catMgr('${c.scope}')">Back</button><button class="b" onclick="catRename('${id}')">Save</button></div>`);
}
async function catRename(id){
  const c=S.fin.find(x=>x.id===id),n=$('#nc1').value.trim();if(!n)return;
  const all=(c.scope==='biz'?bizCatNames():c.scope==='out'?[...FIN.OUT_BIZ,...FIN.OUT_PERS].concat(customCats('out').map(x=>x.name)):persCats().map(x=>x.name));
  if(n.toLowerCase()!==c.name.toLowerCase()&&all.some(x=>x.toLowerCase()===n.toLowerCase())){toast('That category already exists');return}
  const old=c.name,isOut=c.scope==='out',moved=isOut?S.out.filter(x=>x.cat===old).map(x=>Object.assign({},x,{cat:n,up:Date.now()})):S.fin.filter(x=>x.kind==='expense'&&x.scope===c.scope&&x.cat===old).map(x=>Object.assign({},x,{cat:n,up:Date.now()}));
  finSave({id,kind:'cat',scope:c.scope,name:n,grp:c.grp});await bulkPut(isOut?'out':'fin',moved);draw();catMgr(c.scope);
}
function catDel(id){const c=S.fin.find(x=>x.id===id),used=c.scope==='out'?S.out.filter(x=>x.cat===c.name).length:S.fin.filter(x=>x.kind==='expense'&&x.scope===c.scope&&x.cat===c.name).length;
  ask('Delete category '+c.name+'?'+(used?' '+used+' saved entries keep this name.':''),()=>{del('fin',id);draw();catMgr(c.scope)})}

/* ---------- salaries ---------- */
function fSal(){
  const emps=FIN.finOf(S,'employee'),rows=emps.map(e=>({e,x:FIN.salaryRow(S,e,month)})).filter(o=>o.x.active||o.x.paid>0);
  const vis=rows.filter(o=>dflt==='all'||o.x.status===dflt).sort((a,b)=>a.e.name.localeCompare(b.e.name));
  return monthNav()
   +`<div class="kpis"><div class="kpi"><small>Salaries due</small><b>${money(sum(rows,o=>o.x.due))}</b></div><div class="kpi in"><small>Paid</small><b>${money(sum(rows,o=>o.x.paid))}</b><div class="dl">${money(sum(rows,o=>o.x.adv))} advances</div></div><div class="kpi out hero"><small>Remaining</small><b>${money(sum(rows,o=>o.x.rem))}</b></div></div>`
   +`<div class="qa"><button class="b" onclick="empForm()">+ Employee</button></div>`
   +`<div class="scrollx">${[['all','All'],['pending','Pending'],['partial','Partial'],['paid','Paid']].map(f=>`<button class="chip ${dflt===f[0]?'on':''}" onclick="dflt='${f[0]}';draw()">${f[1]}</button>`).join('')}</div>`
   +`<div class="card">${vis.map(({e,x})=>`<div class="row" style="align-items:flex-start"><div class="gr"><b>${esc(e.name)}</b> ${pill(x.status)}<small>${esc(e.designation||'')} · ${money(e.salary)} per month</small><small>Paid ${money(x.paid)}${x.adv?' (advance '+money(x.adv)+')':''} · Remaining ${money(x.rem)}${x.balance<0?' · Advance to recover '+money(-x.balance):x.balance>x.rem?' · Earlier months unpaid '+money(x.balance-x.rem):''}</small></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="b s" onclick="salPay('${e.id}','salary')">Pay</button><button class="b s g" onclick="salPay('${e.id}','advance')">Advance</button><button class="b s g" onclick="salHist('${e.id}')">History</button><button class="b s g" onclick="empForm('${e.id}')">Edit</button></div></div>`).join('')||`<p class="mu">${emps.length?'No employees match.':'No employees yet. Add your technicians and staff to track their salaries.'}</p>`}</div>`
   +`<p class="hint">Each month a salary becomes due automatically for every employee. Advances reduce what is still owed and roll into later months if they are larger than the salary.</p>`;
}
function empForm(id){
  const e=id?S.fin.find(x=>x.id===id):null;
  modal(`<h3>${e?'Edit':'Add'} employee</h3>${fld('m1','Employee name',e?e.name:'')}${fld('m2','Job designation',e?e.designation:'')}${fld('m3','Monthly salary',e?e.salary:'','number','inputmode="decimal"')}${fld('m4','Salary starts from',e?e.start:month,'month')}${fld('m5','Last month of work (leave empty if still working)',e?e.endMonth:'','month')}`
   +`<div class="r">${e?`<button class="b d" onclick="delEmp('${id}')">Delete</button>`:''}<button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveEmp('${id||''}')">Save</button></div>`);
}
function saveEmp(id){
  const n=$('#m1').value.trim(),s=$('#m3').value;
  if(!n){toast('Enter the employee name');return}if(!okAmt(s))return;
  if(!id&&!once('emp|'+n+'|'+s))return;
  finSave({id:id||undefined,kind:'employee',name:n,designation:$('#m2').value.trim(),salary:Number(s),start:$('#m4').value||month,endMonth:$('#m5').value||''});closeM();draw();
}
function delEmp(id){
  const e=S.fin.find(x=>x.id===id),n=S.fin.filter(x=>x.kind==='salary_pay'&&x.empId===id).length;
  if(n){toast('This employee has salary payments. Set a last month of work instead of deleting');return}
  ask('Delete '+e.name+'?',()=>{del('fin',id);draw()});
}
function salPay(eid,type){
  const e=S.fin.find(x=>x.id===eid),x=FIN.salaryRow(S,e,month);
  modal(`<h3>${type==='advance'?'Salary advance':'Pay salary'}: ${esc(e.name)}</h3><p class="mu" style="margin:-4px 0 6px">${nm(month)} · salary ${money(x.due)} · paid ${money(x.paid)} · remaining ${money(x.rem)}</p>`
   +fld('s1','Amount',type==='advance'?'':(x.rem||''),'number','inputmode="decimal"')+fld('s2','Payment date',today(),'date')+sel('s3','Payment method',METHODS,'Cash')+fld('s4','Notes (optional)','')
   +`<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveSal('${eid}','${type}')">Save</button></div>`);
}
function saveSal(eid,type){
  const e=S.fin.find(x=>x.id===eid),amt=$('#s1').value,d=$('#s2').value;
  if(!okAmt(amt)||!okDate(d))return;
  if(!once('sal|'+eid+'|'+month+'|'+type+'|'+amt+'|'+d))return;
  finSave({kind:'salary_pay',empId:eid,empName:e.name,month,type,amt:Number(amt),date:d,method:$('#s3').value,note:$('#s4').value.trim()});closeM();draw();toast(type==='advance'?'Advance saved':'Salary payment saved');
}
function salHist(eid){
  const e=S.fin.find(x=>x.id===eid),L=S.fin.filter(x=>x.kind==='salary_pay'&&x.empId===eid).sort((a,b)=>b.date.localeCompare(a.date));
  modal(`<h3>${esc(e.name)}</h3><div class="card" style="max-height:55vh;overflow:auto">${L.map(p=>`<div class="row"><div class="gr"><b>${money(p.amt)}</b> <span class="tag leg">${p.type==='advance'?'Advance':'Salary'}</span><small>For ${nm(p.month)} · paid ${fdate(p.date)} · ${esc(p.method)}</small>${p.note?`<small>${esc(p.note)}</small>`:''}</div><button class="b s d" onclick="closeM();delFin('${p.id}','this payment')">Delete</button></div>`).join('')||'<p class="mu">No payments yet.</p>'}</div><div class="r"><button class="b g" onclick="closeM()">Close</button></div>`);
}

/* ---------- personal and household ---------- */
function fPers(){
  const r=rangeOf(),E=FIN.flows(S),st=FIN.personalStats(E,today(),r.from,r.to),cats=persCats();
  if(pcat>=cats.length)pcat=0;
  if(!pdate)pdate=today();
  const L=finRows(['expense'],r).filter(x=>x.scope==='pers'),days={};L.forEach(x=>(days[x.date]=days[x.date]||[]).push(x));
  return periodBar()
   +`<div class="card qe"><div class="cardh"><b>Add spending</b></div><div class="two"><label style="margin:0">What for<input id="pq1" placeholder="Milk, petrol, lunch..." autocomplete="off"></label><label style="margin:0">Amount<input id="pq2" type="number" inputmode="decimal" onkeydown="if(event.key==='Enter')pQuickSave()"></label></div>`
   +`<div class="catrow" id="pcr">${cats.map((c,i)=>`<button type="button" class="chip ${i===pcat?'on':''}" onclick="pQuickCat(${i})">${esc(c.name)}</button>`).join('')}</div>`
   +`<div class="two"><label style="margin:0">Date<input id="pq3" type="date" value="${pdate}" onchange="pdate=this.value"></label><label style="margin:0">Paid by<select id="pq4">${methodOpts('Cash')}</select></label></div><label>Notes (optional)<input id="pq5"></label>`
   +`<div class="r"><button class="b g" onclick="catMgr('pers')">Categories</button><button class="b" onclick="pQuickSave()">Add</button></div></div>`
   +`<div class="kpis"><div class="kpi hero"><small>Today</small><b>${money(st.today)}</b></div><div class="kpi"><small>This week</small><b>${money(st.week)}</b></div><div class="kpi"><small>${FP.mode==='month'?'This month':'This period'}</small><b>${money(st.period)}</b></div><div class="kpi"><small>Average per day</small><b>${money(Math.round(st.avgDaily))}</b>${st.high?`<div class="dl">Highest: ${fdate(st.high.date)} ${money(st.high.amt)}</div>`:''}</div></div>`
   +`<div class="card"><div class="cardh"><b>By category</b></div>${hbars(st.cats,'No household or personal spending in this period.')}</div>`
   +Object.keys(days).sort().reverse().map(d=>`<div class="day-h"><span>${fdate(d)}</span><span>${money(sum(days[d],x=>x.amt))}</span></div><div class="card" style="margin-top:4px">${days[d].map(x=>`<div class="row"><div class="gr"><b>${esc(x.title)}</b> <span class="tag leg">${x.grp==='house'?'Household':'Personal'}</span><small>${esc(x.cat)} · ${esc(x.method)}${x.note?' · '+esc(x.note):''}</small></div><b class="num" style="color:var(--out)">${money(x.amt)}</b><button class="b s g" onclick="persForm('${x.id}')">Edit</button><button class="b s d" onclick="delFin('${x.id}','${jq(x.title)}')">Delete</button></div>`).join('')}</div>`).join('');
}
function pQuickCat(i){pcat=i;document.querySelectorAll('#pcr .chip').forEach((b,j)=>b.classList.toggle('on',j===i))}
function pQuickSave(){
  const cats=persCats(),c=cats[pcat],t=$('#pq1').value.trim()||c.name,amt=$('#pq2').value,d=$('#pq3').value;
  if(!okAmt(amt)||!okDate(d))return;
  if(!once('pe|'+t+'|'+amt+'|'+d+'|'+c.name))return;
  finSave({kind:'expense',scope:'pers',title:t,cat:c.name,grp:c.grp,amt:Number(amt),date:d,method:$('#pq4').value,note:$('#pq5').value.trim()});
  pdate=d;draw();toast('Added '+money(Number(amt)));setTimeout(()=>{const i=$('#pq1');if(i)i.focus()},50);
}
function persForm(id){
  const x=S.fin.find(y=>y.id===id),cats=persCats();
  modal(`<h3>Edit spending</h3>${fld('pe1','What for',x.title)}${fld('pe2','Amount',x.amt,'number','inputmode="decimal"')}${sel('pe3','Category',cats.map(c=>c.name),x.cat)}${fld('pe4','Date',x.date,'date')}${sel('pe5','Paid by',METHODS,x.method)}${fld('pe6','Notes (optional)',x.note)}<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="savePers('${id}')">Save</button></div>`);
}
function savePers(id){
  const amt=$('#pe2').value,d=$('#pe4').value,cn=$('#pe3').value,c=persCats().find(x=>x.name===cn)||{grp:'personal'};
  if(!okAmt(amt)||!okDate(d))return;
  finSave({id,kind:'expense',scope:'pers',title:$('#pe1').value.trim()||cn,cat:cn,grp:c.grp,amt:Number(amt),date:d,method:$('#pe5').value,note:$('#pe6').value.trim()});closeM();draw();
}

/* ---------- cash: ONE account (AyazNet Business Account), loans, other income ---------- */
function fCash(){
  const r=rangeOf(),E=FIN.flows(S),af=FIN.accountFlow(S,E,r.from,r.to),meth=FIN.byMethod(E,r.from,r.to),lb=FIN.loanBalances(S);
  const L=finRows(['loan','income'],r),rv=FIN.reviewList(S);
  const lbl=x=>x.kind==='income'?'Other income: '+x.src:({borrowed:'Money borrowed from',lent:'Money lent to',repay_paid:'Loan repaid to',repay_received:'Loan repaid by'})[x.dir]+' '+x.party;
  const sign=x=>(x.kind==='income'||x.dir==='borrowed'||x.dir==='repay_received')?'+':'−';
  const open=FIN.openingOf(S),has=S.set.accDate||(S.set.accOpen!==undefined&&S.set.accOpen!=='')||num0(S.set.accBiz)||num0(S.set.accPers);
  return periodBar()
   +`<div class="kpis"><div class="kpi hero"><small>AyazNet Business Account</small><b>${money(af.close)}</b><div class="dl">In ${money(af.in)} · Out ${money(af.out)}</div></div><div class="kpi"><small>Opening</small><b>${money(af.open)}</b><div class="dl">Balance at start of period</div></div></div>`
   +(rv.length?`<div class="note">${rv.length} older ${rv.length===1?'entry is':'entries are'} not classified as Business or Personal. They are counted in money spent and in your cash balance, not in either expense total. <button class="b s" onclick="revOpen()">Review</button></div>`:'')
   +`<div class="qa"><button class="b" onclick="loanForm()">Loan</button><button class="b g" onclick="incForm()">Other income</button></div>`
   +`<div class="card"><div class="cardh"><b>Opening balance</b><button class="b s g" onclick="accForm()">${has?'Change':'Set'}</button></div><p class="mu" style="margin:0">${S.set.accDate?money(open)+' on '+fdate(S.set.accDate)+'. One balance for the whole account.':'Not set. Cash starts from zero until you enter what you had on a starting date.'}</p></div>`
   +`<div class="two-col"><div class="card"><div class="cardh"><b>By payment method</b></div>${Object.keys(meth).map(k=>`<div class="rp-line"><span>${esc(k)}</span><span class="num small">In ${money(meth[k].in)} · Out ${money(meth[k].out)}</span></div>`).join('')||'<p class="mu">No money moved in this period.</p>'}</div>`
   +`<div class="card"><div class="cardh"><b>Loans</b></div><div class="rp-line"><span>You must repay</span><b class="num">${money(lb.payable)}</b></div><div class="rp-line"><span>Owed to you</span><b class="num">${money(lb.receivable)}</b></div><p class="small" style="margin:6px 0 0">Borrowing and lending are not income or spending. Repaying a loan you took is counted as spending.</p></div></div>`
   +`<div class="card"><div class="cardh"><b>Loans and other income</b></div>${L.map(x=>`<div class="row"><div class="gr"><b>${esc(lbl(x))}</b><small>${fdate(x.date)} · ${esc(x.method||'Cash')}${x.note?' · '+esc(x.note):''}</small></div><b class="num ${sign(x)==='+'?'ok':''}">${sign(x)}${money(x.amt)}</b><button class="b s g" onclick="${x.kind==='loan'?`loanForm('${x.id}')`:`incForm('${x.id}')`}">Edit</button><button class="b s d" onclick="delFin('${x.id}','this entry')">Delete</button></div>`).join('')||'<p class="mu">Nothing in this period.</p>'}</div>`;
}
const num0=v=>Number(v)||0;
function accForm(){
  const cur=FIN.openingOf(S);
  modal(`<h3>Opening balance</h3><p class="mu">There is one account, AyazNet Business Account. Enter the money you had in it on a starting date. Only money that moves on or after this date is added to it.</p>${fld('ac1','Opening balance',cur||0,'number','inputmode="decimal"')}${fld('ac3','Starting date',S.set.accDate||FIN.monthStart(month),'date')}<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveAcc()">Save</button></div>`);
}
function saveAcc(){
  const b=Number($('#ac1').value||0),d=$('#ac3').value;
  if(!isFinite(b)||Math.abs(b)>1e10){toast('Enter a valid amount');return}if(!okDate(d))return;
  S.set=Object.assign({},S.set,{accOpen:b,accDate:d});
  if(DB)DB.doc('settings/main').set({accOpen:b,accDate:d},{merge:true}).catch(fail);else saveLocal();
  closeM();draw();toast('Opening balance saved');
}
/* Review of older entries: nothing is changed until the owner confirms. */
function revOpen(){
  const L=FIN.reviewList(S);
  modal(`<h3>Review older entries</h3><p class="small">These were saved before expenses were split into Business and Personal. Nothing was changed automatically. Pick the right type for each one. Your cash balance does not change.</p>`
   +(L.length?`<div class="qa"><button class="b g" onclick="revAll()">Confirm all suggestions (${L.length})</button></div>`:'')
   +`<div class="card" style="max-height:48vh;overflow:auto">${L.map(x=>`<div class="row" style="flex-wrap:wrap"><div class="gr"><b>${esc(x.title||x.cat)}</b><small><span class="pill">${esc(x.cat)}</span> ${fdate(x.date)} · suggested ${x.sug==='pers'?'Personal':'Business'}</small></div><b class="num">${money(x.amt)}</b><div class="qa" style="width:100%"><button class="b s" onclick="revSet('${x.kind}','${x.id}','biz')">Business</button><button class="b s" onclick="revSet('${x.kind}','${x.id}','pers')">Personal</button>${x.kind==='fin'?`<button class="b s g" onclick="revIgn('${x.id}')">Not a real expense</button>`:''}</div></div>`).join('')||'<p class="mu">Everything is classified.</p>'}</div><div class="r"><button class="b g" onclick="closeM()">Close</button></div>`);
}
function revApply(kind,id,g){
  if(kind==='out'){const o=S.out.find(x=>x.id===id);if(!o)return;const nm=o.cat||'';put('out',Object.assign({},o,{grp:g,cls:g==='biz'?(/company/i.test(nm)?'company':'bizexp'):FIN.persCls(nm),up:Date.now()}))}
  else finSave({id,grp:g});
}
function revSet(kind,id,g){revApply(kind,id,g);draw();revOpen()}
function revIgn(id){finSave({id,rv:'ign'});draw();revOpen()}
function revAll(){FIN.reviewList(S).forEach(x=>revApply(x.kind,x.id,x.sug));draw();revOpen();toast('Classified')}
function loanForm(id){
  const x=id?S.fin.find(y=>y.id===id):null;
  modal(`<h3>Loan</h3>${sel('l1','What happened',[['borrowed','Money borrowed (I received)'],['lent','Money lent (I gave)'],['repay_paid','I repaid a loan I took'],['repay_received','Someone repaid me']],x?x.dir:'borrowed')}${fld('l2','Person or company',x?x.party:'')}${fld('l4','Amount',x?x.amt:'','number','inputmode="decimal"')}${fld('l5','Date',x?x.date:today(),'date')}${sel('l6','Method',METHODS,x?x.method:'Cash')}${fld('l7','Notes (optional)',x?x.note:'')}<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveLoan('${id||''}')">Save</button></div>`);
}
function saveLoan(id){
  const p=$('#l2').value.trim(),a=$('#l4').value,d=$('#l5').value;
  if(!p){toast('Enter the person or company');return}if(!okAmt(a)||!okDate(d))return;if(!id&&!once('ln|'+p+'|'+a+'|'+d+'|'+$('#l1').value))return;
  finSave({id:id||undefined,kind:'loan',dir:$('#l1').value,party:p,amt:Number(a),date:d,method:$('#l6').value,note:$('#l7').value.trim()});closeM();draw();toast('Saved');
}
function incForm(id){
  const x=id?S.fin.find(y=>y.id===id):null;
  modal(`<h3>Other income</h3><p class="small">Money that did not come from customer bills, for example a router sale or a refund.</p>${fld('i1','Source',x?x.src:'')}${fld('i3','Amount',x?x.amt:'','number','inputmode="decimal"')}${fld('i4','Date',x?x.date:today(),'date')}${sel('i5','Method',METHODS,x?x.method:'Cash')}${fld('i6','Notes (optional)',x?x.note:'')}<div class="r"><button class="b g" onclick="closeM()">Cancel</button><button class="b" onclick="saveInc('${id||''}')">Save</button></div>`);
}
function saveInc(id){
  const s=$('#i1').value.trim(),a=$('#i3').value,d=$('#i4').value;
  if(!s){toast('Enter the source');return}if(!okAmt(a)||!okDate(d))return;if(!id&&!once('in|'+s+'|'+a+'|'+d))return;
  finSave({id:id||undefined,kind:'income',src:s,amt:Number(a),date:d,method:$('#i5').value,note:$('#i6').value.trim()});closeM();draw();toast('Saved');
}
