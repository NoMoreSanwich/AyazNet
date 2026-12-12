/* AyazNet finance engine. Pure functions: no DOM, no Firebase. Every figure is calculated from saved records.
   Data (S): pk packages, cu customers, pay customer payments, out legacy "money out", fin new records, set settings.
   Nothing here writes data. Older records keep their old meaning (see legacyPaid and legacyClass). */
(function(root){
const F={};
const num=x=>{const n=Number(x);return isFinite(n)?n:0};
const ymOf=d=>String(d||'').slice(0,7);
const pad=n=>String(n).padStart(2,'0');
const U=s=>{const[a,b,c]=String(s).split('-').map(Number);return Date.UTC(a,b-1,c||1)};
const D=t=>{const d=new Date(t);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())};
const addDays=(s,n)=>D(U(s)+n*864e5);
const monthStart=m=>m+'-01';
const monthEnd=m=>{const[a,b]=m.split('-').map(Number);return D(Date.UTC(a,b,0))};
const addMonths=(m,n)=>{const[a,b]=m.split('-').map(Number),t=new Date(Date.UTC(a,b-1+n,1));return t.getUTCFullYear()+'-'+pad(t.getUTCMonth()+1)};
const monthsBetween=(a,b)=>{const r=[];if(!a||!b||a>b)return r;for(let m=a;m<=b&&r.length<600;m=addMonths(m,1))r.push(m);return r};
const sum=(a,f)=>a.reduce((x,y)=>x+f(y),0);
Object.assign(F,{num,ymOf,addDays,monthStart,monthEnd,addMonths,monthsBetween,sum});

/* ---------- validation ---------- */
F.validAmt=x=>{const n=Number(x);return isFinite(n)&&n>0&&n<=1e9};
F.validDate=(s,today)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s)))return false;
  const t=U(s);if(isNaN(t)||D(t)!==s)return false;
  if(today&&t>U(today)+366*864e5)return false;
  return s>='2000-01-01';
};

/* ---------- periods ---------- */
F.range=(mode,anchor,custom)=>{
  if(mode==='day')return{from:anchor,to:anchor,mode};
  if(mode==='week'){const dow=(new Date(U(anchor)).getUTCDay()+6)%7,f=addDays(anchor,-dow);return{from:f,to:addDays(f,6),mode}}
  if(mode==='year'){const y=anchor.slice(0,4);return{from:y+'-01-01',to:y+'-12-31',mode}}
  if(mode==='custom'&&custom&&custom.from&&custom.to&&custom.from<=custom.to)return{from:custom.from,to:custom.to,mode};
  const m=ymOf(anchor);return{from:monthStart(m),to:monthEnd(m),mode:'month'};
};
F.shiftAnchor=(mode,anchor,dir)=>{
  if(mode==='day')return addDays(anchor,dir);
  if(mode==='week')return addDays(anchor,7*dir);
  if(mode==='year')return(Number(anchor.slice(0,4))+dir)+anchor.slice(4);
  return addMonths(ymOf(anchor),dir)+'-01';
};
F.prevRange=r=>{
  if(r.mode==='day')return F.range('day',addDays(r.from,-1));
  if(r.mode==='week')return F.range('week',addDays(r.from,-7));
  if(r.mode==='year')return F.range('year',(Number(r.from.slice(0,4))-1)+'-01-01');
  if(r.mode==='month')return F.range('month',addMonths(ymOf(r.from),-1)+'-01');
  const days=Math.round((U(r.to)-U(r.from))/864e5)+1;
  return{from:addDays(r.from,-days),to:addDays(r.from,-1),mode:'custom'};
};

/* ---------- customers, packages, payments ---------- */
F.pkOf=(S,id)=>S.pk.find(p=>p.id===id);
F.priceOf=(S,c)=>c.price!==''&&c.price!=null?num(c.price):num((F.pkOf(S,c.pk)||{}).price);
/* A payment written by the original app has no "v" field. It marked the whole month as paid, whatever the amount. */
F.legacyPaid=(S,cid,m)=>S.pay.some(p=>p.cid===cid&&p.m===m&&!p.v&&p.kind!=='arrears');
/* One payment = one cash receipt. A payment that covers several months carries alloc:[{m,amt}] that says how the money is split between billing months.
   Older payments have no alloc, so they count fully toward their own month p.m. Cash reports use p.amt once, allocations are only used for billing status. */
F.allocs=p=>p.kind==='arrears'?[]:(Array.isArray(p.alloc)&&p.alloc.length?p.alloc.map(a=>({m:a.m,amt:num(a.amt)})):[{m:p.m,amt:num(p.amt)}]);
F.paysFor=(S,cid,m)=>S.pay.filter(p=>p.cid===cid&&F.allocs(p).some(a=>a.m===m));
F.received=(S,cid,m)=>sum(S.pay.filter(p=>p.cid===cid),p=>sum(F.allocs(p).filter(a=>a.m===m),a=>a.amt));
/* Activation. c.off = list of no-billing periods {from,to}: first month with no charge, and the month billing resumes ('' = still off). */
F.offPeriods=c=>Array.isArray(c.off)?c.off:[];
F.isActive=(c,m)=>!F.offPeriods(c).some(r=>r.from&&m>=r.from&&(!r.to||m<r.to));
F.activeNow=(c,curM)=>F.isActive(c,curM);
F.billable=(S,c,m)=>F.isActive(c,m)||F.received(S,c.id,m)>0||F.legacyPaid(S,c.id,m);
F.statusOf=(c,curM)=>{
  if(!F.isActive(c,curM)){const r=F.offPeriods(c).find(r=>r.from&&curM>=r.from&&(!r.to||curM<r.to));return{state:'inactive',from:r&&r.from,to:r&&r.to}}
  const nx=F.offPeriods(c).filter(r=>r.from&&r.from>curM).sort((a,b)=>a.from.localeCompare(b.from))[0];
  return nx?{state:'active',sched:nx.from}:{state:'active'};
};
F.monthStatus=(S,c,m)=>{
  const act=F.isActive(c,m),rec=F.received(S,c.id,m),due=act?F.priceOf(S,c):0;
  if(F.legacyPaid(S,c.id,m))return{due:F.priceOf(S,c),rec,rem:0,status:'paid',legacy:true};
  if(!act)return rec>0?{due:0,rec,rem:0,status:'paid',legacy:false,inactive:true}:{due:0,rec:0,rem:0,status:'inactive',legacy:false,inactive:true};
  const rem=Math.max(0,due-rec);
  return{due,rec,rem,status:rec>0&&rem===0?'paid':rec>0?'partial':'unpaid',legacy:false};
};
/* Months a customer can pay for: unpaid or partly paid months from the tracking start to this month, plus a few months ahead. Paid and no-billing months are left out. */
F.eligibleMonths=(S,c,curM,extra,ahead)=>{
  const tf=(S.set&&S.set.trackFrom)||curM,start=c.since&&c.since>tf?c.since:tf,set=new Set();
  monthsBetween(start<=curM?start:curM,addMonths(curM,ahead==null?3:ahead)).forEach(m=>set.add(m));
  (extra||[]).forEach(m=>m&&set.add(m));
  return[...set].sort().map(m=>Object.assign({m},F.monthStatus(S,c,m))).filter(x=>x.status==='unpaid'||x.status==='partial');
};
/* Split one payment over the chosen months, oldest first. Returns the allocation, or an error if the amount is more than the months need. */
F.allocate=(S,c,months,amt)=>{
  const L=months.slice().sort().map(m=>Object.assign({m},F.monthStatus(S,c,m))).filter(x=>x.rem>0);
  const need=sum(L,x=>x.rem),due=sum(L,x=>x.due);
  if(!L.length)return{err:'none',allocs:[],need:0,due:0,bal:0};
  if(amt>need+1e-9)return{err:'over',allocs:[],need,due,bal:0};
  let left=amt;const allocs=[];
  for(const x of L){if(left<=0)break;const a=Math.min(left,x.rem);allocs.push({m:x.m,amt:a});left-=a}
  return{err:null,allocs,need,due,bal:Math.max(0,need-amt)};
};
F.activeCount=(S,curM)=>S.cu.filter(c=>F.isActive(c,curM)).length;
F.arrearsLeft=(S,c)=>Math.max(0,num(c.prevDue)-sum(S.pay.filter(p=>p.cid===c.id&&p.kind==='arrears'),p=>num(p.amt)));
/* Outstanding as of month M. Months before the "track from" month are not counted, so old data cannot change. */
F.outstanding=(S,c,M)=>{
  const st=F.monthStatus(S,c,M),tf=(S.set&&S.set.trackFrom)||null;
  const start=tf?(c.since&&c.since>tf?c.since:tf):null;
  let prev=0;const months=[];
  if(start&&M>=start){
    prev=F.arrearsLeft(S,c);
    for(const m of monthsBetween(start,addMonths(M,-1))){const x=F.monthStatus(S,c,m);if(x.rem>0){prev+=x.rem;months.push({m,rem:x.rem})}}
  }
  return{due:st.due,rec:st.rec,rem:st.rem,status:st.status,legacy:st.legacy,prev,months,total:prev+st.rem};
};

/* ---------- company bills ---------- */
/* One real cash account. Money out is classed as Business or Personal & household, and that is all. Old entries are only classed when the name or an earlier explicit choice makes it certain; the rest stay "unclassified" until the owner reviews them. */
F.OUT_BIZ=['Company internet payment','Technician salaries','Staff salaries','Equipment','Fiber and cable','Electricity','Maintenance','Office expenses','Transportation','Miscellaneous','Unknown Expense'];
F.OUT_PERS=['Grocery','Petrol','Medical','Food','Household','Maid salary','Family support','Personal shopping','Personal installments','Shopping','Miscellaneous','Unknown Expense'];
F.GRP={collection:'none',other_income:'none',company:'biz',salary:'biz',bizexp:'biz',house:'pers',personal:'pers',repay:'none',unclass:'unc',loan_in:'none',loan_out:'none',loan_back:'none'};
F.persCls=t=>/grocer|household|bill/i.test(t||'')?'house':'personal';
F.outClass=o=>{
  const t=String(o.cat||'').toLowerCase();
  if(o.grp==='biz')return{cls:/company/.test(t)?'company':'bizexp',grp:'biz',state:'ok'};
  if(o.grp==='pers')return{cls:F.persCls(t),grp:'pers',state:'ok'};
  if(o.cls&&o.cls!=='xfer'&&o.cls!=='unclass')return{cls:o.cls,grp:F.GRP[o.cls]||'biz',state:'ok'};
  if(/company/.test(t))return{cls:'company',grp:'biz',state:'ok'};
  return{cls:'unclass',grp:'unc',state:'review'};
};
F.legacyClass=o=>F.outClass(o).cls;
/* Suggested class for the review screen only. Nothing is saved until the owner confirms. */
F.suggestGrp=o=>/home|personal|withdraw|grocer|household|bill|maid|family|medical|food|petrol|shopping|installment|school|doctor|rent/i.test(String(o.cat||'')+' '+String(o.note||''))?'pers':'biz';
F.LEGACY_CAT='Uncategorized (legacy)';
F.outCat=o=>{const c=String(o.cat||'').trim();return!c||/^other expense$/i.test(c)?F.LEGACY_CAT:c};
F.finOf=(S,kind)=>(S.fin||[]).filter(x=>x.kind===kind);
F.companyMonths=S=>{
  const bills={},add=m=>bills[m]||(bills[m]={month:m,due:0,paid:0,pays:[],legacy:[],bill:null});
  F.finOf(S,'company_bill').forEach(b=>{const r=add(b.month);r.due=num(b.due);r.bill=b});
  F.finOf(S,'company_pay').forEach(p=>{const r=add(p.month);r.paid+=num(p.amt);r.pays.push(p)});
  S.out.filter(o=>F.outClass(o).cls==='company').forEach(o=>{const r=add(ymOf(o.date));r.paid+=num(o.amt);r.legacy.push(o)});
  F.finOf(S,'expense').filter(x=>x.cls==='company').forEach(o=>{const r=add(ymOf(o.date));r.paid+=num(o.amt);r.legacy.push(o)});
  return Object.values(bills).sort((a,b)=>b.month.localeCompare(a.month)).map(r=>{
    const rem=Math.max(0,r.due-r.paid);
    return Object.assign(r,{rem,status:r.due>0?(r.paid>=r.due?'paid':r.paid>0?'partial':'unpaid'):(r.paid>0?'paid':'unpaid')});
  });
};
F.companyUnpaid=(S,upToMonth)=>sum(F.companyMonths(S).filter(r=>r.due>0&&(!upToMonth||r.month<=upToMonth)),r=>r.rem);

/* ---------- salaries ---------- */
F.empMonths=(e,M)=>{
  const start=e.start||M,end=e.endMonth&&e.endMonth<M?e.endMonth:M;
  return monthsBetween(start,end);
};
F.salaryRow=(S,e,M)=>{
  const pays=F.finOf(S,'salary_pay').filter(p=>p.empId===e.id);
  const inM=pays.filter(p=>p.month===M),paid=sum(inM,p=>num(p.amt)),adv=sum(inM.filter(p=>p.type==='advance'),p=>num(p.amt));
  const active=!(e.start&&M<e.start)&&!(e.endMonth&&M>e.endMonth);
  const due=active?num(e.salary):0,rem=Math.max(0,due-paid);
  const totalDue=F.empMonths(e,M).length*num(e.salary),totalPaid=sum(pays.filter(p=>p.month<=M),p=>num(p.amt));
  return{due,paid,adv,rem,active,status:!active?'inactive':paid>=due&&due>0?'paid':paid>0?'partial':'pending',balance:totalDue-totalPaid,pays:inM,all:pays};
};
F.salariesUnpaid=(S,M)=>sum(F.finOf(S,'employee'),e=>Math.max(0,F.salaryRow(S,e,M).balance));

/* ---------- loans ---------- */
F.loanBalances=S=>{
  const L=F.finOf(S,'loan'),by=k=>sum(L.filter(x=>x.dir===k),x=>num(x.amt));
  return{payable:Math.max(0,by('borrowed')-by('repay_paid')),receivable:Math.max(0,by('lent')-by('repay_received'))};
};

/* ---------- cash flow ---------- */
/* Every real movement of money becomes one or two events. Transfers are paired so they never count as income or spending. */
F.flows=S=>{
  const E=[];
  const push=(id,date,acc,sign,amt,cls,cat,method,src,label,ref)=>{if(num(amt)>0&&date)E.push({id,date,acc:'cash',sign,amt:num(amt),cls,grp:F.GRP[cls]||'none',cat:cat||'',method:method||'Cash',src,label:label||'',ref:ref||''})};
  S.pay.forEach(p=>push('pay:'+p.id,p.date,'biz',1,p.amt,'collection','Customer payments',p.method,'pay',p.name,p.no));
  S.out.forEach(o=>{
    const k=F.outClass(o),n=E.length;
    push('out:'+o.id,o.date,'cash',-1,o.amt,k.cls,F.outCat(o),o.method||'Cash','out',o.title||o.note||F.outCat(o));
    for(let i=n;i<E.length;i++){E[i].rid=o.id;E[i].review=k.state==='review'}
  });
  (S.fin||[]).forEach(x=>{
    const id='fin:'+x.id;
    switch(x.kind){
      case'company_pay':push(id,x.date,'biz',-1,x.amt,'company','Company payment',x.method,'fin',x.note||x.month,x.ref);break;
      case'expense':{
        const pers=x.scope==='pers';
        push(id,x.date,pers?'pers':'biz',-1,x.amt,x.cls||(pers?(x.grp==='house'?'house':'personal'):'bizexp'),x.cat,x.method,'fin',x.title,'');break}
      case'salary_pay':push(id,x.date,'biz',-1,x.amt,'salary',x.type==='advance'?'Salary advance':'Salary',x.method,'fin',x.empName||'',x.note);break;
      case'transfer':{
        /* Older versions had two accounts. In one account money taken out for personal use is spending, so these wait for review. */
        if(x.rv==='ign'||x.from===x.to)break;
        const out=x.from==='biz'&&x.to==='pers',lab=x.sub==='withdrawal'?'Personal withdrawal':'Transfer';
        if(out){const cl=x.grp==='biz'?'bizexp':x.grp==='pers'?'personal':'unclass';push(id,x.date,'cash',-1,x.amt,cl,lab,x.method,'fin',x.note||lab);const e=E[E.length-1];if(e){e.fid=x.id;e.review=cl==='unclass'}}
        else{push(id,x.date,'cash',1,x.amt,'other_income',lab+' in',x.method,'fin',x.note||lab);const e=E[E.length-1];if(e){e.fid=x.id;e.review=true}}
        break}
      case'loan':{
        const m={borrowed:[1,'loan_in'],lent:[-1,'loan_out'],repay_paid:[-1,'repay'],repay_received:[1,'loan_back']}[x.dir];
        if(m)push(id,x.date,x.acc||'biz',m[0],x.amt,m[1],x.party,x.method,'fin',x.party,x.note);break}
      case'income':push(id,x.date,x.acc||'biz',1,x.amt,'other_income',x.src||'Other income',x.method,'fin',x.src,x.note);break;
    }
  });
  return E;
};
F.INCOME=['collection','other_income'];
F.SPEND=['company','salary','bizexp','house','personal','repay','unclass'];
F.inRange=(E,from,to)=>E.filter(e=>e.date>=from&&e.date<=to);
F.byClass=(E)=>{const o={};E.forEach(e=>{o[e.cls]=(o[e.cls]||0)+e.amt});return o};
F.summary=(E,from,to)=>{
  const R=F.inRange(E,from,to),c=F.byClass(R),g=k=>c[k]||0;
  const income=sum(F.INCOME,g),spend=sum(F.SPEND,g);
  return{cls:c,income,spend,collections:g('collection'),otherIncome:g('other_income'),company:g('company'),salary:g('salary'),bizexp:g('bizexp'),house:g('house'),personal:g('personal'),repay:g('repay'),unclass:g('unclass'),bizTotal:g('company')+g('salary')+g('bizexp'),persTotal:g('house')+g('personal'),
    loanIn:g('loan_in'),loanOut:g('loan_out'),loanBack:g('loan_back'),net:income-spend};
};
/* One cash balance on a date: opening balance + all money received - all money spent. */
F.openingOf=S=>{const st=S.set||{};return st.accOpen!==undefined&&st.accOpen!==''&&st.accOpen!==null?num(st.accOpen):num(st.accBiz)+num(st.accPers)};
F.cash=(S,E,asOf)=>{const od=(S.set&&S.set.accDate)||'0000-00-00';let c=F.openingOf(S);E.forEach(e=>{if(e.date>=od&&e.date<=asOf)c+=e.sign*e.amt});return c};
F.accountFlow=(S,E,from,to)=>{
  const R=F.inRange(E,from,to);
  return{open:F.cash(S,E,addDays(from,-1)),in:sum(R.filter(e=>e.sign>0),e=>e.amt),out:sum(R.filter(e=>e.sign<0),e=>e.amt),close:F.cash(S,E,to)};
};
/* Entries from before this change that still need the owner to say Business or Personal. */
F.reviewList=S=>{
  const L=[];
  S.out.forEach(o=>{if(F.outClass(o).state==='review')L.push({kind:'out',id:o.id,date:o.date,cat:F.outCat(o),title:o.title||o.note||'',amt:num(o.amt),sug:F.suggestGrp(o)})});
  (S.fin||[]).forEach(x=>{if(x.kind==='transfer'&&x.from==='biz'&&x.to==='pers'&&!x.grp&&x.rv!=='ign')L.push({kind:'fin',id:x.id,date:x.date,cat:x.sub==='withdrawal'?'Personal withdrawal':'Transfer',title:x.note||'',amt:num(x.amt),sug:'pers'})});
  return L.sort((a,b)=>b.date.localeCompare(a.date));
};
F.byMethod=(E,from,to)=>{const o={};F.inRange(E,from,to).forEach(e=>{const k=e.method||'Cash';(o[k]||(o[k]={in:0,out:0}));o[k][e.sign>0?'in':'out']+=e.amt});return o};
F.catTotals=(E,from,to,classes)=>{const o={};F.inRange(E,from,to).filter(e=>classes.includes(e.cls)).forEach(e=>{o[e.cat||'Other']=(o[e.cat||'Other']||0)+e.amt});return Object.entries(o).sort((a,b)=>b[1]-a[1])};
F.dailyTotals=(E,from,to,classes)=>{const o={};F.inRange(E,from,to).filter(e=>classes.includes(e.cls)).forEach(e=>{o[e.date]=(o[e.date]||0)+e.amt});return o};
F.monthlySeries=(E,endMonth,n)=>{
  const ms=monthsBetween(addMonths(endMonth,-(n-1)),endMonth);
  return ms.map(m=>{const s=F.summary(E,monthStart(m),monthEnd(m));return{m,income:s.income,spend:s.spend}});
};

/* ---------- personal spending statistics ---------- */
F.personalStats=(E,today,from,to)=>{
  const P=['house','personal'],R=F.inRange(E,from,to).filter(e=>P.includes(e.cls));
  const week=F.range('week',today),dt=F.dailyTotals(E,from,to,P);
  const days=Object.entries(dt),total=sum(R,e=>e.amt);
  const endCap=to<today?to:today,span=Math.max(1,Math.round((U(endCap)-U(from))/864e5)+1);
  const hi=days.sort((a,b)=>b[1]-a[1])[0]||null;
  return{today:sum(E.filter(e=>e.date===today&&P.includes(e.cls)),e=>e.amt),week:sum(F.inRange(E,week.from,week.to).filter(e=>P.includes(e.cls)),e=>e.amt),
    period:total,avgDaily:total/span,high:hi?{date:hi[0],amt:hi[1]}:null,cats:F.catTotals(E,from,to,P)};
};

/* ---------- monthly report ---------- */
F.report=(S,month)=>{
  const E=F.flows(S),from=monthStart(month),to=monthEnd(month),sm=F.summary(E,from,to),af=F.accountFlow(S,E,from,to);
  const lb=F.loanBalances(S),cust=S.cu.map(c=>F.outstanding(S,c,month));
  return{month,from,to,sm,af,
    income:{collections:sm.collections,other:sm.otherIncome,opening:af.open},
    spend:{company:sm.company,salary:sm.salary,bizexp:sm.bizexp,bizTotal:sm.bizTotal,house:sm.house,personal:sm.personal,persTotal:sm.persTotal,repay:sm.repay,unclass:sm.unclass,total:sm.spend},
    position:{received:sm.income,spent:sm.spend,closing:af.close},
    outstanding:{customers:sum(cust,x=>x.total),company:F.companyUnpaid(S,month),salaries:F.salariesUnpaid(S,month),loansPayable:lb.payable,loansReceivable:lb.receivable},
    cats:{biz:F.catTotals(E,from,to,['company','salary','bizexp']),pers:F.catTotals(E,from,to,['house','personal']),unc:F.catTotals(E,from,to,['unclass'])},
    methods:F.byMethod(E,from,to)};
};

if(typeof module!=='undefined'&&module.exports)module.exports=F;else root.FIN=F;
})(typeof window!=='undefined'?window:globalThis);
