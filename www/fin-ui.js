/* AyazNet finance screens, part 1: shell, dashboard, customer dues, reports, exports.
   Uses globals from the main app: S, put, del, bulkPut, toast, modal, closeM, ask, draw, money, short, esc, uid, $, today, ym, nm, pkOf, priceOf, monthNav, month. */
let fsub='dash',FP={mode:'month',anchor:'',from:'',to:''},dq='',dflt='all';
const FSUBS=[['dash','Dashboard'],['dues','Dues'],['co','Company'],['exp','Expenses'],['sal','Salaries'],['pers','Personal'],['cash','Cash'],['rep','Reports']];
const BIZ_CATS=['Internet bandwidth / company payment','Technician salaries','Staff salaries','Electricity','Fiber and cable','Equipment and hardware','Maintenance and repairs','Transportation','Office expenses','Miscellaneous'];
const BIZ_CLS={'Internet bandwidth / company payment':'company','Technician salaries':'salary','Staff salaries':'salary'};
const PERS_CATS=[['Food','house'],['Groceries','house'],['Petrol and transportation','personal'],['Family support','house'],['Maid salary','house'],['Personal shopping','personal'],['Medical expenses','personal'],['Household bills','house'],['Personal installments / EMI','personal'],['Other expenses','personal']];
const METHODS=['Cash','Bank transfer','JazzCash','EasyPaisa','Other'];
const cap=s=>s[0].toUpperCase()+s.slice(1);
const fdate=ds=>new Date(ds+'T00:00').toLocaleDateString('en',{day:'numeric',month:'short',year:'numeric'});
const pill=s=>`<span class="pill ${s}">${{paid:'Paid',partial:'Partial',unpaid:'Unpaid',pending:'Pending',inactive:'Inactive'}[s]||s}</span>`;
const rangeOf=()=>FIN.range(FP.mode,FP.anchor||today(),FP);
const rangeLabel=r=>r.mode==='day'?new Date(r.from+'T00:00').toLocaleDateString('en',{weekday:'short',day:'numeric',month:'long',year:'numeric'}):r.mode==='week'?fdate(r.from)+' – '+fdate(r.to):r.mode==='year'?r.from.slice(0,4):r.mode==='custom'?fdate(r.from)+' – '+fdate(r.to):nm(ym(r.from));
const dl=(c,p)=>{if(!p&&!c)return'<span class="dl">no change</span>';if(!p)return'<span class="dl up">new</span>';const d=Math.round((c-p)/p*100);return`<span class="dl ${d>=0?'up':'down'}">${d>=0?'▲':'▼'} ${Math.abs(d)}% vs previous</span>`};
const dlx=(c,p)=>{if(!p&&!c)return'<span class="dl">no change</span>';if(!p)return'<span class="dl down">new</span>';const d=Math.round((c-p)/p*100);return`<span class="dl ${d<=0?'up':'down'}">${d>=0?'▲':'▼'} ${Math.abs(d)}% vs previous</span>`};
const kpi=(l,v,cls,x)=>`<div class="kpi ${cls||''}"><small>${l}</small><b>${money(v)}</b>${x?'<div class="dl">'+x+'</div>':''}</div>`;
const recent=new Map();
const once=k=>{const n=Date.now(),t=recent.get(k);if(t&&n-t<8000)return false;recent.set(k,n);return true};
const finSave=o=>{const old=o.id?S.fin.find(x=>x.id===o.id):null,n=Date.now();const r=Object.assign({},old||{},o,{ts:(old&&old.ts)||n,up:n});if(!r.id)r.id=r.kind+'_'+uid();const clean=JSON.parse(JSON.stringify(r));put('fin',clean);return clean};
const okAmt=(v)=>{if(!FIN.validAmt(v)){toast('Enter an amount greater than zero');return false}return true};
const okDate=(d)=>{if(!FIN.validDate(d,today())){toast('Enter a valid date');return false}return true};
const methodOpts=(sel)=>METHODS.map(m=>`<option${m===sel?' selected':''}>${m}</option>`).join('');

function ensureTrackFrom(){
  if(!DB||S.set.trackFrom)return;
  const m=ym(today());S.set.trackFrom=m;
  DB.doc('settings/main').set({trackFrom:m},{merge:true}).catch(()=>{});
}

/* ---------- shell ---------- */
function vFin(){
  if(!FP.anchor)FP.anchor=today();
  const nav=`<div class="sub">${FSUBS.map(t=>`<button class="${fsub===t[0]?'on':''}" onclick="fsub='${t[0]}';dq='';dflt='all';draw();scrollTo(0,0)">${t[1]}</button>`).join('')}</div>`;
  return nav+({dash:fDash,dues:fDues,co:fCo,exp:fExp,sal:fSal,pers:fPers,cash:fCash,rep:fRep})[fsub]();
}
function periodBar(){
  const r=rangeOf();
  return `<div class="scrollx">${['day','week','month','year','custom'].map(m=>`<button class="chip ${FP.mode===m?'on':''}" onclick="setMode('${m}')">${cap(m)}</button>`).join('')}</div>`
   +(FP.mode==='custom'?`<div class="bar"><label style="margin:0;flex:1">From<input type="date" value="${esc(FP.from)}" onchange="FP.from=this.value;draw()"></label><label style="margin:0;flex:1">To<input type="date" value="${esc(FP.to)}" onchange="FP.to=this.value;draw()"></label></div>`
   :`<div class="mn"><button onclick="shiftP(-1)" aria-label="Previous">‹</button><b>${rangeLabel(r)}</b><button onclick="shiftP(1)" aria-label="Next">›</button></div>`);
}
function setMode(m){FP.mode=m;if(m==='custom'&&(!FP.from||!FP.to)){FP.from=FIN.monthStart(ym(today()));FP.to=today()}draw()}
function shiftP(d){FP.anchor=FIN.shiftAnchor(FP.mode,FP.anchor,d);draw()}

/* ---------- charts ---------- */
function barChart(series){
  const W=600,H=230,L=44,B=28,T=10,max=Math.max(1,...series.flatMap(s=>[s.income,s.spend]));
  const step=Math.pow(10,Math.floor(Math.log10(max))),nice=Math.ceil(max/step)*step,top=nice===max?nice:nice;
  const iw=W-L-6,gw=iw/series.length,bw=Math.min(26,gw/3);
  const y=v=>T+(H-T-B)*(1-v/top);
  let g='';
  for(let i=0;i<=4;i++){const v=top*i/4;g+=`<line x1="${L}" x2="${W-6}" y1="${y(v)}" y2="${y(v)}" stroke="var(--bd)" stroke-width="1"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${short(v)}</text>`}
  series.forEach((s,i)=>{
    const cx=L+gw*i+gw/2,lab=new Date(s.m+'-01T00:00').toLocaleString('en',{month:'short'});
    g+=`<rect x="${cx-bw-2}" y="${y(s.income)}" width="${bw}" height="${Math.max(0,H-B-y(s.income))}" rx="4" fill="var(--in)"><title>${lab} money received ${money(s.income)}</title></rect>`
     +`<rect x="${cx+2}" y="${y(s.spend)}" width="${bw}" height="${Math.max(0,H-B-y(s.spend))}" rx="4" fill="var(--y)"><title>${lab} spending ${money(s.spend)}</title></rect>`
     +`<text x="${cx}" y="${H-8}" text-anchor="middle">${lab}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money received and spending by month">${g}</svg><div class="lg"><span><i style="background:var(--in)"></i>Money received</span><span><i style="background:var(--y)"></i>Money spent</span></div>`;
}
function hbars(list,empty){
  if(!list.length)return`<p class="mu">${empty||'Nothing recorded for this period.'}</p>`;
  const mx=Math.max(...list.map(x=>x[1]),1);
  return list.map(x=>`<div class="hb"><span>${esc(x[0])}</span><span class="tr"><i style="width:${Math.max(2,x[1]/mx*100)}%"></i></span><b class="num">${money(x[1])}</b></div>`).join('');
}

/* ---------- dashboard ---------- */
function fDash(){
  const r=rangeOf(),pr=FIN.prevRange(r),E=FIN.flows(S),c=FIN.summary(E,r.from,r.to),p=FIN.summary(E,pr.from,pr.to),M=ym(r.to);
  const cust=sum(S.cu,x=>FIN.outstanding(S,x,M).total),co=FIN.companyUnpaid(S,M),sal=FIN.salariesUnpaid(S,M);
  const cash=FIN.cash(S,E,r.to),rvN=FIN.reviewList(S).length,ser=FIN.monthlySeries(E,M,6);
  const cls=[['Company payments',c.company],['Salaries',c.salary],['Other business expenses',c.bizexp],['Household',c.house],['Personal',c.personal],['Not classified yet',c.unclass],['Loan repayments',c.repay]].filter(x=>x[1]>0);
  const row=(l,a,b,inv)=>`<div class="rp-line"><span>${l}</span><span class="num">${money(a)} <span class="small">(${money(b)})</span> ${(inv?dlx:dl)(a,b).replace(' vs previous','')}</span></div>`;
  return periodBar()
   +`<div class="kpis">${kpi('Available cash balance',cash,'hero','AyazNet Business Account')}${kpi('Total money received',c.income,'in',dl(c.income,p.income))}${kpi('Total money spent',c.spend,'out',dlx(c.spend,p.spend))}${kpi('Business expenses',c.bizTotal,'out',dlx(c.bizTotal,p.bizTotal))}${kpi('Personal expenses',c.persTotal,'out',dlx(c.persTotal,p.persTotal))}${kpi('Customer outstanding',cust,'','as of '+nm(M))}</div>`
   +`<div class="card"><div class="cardh"><b>Money received and spent</b><span class="small">Last 6 months</span></div>${barChart(ser)}</div>`
   +`<div class="two-col"><div class="card"><div class="cardh"><b>Where the money went</b></div>${hbars(cls.map(x=>[x[0],x[1]]),'No spending in this period.')}</div>`
   +`<div class="card"><div class="cardh"><b>Compared with ${rangeLabel(pr)}</b></div>${row('Money received',c.income,p.income)}${row('Money spent',c.spend,p.spend,1)}${row('Left over',c.net,p.net)}</div></div>`
   +`<div class="card"><div class="cardh"><b>Still to pay</b><span class="small">as of ${nm(M)}</span></div><div class="rp-line"><span>Unpaid company bills</span><b class="num">${money(co)}</b></div><div class="rp-line"><span>Unpaid salaries</span><b class="num">${money(sal)}</b></div><div class="rp-line"><span>Owed by customers (not counted as cash)</span><b class="num">${money(cust)}</b></div></div>`
   +(rvN?`<div class="note">${rvN} older ${rvN===1?'entry is':'entries are'} not classified as Business or Personal yet (${money(c.unclass)} in this period). <button class="b s" onclick="revOpen()">Review</button></div>`:'')
   +(S.set.accDate||FIN.openingOf(S)?'':`<div class="note">Cash available starts from zero. Open <b>Cash</b> and enter your opening balance.</div>`);
}

/* ---------- customer dues ---------- */
function duesRows(){
  return filt(S.cu,dq).map(c=>({c,x:FIN.outstanding(S,c,month)}))
   .filter(o=>FIN.billable(S,o.c,month)||o.x.prev>0)
   .filter(o=>dflt==='all'||(dflt==='due'&&(o.x.status==='unpaid'||o.x.status==='partial'))||(dflt==='carry'&&o.x.prev>0)||o.x.status===dflt)
   .sort((a,b)=>b.x.total-a.x.total||a.c.name.localeCompare(b.c.name));
}
function duesList(){
  const L=duesRows();
  if(!L.length)return'<p class="mu pad">No customers to show.</p>';
  return `<div class="tr-row th-row dues-row"><div>Customer</div><div class="rt">Package</div><div class="rt">Received</div><div class="rt">Outstanding</div><div class="rt">Previous</div><div>Status</div><div></div></div>`
   +L.map(({c,x})=>`<div class="tr-row dues-row"><div class="c1"><b>${esc(c.name)}</b><div class="small">${esc(c.address||'')}</div></div>`
   +`<div class="num rt"><span class="l">Package</span>${money(x.due)}</div><div class="num rt"><span class="l">Received</span>${money(x.rec)}</div><div class="num rt" style="${x.rem>0?'color:var(--out);font-weight:700':''}"><span class="l">Outstanding</span>${money(x.rem)}</div><div class="num rt" style="${x.prev>0?'color:var(--out)':''}"><span class="l">Previous</span>${money(x.prev)}</div><div><span class="l">Status</span>${pill(x.status)}</div>`
   +`<div class="ca" style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">${x.total>0?`<button class="b s" onclick="payForm('${c.id}','${today()}','${month}')">Receive</button>`:''}<button class="b s g" onclick="custHist('${c.id}')">History</button></div></div>`).join('');
}
function fDues(){
  const rows=S.cu.map(c=>FIN.outstanding(S,c,month));
  const tf=S.set.trackFrom;
  return monthNav()
   +`<div class="kpis"><div class="kpi"><small>Packages this month</small><b>${money(sum(rows,x=>x.due))}</b></div><div class="kpi in"><small>Received this month</small><b>${money(sum(rows,x=>x.rec))}</b></div><div class="kpi out hero"><small>Total outstanding</small><b>${money(sum(rows,x=>x.total))}</b><div class="dl">${money(sum(rows,x=>x.prev))} carried forward</div></div></div>`
   +`<div class="bar"><input placeholder="Search name, address or phone" value="${esc(dq)}" oninput="dq=this.value;$('#dl').innerHTML=duesList()"></div>`
   +`<div class="scrollx">${[['all','All'],['due','Not fully paid'],['partial','Partial'],['paid','Paid'],['carry','Carried forward']].map(f=>`<button class="chip ${dflt===f[0]?'on':''}" onclick="dflt='${f[0]}';draw()">${f[1]}</button>`).join('')}</div>`
   +`<div class="card" id="dl" style="padding:6px 14px">${duesList()}</div>`
   +`<p class="hint">Outstanding is money customers still owe. It is never counted as money received. Unpaid months are carried forward starting from ${tf?nm(tf):'this month'}. To include older dues, enter a Previous balance on the customer.</p>`;
}
function custHist(cid){
  const c=S.cu.find(x=>x.id===cid);if(!c)return;
  const o=FIN.outstanding(S,c,month),ps=S.pay.filter(p=>p.cid===cid).sort((a,b)=>(b.date+b.id).localeCompare(a.date+a.id));
  modal(`<h3>${esc(c.name)}</h3><p class="mu" style="margin:-4px 0 8px">${esc(c.address||'')}</p><div class="mini"><div><small>This month</small>${money(o.rem)}</div><div><small>Previous</small>${money(o.prev)}</div><div><small>Total owed</small>${money(o.total)}</div></div>`
   +(o.months.length?`<p class="small">Unpaid earlier months: ${o.months.map(x=>nm(x.m)+' '+money(x.rem)).map(esc).join(', ')}</p>`:'')
   +(F_arrears(c)>0?`<p class="small">Previous balance still owed: ${money(F_arrears(c))}</p>`:'')
   +`<div class="card" style="max-height:48vh;overflow:auto">${ps.map(p=>`<div class="row"><div class="gr"><b>${esc(payFor(p))}</b><small>${fdate(p.date)} · ${esc(p.method)}${p.v&&p.kind!=='arrears'&&p.bal>0?' · balance '+money(p.bal):''}</small></div><b class="ok">${money(p.amt)}</b><button class="b s g" onclick="showReceipt('${p.id}')">Receipt</button><button class="b s d" onclick="delPay('${p.id}','${cid}')">Delete</button></div>`).join('')||'<p class="mu">No payments yet.</p>'}</div>`
   +`<div class="r"><button class="b g" onclick="closeM()">Close</button><button class="b" onclick="payForm('${cid}','${today()}','${month}')">Receive payment</button></div>`);
}
function delPay(id,cid){const p=S.pay.find(x=>x.id===id);if(!p)return;
  ask('Delete the payment of '+money(p.amt)+' ('+(p.kind==='arrears'?'previous balance':payFor(p))+') from '+p.name+'? The customer will owe it again.',async()=>{await del('pay',id);draw();custHist(cid)})}
const F_arrears=c=>FIN.arrearsLeft(S,c);

/* ---------- reports ---------- */
function fRep(){
  const R=FIN.report(S,month),pm=FIN.addMonths(month,-1),P=FIN.report(S,pm),E=FIN.flows(S),ser=FIN.monthlySeries(E,month,6);
  const L=(a,b,t)=>`<div class="rp-line${t?' tot':''}"><span>${a}</span><span class="num">${money(b)}</span></div>`;
  const cmp=[0,1,2].map(i=>{const m=FIN.addMonths(month,-i),r=i===0?R:FIN.report(S,m);return`<div class="rp-line"><span>${nm(m)}</span><span class="num small">In ${money(r.position.received)} · Out ${money(r.position.spent)} · Left ${money(r.position.received-r.position.spent)}</span></div>`}).join('');
  return monthNav()
   +`<div class="qa"><button class="b" onclick="exportPdf()">Download PDF</button><button class="b g" onclick="exportXlsx()">Download Excel</button></div>`
   +`<div class="two-col"><div class="card"><div class="cardh"><b>Income</b></div>${L('Customer collections',R.income.collections)}${L('Other income',R.income.other)}${L('Total money received',R.position.received,1)}</div>`
   +`<div class="card"><div class="cardh"><b>Expenditure</b></div>${L('Company payments',R.spend.company)}${L('Salaries',R.spend.salary)}${L('Other business expenses',R.spend.bizexp)}${L('Total business expenditure',R.spend.bizTotal,1)}${L('Household expenses',R.spend.house)}${L('Personal expenses',R.spend.personal)}${L('Total personal expenditure',R.spend.persTotal,1)}${R.spend.unclass?L('Not classified yet',R.spend.unclass):''}${R.spend.repay?L('Loan repayments',R.spend.repay):''}${L('Total combined expenditure',R.spend.total,1)}</div></div>`
   +`<div class="two-col"><div class="card"><div class="cardh"><b>Financial position</b></div>${L('Opening balance',R.income.opening)}${L('Money received',R.position.received)}${L('Money spent',R.position.spent)}${L('Closing cash balance',R.position.closing,1)}<p class="small" style="margin:8px 0 0">One account: AyazNet Business Account. Opening balance + money received − money spent = closing cash balance. Business and personal are types of spending, not separate balances. Loans are not income or spending.</p></div>`
   +`<div class="card"><div class="cardh"><b>Still outstanding</b></div>${L('Customers owe you',R.outstanding.customers)}${L('Unpaid company bills',R.outstanding.company)}${L('Unpaid salaries',R.outstanding.salaries)}${L('Loans you must repay',R.outstanding.loansPayable)}${L('Loans owed to you',R.outstanding.loansReceivable)}</div></div>`
   +`<div class="card"><div class="cardh"><b>Last 6 months</b></div>${barChart(ser)}</div>`
   +`<div class="two-col"><div class="card"><div class="cardh"><b>Business expenses by category</b></div>${hbars(R.cats.biz,'No business expenses.')}</div><div class="card"><div class="cardh"><b>Personal and household by category</b></div>${hbars(R.cats.pers,'No personal or household spending.')}</div></div>`
   +(R.cats.unc.length?`<div class="card"><div class="cardh"><b>Not classified yet</b><button class="b s" onclick="revOpen()">Review</button></div>${hbars(R.cats.unc)}</div>`:'')
   +`<div class="card"><div class="cardh"><b>Compared with earlier months</b></div>${cmp}<div class="rp-line"><span>Spending vs ${nm(pm)}</span><span>${dlx(R.position.spent,P.position.spent)}</span></div></div>`;
}

/* ---------- exports ---------- */
const libs={};
function loadLib(src){return libs[src]||(libs[src]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Could not load '+src));document.head.appendChild(s)}))}
async function fileSave(name,blob){
  try{
    const P=window.Capacitor&&Capacitor.Plugins;
    if(P&&P.Filesystem&&P.Share){
      const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(blob)});
      const f=await P.Filesystem.writeFile({path:name,data:b64,directory:'CACHE'});
      await P.Share.share({files:[f.uri],dialogTitle:name});return;
    }
  }catch(e){if(e&&/cancel/i.test(String(e.message||e)))return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);toast('Saved '+name);
}
async function exportPdf(){
  try{await loadLib('vendor/jspdf.umd.min.js')}catch(e){toast('PDF tools could not load. Check your connection.');return}
  const R=FIN.report(S,month),P=FIN.report(S,FIN.addMonths(month,-1)),{jsPDF}=window.jspdf,d=new jsPDF({unit:'pt',format:'a4'}),W=595;
  let y=0;
  d.setFillColor(10,10,11);d.rect(0,0,W,86,'F');d.setFillColor(255,198,26);d.rect(0,86,W,5,'F');
  d.setTextColor(255,255,255);d.setFont('helvetica','bold');d.setFontSize(24);d.text(S.set.biz,40,46);
  d.setTextColor(255,198,26);d.setFontSize(12);d.text('MONTHLY FINANCIAL REPORT',40,68);d.setTextColor(255,255,255);d.text(nm(month),W-40,46,{align:'right'});
  y=120;d.setTextColor(20,17,10);
  const head=t=>{if(y>770){d.addPage();y=50}d.setFont('helvetica','bold');d.setFontSize(12);d.setFillColor(255,198,26);d.rect(40,y-12,W-80,20,'F');d.text(t,46,y+2);y+=26};
  const ln=(a,b,bold)=>{if(y>800){d.addPage();y=50}d.setFont('helvetica',bold?'bold':'normal');d.setFontSize(11);d.text(String(a),46,y);d.text(String(b),W-46,y,{align:'right'});y+=17};
  const m=v=>S.set.cur+' '+Math.round(v).toLocaleString('en');
  head('INCOME');ln('Customer collections',m(R.income.collections));ln('Other income',m(R.income.other));ln('Total money received',m(R.position.received),1);y+=8;
  head('EXPENDITURE');[['Company payments',R.spend.company],['Salaries',R.spend.salary],['Other business expenses',R.spend.bizexp]].forEach(x=>ln(x[0],m(x[1])));ln('Total business expenditure',m(R.spend.bizTotal),1);[['Household expenses',R.spend.house],['Personal expenses',R.spend.personal]].forEach(x=>ln(x[0],m(x[1])));ln('Total personal expenditure',m(R.spend.persTotal),1);if(R.spend.unclass)ln('Not classified yet',m(R.spend.unclass));if(R.spend.repay)ln('Loan repayments',m(R.spend.repay));ln('Total combined expenditure',m(R.spend.total),1);y+=8;
  head('FINANCIAL POSITION (AyazNet Business Account)');ln('Opening balance',m(R.income.opening));ln('Total money received',m(R.position.received));ln('Total money spent',m(R.position.spent));ln('Remaining cash balance',m(R.position.closing),1);y+=8;
  head('STILL OUTSTANDING');ln('Customers owe you',m(R.outstanding.customers));ln('Unpaid company bills',m(R.outstanding.company));ln('Unpaid salaries',m(R.outstanding.salaries));ln('Loans you must repay',m(R.outstanding.loansPayable));ln('Loans owed to you',m(R.outstanding.loansReceivable));y+=8;
  head('COMPARED WITH '+nm(FIN.addMonths(month,-1)).toUpperCase());ln('Money received',m(R.position.received)+'  (was '+m(P.position.received)+')');ln('Total expenditure',m(R.position.spent)+'  (was '+m(P.position.spent)+')');y+=8;
  if(R.cats.biz.length){head('BUSINESS EXPENSES BY CATEGORY');R.cats.biz.forEach(x=>ln(x[0],m(x[1])));y+=8}
  if(R.cats.pers.length){head('PERSONAL AND HOUSEHOLD BY CATEGORY');R.cats.pers.forEach(x=>ln(x[0],m(x[1])));y+=8}
  if(R.cats.unc.length){head('NOT CLASSIFIED YET');R.cats.unc.forEach(x=>ln(x[0],m(x[1])))}
  d.setFont('helvetica','normal');d.setFontSize(9);d.setTextColor(120,120,120);d.text('One account. Business and personal are types of spending. Loans are not counted as income or spending. Customer dues are not counted as cash received.',40,820);
  await fileSave('AyazNet-report-'+month+'.pdf',d.output('blob'));
}
async function exportXlsx(){
  try{await loadLib('vendor/xlsx.full.min.js')}catch(e){toast('Excel tools could not load. Check your connection.');return}
  const R=FIN.report(S,month),E=FIN.flows(S),wb=XLSX.utils.book_new(),add=(n,a)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(a),n);
  add('Summary',[[S.set.biz+' financial report',nm(month)],[],['INCOME'],['Customer collections',R.income.collections],['Other income',R.income.other],['Total money received',R.position.received],[],
    ['EXPENDITURE'],['Company payments',R.spend.company],['Salaries',R.spend.salary],['Other business expenses',R.spend.bizexp],['Total business expenditure',R.spend.bizTotal],['Household expenses',R.spend.house],['Personal expenses',R.spend.personal],['Total personal expenditure',R.spend.persTotal],['Not classified yet',R.spend.unclass],['Loan repayments',R.spend.repay],['Total combined expenditure',R.spend.total],[],
    ['POSITION (AyazNet Business Account)'],['Opening balance',R.income.opening],['Total money received',R.position.received],['Total money spent',R.position.spent],['Remaining cash balance',R.position.closing],[],
    ['OUTSTANDING'],['Customers owe you',R.outstanding.customers],['Unpaid company bills',R.outstanding.company],['Unpaid salaries',R.outstanding.salaries],['Loans you must repay',R.outstanding.loansPayable],['Loans owed to you',R.outstanding.loansReceivable]]);
  add('Customers',[['Name','Address','Phone','Package','Package amount','Received','Outstanding','Previous outstanding','Status']].concat(S.cu.map(c=>{const x=FIN.outstanding(S,c,month);return[c.name,c.address||'',c.phone||'',(pkOf(c.pk)||{}).name||'',x.due,x.rec,x.rem,x.prev,x.status]})));
  add('Transactions',[['Date','Type','Class','Category','Details','Method','Money in','Money out']].concat(FIN.inRange(E,R.from,R.to).sort((a,b)=>a.date.localeCompare(b.date)).map(e=>[e.date,({biz:'Business',pers:'Personal',unc:'Not classified',none:''})[e.grp]||'',e.cls,e.cat,e.label,e.method,e.sign>0?e.amt:'',e.sign<0?e.amt:''])));
  add('Company bills',[['Month','Bill','Paid','Remaining','Status']].concat(FIN.companyMonths(S).map(r=>[r.month,r.due,r.paid,r.rem,r.status])));
  add('Salaries',[['Employee','Designation','Monthly salary','Paid this month','Advance','Remaining','Status']].concat(FIN.finOf(S,'employee').map(e=>{const x=FIN.salaryRow(S,e,month);return[e.name,e.designation||'',e.salary,x.paid,x.adv,x.rem,x.status]})));
  const out=XLSX.write(wb,{type:'array',bookType:'xlsx'});
  await fileSave('AyazNet-report-'+month+'.xlsx',new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
}
