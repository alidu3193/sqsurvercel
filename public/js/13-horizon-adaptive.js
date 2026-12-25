/* Horizon V25 — frontend-only adaptive workspace. No API or business state writes. */
(() => {
 'use strict';
 const html=document.documentElement, main=document.querySelector('main');
 if(!main)return;
 const system=matchMedia('(prefers-color-scheme: dark)'), narrow=matchMedia('(max-width: 760px)');
 const $=(s,p=document)=>p.querySelector(s), all=(s,p=document)=>[...p.querySelectorAll(s)];
 const defaults=()=>({ambiance:'pearl',mode:'legacy',density:'standard',table:'auto',motion:'system',pin:true,hidden:[],order:{}});
 const catalog={
   metrics:['entrants','retouche','attente','cafuter'],
   insights:['lignes','references','defauts','refs-cafuter'],
   charts:['c1','c3','c2','c4','c5']
 };
 const labels={entrants:'Pièces entrantes',retouche:'Retouché',attente:'À retoucher (rebut)',cafuter:'À cafuter',lignes:'Lignes analysées',references:'Références distinctes',defauts:'Types de défauts', 'refs-cafuter':'Références à cafuter',c1:'Pareto des défauts',c3:'Répartition des pièces',c2:'Pièces par opération',c4:'Références à cafuter',c5:'Répartition par unité'};
 const validIds=Object.values(catalog).flat();
 const allowed=(v,values,fallback)=>values.includes(v)?v:fallback;
 function sanitize(value) {
   const p=value&&typeof value==='object'?value:{},d=defaults();
   const order={};
   for(const [group,ids] of Object.entries(catalog)){
     const stored=Array.isArray(p.order?.[group])?p.order[group]:[];
     order[group]=[...new Set([...stored.filter(id=>ids.includes(id)),...ids])];
   }
   return {...d,ambiance:allowed(p.ambiance,['pearl','midnight','nature'],d.ambiance),
     mode:allowed(p.mode,['legacy','light','dark','auto'],d.mode),
     density:allowed(p.density,['compact','standard','comfortable'],d.density),
     table:allowed(p.table,['auto','table','cards'],d.table),
     motion:allowed(p.motion,['system','reduced'],d.motion),pin:p.pin!==false,
     hidden:[...new Set((Array.isArray(p.hidden)?p.hidden:[]).filter(id=>validIds.includes(id)))],order};
 }
 let owner='',prefs=sanitize(null),frame=0,tableBar=null,boardBar=null,drag=null,expanded=null,toastTimer=0,lastActive=false;
 const account=()=>typeof ME!=='undefined'&&ME?.id?String(ME.id):'';
 const active=()=>html.dataset.design==='horizon'&&!!document.body.dataset.role&&!!account();
 const storageKey=id=>(typeof KEY==='string'?KEY:'rm')+'-horizon-v25:'+id;
 function loadOwner(){
   const id=account();
   if(id===owner)return false;
   owner=id;prefs=sanitize(null);
   if(id){try{prefs=sanitize(JSON.parse(localStorage.getItem(storageKey(id))));}catch(_){}}
   return true;
 }
 function persist(){if(owner)try{localStorage.setItem(storageKey(owner),JSON.stringify(prefs));}catch(_){}}
 function resolveTheme(current){loadOwner();if(owner){html.dataset.hzAmbiance=prefs.ambiance;html.dataset.hzDensity=prefs.density;html.dataset.hzMotion=prefs.motion;html.dataset.hzPin=String(prefs.pin);}return prefs.mode==='auto'?(system.matches?'dark':'light'):prefs.mode==='legacy'?current:prefs.mode;}
 function manualTheme(mode){loadOwner();if(owner){prefs.mode=mode;persist();}}
 function tableMobile(original){if(!active())return original;loadOwner();return prefs.table==='cards'?true:prefs.table==='table'?false:original;}
 function apply(){
   if(!active()){for(const k of ['hzAmbiance','hzDensity','hzMotion','hzPin'])delete html.dataset[k];return;}
   html.dataset.hzAmbiance=prefs.ambiance;html.dataset.hzDensity=prefs.density;
   html.dataset.hzMotion=prefs.motion;html.dataset.hzPin=String(prefs.pin);
 }
 function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
 function button(text,action,key='',title=text){const n=node('button','hza-button',text);n.type='button';n.dataset.hzaAction=action;n.dataset.hzaKey=key;n.title=title;n.setAttribute('aria-label',title);return n;}
 function choices(name,options,value){
   const p=node('div','hza-choices');
   options.forEach(([id,label])=>{const b=button(label,'set',name+':'+id);b.setAttribute('aria-pressed',String(value===id));p.append(b);});
   return p;
 }
 function section(title,...elements){const s=node('section','hza-section');s.append(node('h3','',title),...elements);return s;}
 function dialog(id,title){
   const d=node('dialog','hza-dialog');d.id=id;d.setAttribute('aria-label',title);
   const heading=node('header','hza-dialog-heading');heading.append(node('h2','',title),button('×','close','', 'Fermer'));
   const body=node('div','hza-dialog-body');d.append(heading,body);document.body.append(d);
   d.addEventListener('click',e=>{if(e.target===d)d.close();});return {d,body};
 }
 const control=dialog('hzaControl','Centre de contrôle'), widgets=dialog('hzaWidgets','Personnaliser le dashboard'), full=dialog('hzaFull','Graphique agrandi');
 const toast=node('div','hza-toast');toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.hidden=true;document.body.append(toast);
 const trigger=button('☷','control','','Centre de contrôle');trigger.id='hzaControlTrigger';trigger.hidden=true;
 const header=$('.header-actions');if(header)header.insertBefore(trigger,$('#reactUserMenu')||null);
 function notify(message){clearTimeout(toastTimer);toast.textContent=message;toast.hidden=false;toastTimer=setTimeout(()=>{toast.hidden=true},2500);}
 function renderControl(){
   const focused=control.body.contains(document.activeElement)?document.activeElement.dataset.hzaKey:null;
   const swatches=choices('ambiance',[['pearl','Pearl'],['midnight','Midnight'],['nature','Nature']],prefs.ambiance);swatches.classList.add('hza-swatches');
   const switchPin=button(prefs.pin?'Références épinglées ✓':'Épingler les références','toggle-pin');switchPin.setAttribute('aria-pressed',String(prefs.pin));
   const links=node('div','hza-choices');
   links.append(button('⌕ Recherche','legacy','search'),button('☆ Favoris / Récentes','legacy','panel'),button('⛶ Focus','legacy','focus'));
   control.body.replaceChildren(
     section('Ambiance Horizon',swatches),
     section('Luminosité',choices('mode',[['light','Clair'],['dark','Sombre'],['auto','Auto']],prefs.mode==='legacy'?resolveTheme(typeof TH==='string'?TH:'light'):prefs.mode)),
     section('Densité',choices('density',[['compact','Compact'],['standard','Standard'],['comfortable','Confort']],prefs.density)),
     section('Tableaux de production',choices('table',[['auto','Auto'],['table','Tableau'],['cards','Fiches']],prefs.table),switchPin),
     section('Accessibilité',choices('motion',[['system','Selon le système'],['reduced','Animations réduites']],prefs.motion)),
     section('Raccourcis',links,button('Personnaliser les widgets','widgets')),
     section('Préférences locales',button('Réinitialiser Horizon','reset'))
   );
   if(focused)all('button',control.body).find(b=>b.dataset.hzaKey===focused)?.focus({preventScroll:true});
 }
 function renderWidgets(){
   const focused=widgets.body.contains(document.activeElement)?document.activeElement.dataset.hzaKey:null;
   const d=$('.hzd-dashboard',main);
   const groups=Object.entries(catalog).map(([group,ids])=>{
     const list=node('div','hza-widget-list');
     prefs.order[group].forEach((id,i)=>{
       if(!ids.includes(id))return;
       const row=node('div','hza-widget-row'),check=node('input');check.type='checkbox';check.checked=!prefs.hidden.includes(id);check.dataset.hzaVisible=id;check.setAttribute('aria-label','Afficher '+labels[id]);
       const label=node('label','hza-widget-label');label.append(check,node('span','',labels[id]));
       const up=button('↑','move',group+':'+id+':-1','Monter '+labels[id]),down=button('↓','move',group+':'+id+':1','Descendre '+labels[id]);
       up.disabled=i===0;down.disabled=i===ids.length-1;row.append(label,up,down);list.append(row);
     });
     return section({metrics:'Indicateurs principaux',insights:'Indicateurs complémentaires',charts:'Graphiques'}[group],list);
   });
   widgets.body.replaceChildren(node('p','hza-hint',d?'Sur ordinateur, glissez les poignées des widgets. Les flèches fonctionnent aussi sur mobile.':'La disposition s’appliquera au prochain affichage du dashboard.'),...groups,button('Restaurer la disposition','reset-widgets'));
   if(focused)all('button',widgets.body).find(b=>b.dataset.hzaKey===focused&&!b.disabled)?.focus({preventScroll:true});
 }
 function openDialog(which){if(!active())return;const other=$('dialog[open]');if(other&&other!==which.d){if(other===control.d||other===widgets.d)other.close();else return;}if(which===control)renderControl();else if(which===widgets)renderWidgets();if(!which.d.open)which.d.showModal();}
 function legacy(action){control.d.close();const b=$('[data-hz-action="'+action+'"]');if(b)b.click();else if(action==='search')$('#horizonSearchTrigger')?.click();}
 function update(name,value){
   const before=JSON.stringify(prefs),oldTable=prefs.table,oldMode=prefs.mode,oldAmbiance=prefs.ambiance;
   prefs=sanitize({...prefs,[name]:value});if(JSON.stringify(prefs)===before)return;
   persist();apply();queue();
   if(name==='mode'||name==='ambiance'){
     if(name==='ambiance'&&value==='midnight')prefs.mode='dark';
     else if(name==='ambiance'&&value!=='midnight'&&oldAmbiance==='midnight'&&oldMode==='dark')prefs.mode='light';
     persist();if(typeof applyTheme==='function')applyTheme();
     if($('.hzd-dashboard',main)&&typeof render==='function')render();
   }
   if(name==='table'&&oldTable!==prefs.table&&typeof render==='function'&&['triret','rebut','mois'].includes(typeof tab==='string'?tab:''))render();
   if(control.d.open)renderControl();notify('Préférence Horizon enregistrée.');
 }
 function reorder(group,id,target){
   const arr=prefs.order[group];if(!arr||!arr.includes(id)||!arr.includes(target)||id===target)return;
   const i=arr.indexOf(id),j=arr.indexOf(target);arr.splice(i,1);arr.splice(j,0,id);
   persist();applyBoard();if(widgets.d.open)renderWidgets();notify('Disposition enregistrée.');
 }
 function arrange(el,group,id){
   el.dataset.hzaWidget=id;el.dataset.hzaGroup=group;
   const index=prefs.order[group].indexOf(id);el.style.order=String(index);
   el.classList.toggle('hza-widget-hidden',prefs.hidden.includes(id));
   if(!$('.hza-widget-actions',el)){
     const bar=node('div','hza-widget-actions');const handle=button('⠿','drag-handle',id,'Déplacer '+labels[id]);handle.draggable=true;handle.dataset.hzaDrag=id;
     bar.append(handle);if(group==='charts')bar.append(button('⛶','expand',id,'Agrandir '+labels[id]));el.prepend(bar);
   }
 }
 function applyBoard(){
   const d=$('.hzd-dashboard',main);if(!d)return;
   if(!boardBar||!boardBar.isConnected||!d.contains(boardBar)){
     boardBar=node('div','hza-dashboard-tools');boardBar.append(button('☷ Personnaliser','widgets','', 'Personnaliser les indicateurs et graphiques'));d.prepend(boardBar);
   }
   const metrics=all('.hzd-metric',d),insights=all('.hzd-insight',d);
   metrics.forEach((el,i)=>arrange(el,'metrics',catalog.metrics[i]));
   insights.forEach((el,i)=>arrange(el,'insights',catalog.insights[i]));
   all('.hzd-chart',d).forEach(el=>{const id=el.dataset.hzdId;if(labels[id])arrange(el,'charts',id);});
   const tiles=$('.hzd-tiles',d),insightGrid=$('.hzd-insights',d),chartGrid=$('.hzd-chart-grid',d);
   tiles?.classList.toggle('hza-all-hidden',metrics.length>0&&metrics.every(e=>e.classList.contains('hza-widget-hidden')));
   insightGrid?.classList.toggle('hza-all-hidden',insights.length>0&&insights.every(e=>e.classList.contains('hza-widget-hidden')));
   chartGrid?.parentElement.classList.toggle('hza-all-hidden',!!chartGrid&&all('.hzd-chart',chartGrid).every(e=>e.classList.contains('hza-widget-hidden')));
 }
 function applyTable(){
   const page=typeof tab==='string'?tab:'';
   if(!['triret','rebut','mois'].includes(page))return;
   const table=$('.tb-card table.tb',main),cards=$('.m-record-list',main);
   if(!table&&!cards)return;
   if(!tableBar||!tableBar.isConnected){
     tableBar=node('div','hza-table-tools');tableBar.append(node('div','hza-table-mode'),button('Filtres','filter'),button('Actions','actions'));
     const anchor=$('.tb-card,.m-record-list',main);anchor.before(tableBar);
   }
   const view=table?'table':'cards';
   if(tableBar.dataset.view!==view){$('.hza-table-mode',tableBar).replaceChildren(choices('table',[['table','▤ Tableau'],['cards','▦ Fiches']],view));tableBar.dataset.view=view;}
   const filters=$('.tb-filter-panel',main),actions=$('.tb-actions-panel,.m-actions',main);
   $('button[data-hza-action="filter"]',tableBar).hidden=!filters;
   $('button[data-hza-action="actions"]',tableBar).hidden=!actions;
   
 }
 function expand(id){
   const card=$('.hzd-chart[data-hzd-id="'+id+'"]',main);if(!card)return;
   const anchor=node('div','hza-chart-placeholder');card.before(anchor);
   expanded={card,anchor,focus:document.activeElement};
   full.body.replaceChildren(card);full.d.showModal();
   requestAnimationFrame(()=>window.Chart?.getChart?.($('canvas',card))?.resize());
 }
 function collapse(){
   if(!expanded)return;
   const {card,anchor,focus}=expanded;expanded=null;
   if(anchor.isConnected){anchor.replaceWith(card);requestAnimationFrame(()=>window.Chart?.getChart?.($('canvas',card))?.resize());}
   else card.remove();
   if(focus?.isConnected)focus.focus({preventScroll:true});
 }
 full.d.addEventListener('close',collapse);
 function sync(){
   frame=0;const changedOwner=loadOwner();const on=active();trigger.hidden=!on;
   if(changedOwner){[control,widgets,full].forEach(x=>{if(x.d.open)x.d.close()});toast.hidden=true;}
   if(!on){if(lastActive){[control,widgets,full].forEach(x=>{if(x.d.open)x.d.close()});toast.hidden=true;apply();}lastActive=false;return;}
   const initial=!lastActive;lastActive=true;apply();
   if(initial&&typeof TH==='string'&&resolveTheme(TH)!==TH&&typeof applyTheme==='function'){
     applyTheme();if($('.hzd-dashboard',main)&&typeof render==='function')render();
   }
   if(expanded&&!expanded.anchor.isConnected&&full.d.open)full.d.close();
   applyTable();applyBoard();
 }
 function queue(){if(!frame)frame=requestAnimationFrame(sync);}
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-hza-action]');if(!b||!active()||b.disabled)return;
   e.preventDefault();e.stopPropagation();
   const key=b.dataset.hzaKey,action=b.dataset.hzaAction;
   switch(action){
     case 'control':openDialog(control);break;
     case 'widgets':openDialog(widgets);break;
     case 'close':b.closest('dialog')?.close();break;
     case 'legacy':legacy(key);break;
     case 'set':{const [k,v]=key.split(':');update(k,v);break;}
     case 'toggle-pin':update('pin',!prefs.pin);break;
     case 'move':{const [group,id,delta]=key.split(':'),arr=prefs.order[group],i=arr.indexOf(id);reorder(group,id,arr[i+Number(delta)]);break;}
     case 'expand':if(!full.d.open)expand(key);break;
     case 'filter':case 'actions':{const target=$(action==='filter'?'.tb-filter-panel':'.tb-actions-panel,.m-actions',main);if(target){target.open=true;target.scrollIntoView({block:'nearest'});$('summary',target)?.focus({preventScroll:true});}break;}
     case 'reset-widgets':prefs.hidden=[];prefs.order=sanitize(null).order;persist();applyBoard();renderWidgets();notify('Disposition restaurée.');break;
     case 'reset':prefs=sanitize(null);persist();apply();if(typeof applyTheme==='function')applyTheme();if(typeof render==='function')render();renderControl();notify('Préférences restaurées.');break;
   }
 },true);
 document.addEventListener('change',e=>{
   const id=e.target.dataset.hzaVisible;if(!active()||!validIds.includes(id))return;
   prefs.hidden=prefs.hidden.filter(x=>x!==id);if(!e.target.checked)prefs.hidden.push(id);persist();applyBoard();notify('Disposition enregistrée.');
 });
 document.addEventListener('dragstart',e=>{const b=e.target.closest('[data-hza-drag]');if(!active()||!b)return;const w=b.closest('[data-hza-widget]');drag={id:w.dataset.hzaWidget,group:w.dataset.hzaGroup};e.dataTransfer.setData('text/plain',drag.id);e.dataTransfer.effectAllowed='move';});
 document.addEventListener('dragover',e=>{const w=e.target.closest('[data-hza-widget]');if(drag&&w?.dataset.hzaGroup===drag.group){e.preventDefault();e.dataTransfer.dropEffect='move';w.classList.add('hza-drop-target');}});
 document.addEventListener('dragleave',e=>{const w=e.target.closest('[data-hza-widget]');if(w&&!w.contains(e.relatedTarget))w.classList.remove('hza-drop-target');});
 function clearDrag(){drag=null;all('.hza-drop-target').forEach(w=>w.classList.remove('hza-drop-target'));}
 document.addEventListener('drop',e=>{const w=e.target.closest('[data-hza-widget]');if(drag&&w?.dataset.hzaGroup===drag.group){e.preventDefault();reorder(drag.group,drag.id,w.dataset.hzaWidget);}clearDrag();});
 document.addEventListener('dragend',clearDrag);
 document.addEventListener('keydown',e=>{if(!active()||e.defaultPrevented||e.isComposing||e.target.matches?.('input,textarea,select,[contenteditable=true]'))return;
   if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='e'&&!$('dialog[open]')){e.preventDefault();openDialog(control);}
 });
 // Render canvases only when near the viewport; discarded renders never create charts.
 const pending=new Map();
 const currentCanvas=n=>n.isConnected&&active()&&(main.contains(n)||(expanded?.card.contains(n)&&expanded.anchor.isConnected));
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
   for(const entry of entries){const n=entry.target;if(entry.isIntersecting){const run=pending.get(n);observer.unobserve(n);pending.delete(n);n.closest('.hzd-plot')?.classList.remove('hza-chart-loading');if(currentCanvas(n))run?.();}}
 },{rootMargin:'220px'}):null;
 function scheduleChart(canvas,draw){
   if(!canvas?.isConnected)return;
   if(!observer){if(currentCanvas(canvas))draw();return;}
   canvas.closest('.hzd-plot')?.classList.add('hza-chart-loading');
   pending.set(canvas,draw);observer.observe(canvas);
 }
 function prune(){for(const n of pending.keys())if(!currentCanvas(n)){observer?.unobserve(n);pending.delete(n);}}
 const changes=new MutationObserver(records=>{
   if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!(n.matches?.('[class^="hza-"]')||n.closest?.('[class^="hza-"]'))))){prune();queue();}
 });
 changes.observe(main,{childList:true,subtree:true});changes.observe(html,{attributes:true,attributeFilter:['data-design','data-theme']});changes.observe(document.body,{attributes:true,attributeFilter:['data-role']});
 system.addEventListener?.('change',()=>{if(active()&&prefs.mode==='auto'){if(typeof applyTheme==='function')applyTheme();if($('.hzd-dashboard',main)&&typeof render==='function')render();}});
 narrow.addEventListener?.('change',queue);window.addEventListener('resize',queue,{passive:true});
 window.HorizonAdaptive=Object.freeze({active,resolveTheme,manualTheme,tableMobile,scheduleChart,openControl:()=>openDialog(control),openWidgets:()=>openDialog(widgets),sanitize});
 queue();
})();
