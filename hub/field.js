'use strict';
(()=>{
 const c=document.getElementById('field'),ctx=c.getContext('2d'),button=document.getElementById('motion');
 if(!ctx)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),tau=2*Math.PI;
 let paused=reduced.matches,inView=true,frame=0,time=0,last=0,scale=1,width,height,dx=0,dy=0,ax=0,ay=0;
 const {sin,cos}=Math;
 // A twisted torus with two parallel trajectories. Draw distant strands first.
 function draw(){
   ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,width,height);
   ctx.translate(width*.5,height*.5);
   const s=Math.min(width*.302,height*.342),t=time*.00022;
   const a=1.0+.21*sin(t)+ay*.23,b=-.42+.10*sin(t*.7)+ax*.14;
   const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
   function point(u,v){
    const wave=2*u+t,r=1+.09*cos(3*u+t),k=.34+.11*cos(wave),q=v+u+t;
    const x=(r+k*cos(q))*cos(u),y=(r+k*cos(q))*sin(u),z=.34*sin(wave)+.37*sin(q);
    const yy=y*ca+z*sa,depth=z*ca-y*sa,f=1/(1-depth*.11);
    return [(x*cb-yy*sb)*f*s,(x*sb+yy*cb)*f*s,depth]
   }
   ctx.lineWidth=.65;
   for(let j=0;j<3;j++){
    ctx.beginPath();ctx.ellipse(0,0,s*(1.53+.09*j),s*(.48+.05*j),b-.14+.18*j,0,tau);ctx.strokeStyle='#151c2329';ctx.stroke();
   }
   const n=width<480?96:128;
   for(let k=0;k<n;k++){
    const u=k*tau/n;ctx.beginPath();
    for(let j=0;j<=42;j++){const p=point(u,j*tau/42);if(!j)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1])}
    ctx.strokeStyle='rgba(16,20,25,'+(.26+.17*(-sin(u)))+')';ctx.stroke()
   }
   for(let k=0;k<68;k++){
    const v=k*tau/68;ctx.beginPath();
    for(let j=0;j<=116;j++){const p=point(j*tau/116,v);if(!j)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1])}
    ctx.strokeStyle='rgba(12,15,18,'+(.22+.12*sin(v+t))+')';ctx.lineWidth=.78;ctx.stroke()
   }
   for(const [v,color,phase] of [[.8,'#ff4617',0],[3.9,'#15191c',Math.PI]]){
     ctx.lineWidth=1.65;ctx.beginPath();
     for(let j=0;j<=140;j++){const p=point(j*tau/140,v);if(!j)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1])}
     ctx.strokeStyle=color;ctx.stroke();
     const [x,y]=point(t*1.4+phase+2.2,v);ctx.beginPath();ctx.arc(x,y,6,0,tau);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#f9f9f9';ctx.stroke();
   }
 }
 function size(){width=c.clientWidth;height=c.clientHeight;scale=Math.min(devicePixelRatio,2);c.width=Math.round(width*scale);c.height=Math.round(height*scale);draw()}
 function tick(now){if(now-last>=40){time+=Math.min(now-last,60);last=now;ax+=(dx-ax)*.1;ay+=(dy-ay)*.1;draw()}frame=requestAnimationFrame(tick)}
 function update(){cancelAnimationFrame(frame);button.textContent=paused?'▷':'Ⅱ';button.setAttribute('aria-label',paused?'움직임 재생':'움직임 멈추기');if(!document.hidden&&!paused&&inView)frame=requestAnimationFrame(tick)}
 size();button.hidden=false;
 button.onclick=()=>{paused=!paused;update()};document.addEventListener('visibilitychange',update);
 c.onpointermove=e=>{if(e.pointerType==='mouse'){dx=e.offsetX/width-.5;dy=e.offsetY/height-.5}};c.onpointerleave=()=>{dx=dy=0};
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(size).observe(c);
 if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(([e])=>{inView=e.isIntersecting;update()}).observe(c);
 reduced.addEventListener('change',()=>{paused=reduced.matches;update()});update()
})();
