// Only disclosure state and deep links. No network, storage, authentication or data writes.
(()=>{
  const menu=document.querySelector('.ed-menu');
  if(menu){
    const shut=()=>{menu.open=false};
    document.addEventListener('click',e=>{if(!menu.contains(e.target)||e.target.closest('a'))shut()});
    document.addEventListener('focusin',e=>{if(!menu.contains(e.target))shut()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){shut();menu.querySelector('summary').focus()}});
  }
  function reveal(){
    let target=document.getElementById(location.hash.slice(1));
    if(!target)return;
    const group=target.closest('details.ed-studies,details.ed-projects');
    if(group){group.open=true;if(target.matches('details'))target.open=true;target.scrollIntoView({block:'start'})}
  }
  window.addEventListener('hashchange',reveal);reveal();
})();
