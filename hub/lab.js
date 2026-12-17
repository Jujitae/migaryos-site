'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const base={rise:[100,101,99,102,101,103,104,106],rebound:[100,100,102,103,95,90,93,96],chop:[100,102,99,101,98,102,99,99]};
 let key='rise',steps=[];
 const money=n=>n.toFixed(2);
 const percentage=n=>(n>=.005?'+':'')+(Math.abs(n)<.005?'0.00':n.toFixed(2))+'%';
 function signal(prices){
   const last=prices.at(-1),mean=prices.slice(-4,-1).reduce((a,b)=>a+b,0)/3;
   const sign=Math.abs(last-mean)<1e-9?0:Math.sign(last-mean);
   return {mean,sign,last};
 }
 function replay(){
   const prices=base[key].slice(),ledger=[];
   let a=100,b=100;
   for(const move of steps){
     const {last,sign}=signal(prices);
     prices.push(last*(1+move/100));
     if(sign>0)a*=1+move/100;
     if(sign<0)b*=1+move/100;
     ledger.push([ledger.length+1,money(prices.at(-1)),sign>0?'보유':'현금',sign<0?'보유':'현금']);
   }
   return {prices,ledger,a,b,...signal(prices)}
 }
 function chart(prices){
   const W=Math.max(200,Math.floor($('spark').getBoundingClientRect().width)),H=W<480?148:196;
   const top=Math.max(...prices)+1,low=Math.min(...prices)-1;
   const x=i=>8+(W-18)*i/(prices.length-1),y=p=>8+(H-19)*(top-p)/(top-low);
   const pts=prices.map((p,i)=>x(i)+','+y(p));
   const marker=pts.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(prices[i])+'" r="2.8" fill="'+(i<7?'#b9bcbe':'#ff6333')+'"/>').join('');
   $('spark').innerHTML='<svg aria-hidden="true" viewBox="0 0 '+W+' '+H+'">'+[.15,.5,.85].map(v=>'<path d="M0 '+H*v+'h'+W+'" stroke="#ffffff20" stroke-dasharray="3 5"/>').join('')+
    '<path d="M'+x(7)+' 0V'+H+'" stroke="#ffffff50" stroke-dasharray="3 4"/><polyline points="'+pts.slice(0,8).join(' ')+'" stroke="#e3e6e7" stroke-width="2" fill="none"/><polyline points="'+pts.slice(7).join(' ')+'" stroke="#ff6032" stroke-width="2.5" fill="none"/>'+marker+'<circle fill="#ff552536" r="10" cx="'+x(prices.length-1)+'" cy="'+y(prices.at(-1))+'"/></svg>';
   $('spark').setAttribute('aria-label','가상 가격 순서 '+prices.map(money).join(', '))
 }
 function render(){
   const {prices,ledger,a,b,sign,mean,last}=replay();
   $('price').textContent=money(last);chart(prices);
   $('round').textContent=steps.length===24?'24단계 완료':(steps.length+1)+'단계 · 다음 가격 변동';
   for(const button of document.querySelectorAll('[data-s]'))button.setAttribute('aria-pressed',String(key===button.dataset.s));
   $('undo').disabled=!steps.length;
   for(const button of document.querySelectorAll('[data-step]'))button.disabled=steps.length>=24;
   $('journal').replaceChildren();
   for(const row of [[0,money(prices[7]),'시작','시작'],...ledger].reverse()){
     const tr=document.createElement('tr');
     for(const value of row){const td=document.createElement('td');td.textContent=value;tr.append(td)}
     $('journal').append(tr)
   }
   const comparison='현재 가격이 앞선 세 가격의 평균('+money(mean)+')'+(sign>0?'보다 높습니다.':sign<0?'보다 낮습니다.':'과 같습니다.');
   for(const [id,cash,hold,reason] of [['A',a,sign>0,sign>0?'오름세가 이어질 것으로 보고 보유합니다.':'상승 신호가 없어 현금으로 기다립니다.'],['B',b,sign<0,sign<0?'평균까지 반등할 여지가 있어 보유합니다.':'평균 아래로 내려올 때까지 기다립니다.']]){
     $('return'+id).textContent=percentage(cash-100);
     $('position'+id).textContent=steps.length===24?'종료':hold?'다음 구간 보유':'다음 구간 현금';
     $('why'+id).textContent=steps.length===24?'최종 가상 자산 '+money(cash):reason;
   }
   $('summary').textContent=(steps.length?'추세 추종 '+percentage(a-100)+' · 평균 회귀 '+percentage(b-100)+'. ':'')+(steps.length===24?'실험을 마쳤습니다.':comparison+' '+(sign>0?'추세 추종만':sign<0?'평균 회귀만':'두 전략 모두')+(sign?' 다음 가격 변동의 영향을 받습니다.':' 현금을 유지합니다.'));
 }
 for(const b of document.querySelectorAll('[data-s]'))b.onclick=()=>{if(key===b.dataset.s)return;key=b.dataset.s;steps=[];render()};
 for(const b of document.querySelectorAll('[data-step]'))b.onclick=()=>{if(steps.length<24)steps.push(Number(b.dataset.step));render()};
 $('undo').onclick=()=>{steps.pop();render()};$('reset').onclick=()=>{steps=[];render()};
 render();if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>chart(replay().prices)).observe($('spark'));
})();
