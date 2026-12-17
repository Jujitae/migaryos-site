'use strict';
(()=>{
const $=id=>document.getElementById('fx-'+id),set=(id,x)=>$(id).textContent=x;
const keys=['USDKRW','EURUSD','USDJPY','JPY100KRW'],labels=['달러·원','유로·달러','달러·엔','엔·원'],base=['달러','유로','달러','엔'],quote=['원','달러','엔','원'];
const stamp=t=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t))+' KST';
const check=b=>{if(!b)throw Error('HOLD')},percent=x=>(100*x).toFixed(1)+'%',move=x=>(x>0?'+':'')+(x*100).toFixed(2)+'%';
let last=null,timer,next,seq=0,ctrl,index=0;
function valid(d){
 const now=Date.now();
 check(d.schema==='wie.continuity/1'&&d.status==='OK'&&Number.isSafeInteger(d.checked)&&d.checked<=now+30000&&d.checked>=now-1800000&&d.validUntil>now&&d.validUntil<=d.checked+1800000);
 check(d.source==='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml'&&Number.isSafeInteger(d.validUntil));
 check(d.entries?.length>0&&d.entries.length<=12);
 for(const [n,x] of d.entries.entries()){
  check(x.policy==='wie.ecb-direction/1'&&/^\d{4}-\d\d-\d\d$/.test(x.day)&&Number.isSafeInteger(x.seen)&&x.seen<=d.checked&&/^[a-f0-9]{64}$/.test(x.hash)&&x.pairs.length===4);
  const day=Date.parse(x.day+'T00:00:00Z');
  check(Number.isSafeInteger(day)&&new Date(day).toISOString().slice(0,10)===x.day&&x.seen>=day&&x.seen<day+518400000);
  if(!n)check(d.validUntil<=day+518400000);
  if(n)check(d.entries[n-1].day>x.day&&d.entries[n-1].previousDay===x.day&&d.entries[n-1].seen>x.seen&&d.entries[n-1].prev===x.digest);
  if(d.continuous!==null)check(Number.isSafeInteger(d.continuous)&&d.continuous>0&&/^[a-f0-9]{64}$/.test(x.digest)&&x.deadline===day+518400000&&x.eligible===(x.seen<day+122400000));
  else check(x.eligible===false&&x.outcome===null&&n===0);
  if (x.outcome)check(['NO_SCORE','REVISED','LATE','SCORED'].includes(x.outcome.state)&&typeof x.previousDay==='string'&&/^\d{4}-\d\d-\d\d$/.test(x.previousDay));
  if(x.outcome?.state==='SCORED')check(x.outcome.results.length===4&&x.outcome.seen===x.seen&&typeof x.outcome.target==='string'&&/^\d{4}-\d\d-\d\d$/.test(x.outcome.target));
  for(const [j,p] of x.pairs.entries()){
   const v=p.series;
   check(p.symbol===keys[j]&&v.length===21&&v.every(y=>Number.isFinite(y)&&y>0)&&v.at(-1)===p.value);
   const mean=(v[17]+v[18]+v[19])/3,sign=Math.abs(v[20]-mean)<1e-9?0:Math.sign(v[20]-mean);
   check(p.up===v.slice(1).filter((y,i)=>y>v[i]).length&&p.p===(p.up+5)/30&&Math.abs(p.mean-mean)<1e-8&&p.trend===+(sign>0)&&p.revert===+(sign<0));
   const prior=d.entries[n+1]?.pairs[j],o=x.outcome;
   if(prior&&o?.state==='SCORED'){
    const r=o.results[j],delta=r.value/prior.value-1;
    check(r.trend===prior.trend*delta&&r.revert===prior.revert*delta&&r.baseline===0.25&&(o.target!==x.day||r.value===p.value));
    check(d.entries[n+1].eligible&&r.symbol===p.symbol&&r.p===prior.p&&Number.isFinite(r.value)&&r.value>0&&r.y===+(r.value>prior.value)&&Math.abs(r.brier-(prior.p-r.y)**2)<1e-10&&o.target<=x.day&&o.target>d.entries[n+1].day);
   }
  }
 }
 return d;
}
function show(){
 if(!last||last.validUntil<=Date.now())return hold();
 const e=last.entries[0],i=index,p=e.pairs[i],v=p.series,currency=base[i];
 const price=y=>y.toLocaleString('ko-KR',{minimumFractionDigits:i===1?4:2,maximumFractionDigits:i===1?4:2});
 [...$('tabs').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
 set('pair',(i===3?'100':'1')+currency+'당 '+quote[i]);set('price',price(p.value));set('change',move(p.value/v[19]-1));set('date',e.day+' 기준');
 const hi=Math.max(...v),lo=Math.min(...v),r=hi-lo||1;
 const points=v.map((y,j)=>(j*49+10)+','+(hi===lo?76:(8+132*(hi-y)/r)).toFixed(2));
 const line=x=>'<polyline fill="none" stroke="'+x+'" stroke-width="2.5" vector-effect="non-scaling-stroke" points="'+points.join(' ')+'"/>';
 $('graph').innerHTML='<svg viewBox="0 0 1000 150" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8H1000M0 75H1000M0 140H1000" stroke="#ffffff26" stroke-dasharray="5 5"/><polygon fill="#ff603217" points="10,150 '+points.join(' ')+' 990,150"/>'+line('#ff6339')+'</svg>';
 $('graph').setAttribute('aria-label','선택한 환율의 과거부터 현재까지 흐름 '+v.map(price).join(', '));
 const diff=p.value/p.mean-1;
 set('ta',p.trend?currency+' 모의 보유':'대기');set('ra',p.revert?currency+' 모의 보유':'대기');
 set('tb','직전 세 번의 평균은 '+price(p.mean)+quote[i]+'입니다. '+(p.trend?'이번 값이 평균보다 '+percent(diff)+' 높아 상승 흐름에 무게를 둡니다.':'평균을 웃돌지 않아 상승 신호로 보지 않습니다.'));
 set('rb',p.revert?'평균보다 '+percent(-diff)+' 낮습니다. 다음 발표에서 그 차이가 줄어들 가능성을 봅니다.':p.trend?'이미 평균보다 높아 뒤따라 사지 않습니다. 다음 값이 내려가면 이쪽이 손실을 피합니다.':'평균과 같아 되돌림 신호가 없습니다.');
 const registered=last.continuous!==null&&e.eligible;
 set('question',registered?'다음 발표에서 오를 확률':'상승 경향 · 참고 계산');set('p',percent(p.p));
 set('text','직전 20번 중 '+p.up+'번 올랐습니다. '+(registered?'다음 ECB 발표에서 '+price(p.value)+quote[i]+'보다 높으면 상승으로 판정합니다. 등록 '+stamp(e.seen)+' · 판정 기한 '+stamp(e.deadline)+'.':'과거 빈도를 보정한 조회값입니다. 사전 등록과 성적 집계에서는 제외합니다.'));
 set('status','자료 기준 '+e.day+' · 확인 '+stamp(last.checked)+(last.continuous===null?' · 조회 시 계산':' · 15분 주기'));
 const lines=[];for(const [j,x] of last.entries.entries()){
   const o=x.outcome;if(!o||!last.entries[j+1])continue;
   const text=document.createElement('p');
   if(o.state!=='SCORED'){text.textContent=x.previousDay+' 등록분 · 판정 제외';lines.push(text);continue}
   const z=o.results[i];text.textContent=x.previousDay+' → '+o.target+' · 상승 예상 '+percent(z.p)+' · '+(z.y?'상승':'보합 또는 하락')+' · 브라이어 '+z.brier.toFixed(4)+' · 추세 '+move(z.trend)+' / 회귀 '+move(z.revert);lines.push(text);
 }
 $('history').replaceChildren(...lines);$('history').hidden=!lines.length;
 set('audit','ECB SHA-256 '+e.hash+(registered?' · WIE SHA-256 '+e.digest:''));
 $('active').hidden=false;
}
function hold(){
 last=null;$('active').hidden=true;clearTimeout(timer);set('status','현재 검증할 수 있는 환율이 없어 표시를 멈췄습니다. 원자료를 다시 확인해 주세요.');
}
keys.forEach((key,i)=>{const b=document.createElement('button');b.type='button';b.textContent=labels[i];b.onclick=()=>{index=i;show()};$('tabs').append(b)});
async function load(){
 if(document.hidden||ctrl)return;clearTimeout(next);const id=++seq;ctrl=new AbortController();const a=ctrl;
 const cutoff=setTimeout(()=>a.abort(),13000);$('refresh').disabled=true;
 try{
   const r=await fetch('/api/continuity',{credentials:'omit',cache:'no-store',mode:'same-origin',redirect:'error',signal:a.signal});
   check(r.ok&&/^application\/json\b/i.test(r.headers.get('content-type')||''));const d=valid(await r.json());
   if(id!==seq||document.hidden)return;
   last=d;clearTimeout(timer);timer=setTimeout(hold,d.validUntil-Date.now());show();
 }catch{if(id===seq)hold()}
 finally{clearTimeout(cutoff);if(id===seq){ctrl=null;$('refresh').disabled=false;next=setTimeout(load,last?Math.max(30000,Math.min(last.validUntil-Date.now()-15000,600000)):180000)}}
}
function suspend(){++seq;ctrl?.abort();ctrl=null;clearTimeout(next);hold();$('refresh').disabled=false;set('status','유럽중앙은행 자료를 확인하고 있습니다.')}
$('refresh').onclick=load;addEventListener('pagehide',suspend);addEventListener('pageshow',e=>{if(e.persisted)load()});document.addEventListener('visibilitychange',()=>document.hidden?suspend():load());load();
})();
