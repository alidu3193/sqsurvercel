/* Horizon workspace, presentation only.
   No business API calls, no writes to business state, no permission overrides.
   Navigation is delegated to the ORIGINAL sidebar buttons / validated handlers.
   The React component trees contain navigation only; main remains legacy-owned. */
(() => {
    'use strict';
    const $id = id => document.getElementById(id);
    const html = document.documentElement, body = document.body, main = document.querySelector('main');
    const hosts = {nav:$id('horizonNavigation'),work:$id('horizonWorkspace'),panel:$id('horizonPanel'),dock:$id('horizonDock')};
    const brand = $id('horizonBrand'), trigger = $id('horizonSearchTrigger'), progress = $id('horizonProgress');
    const dialog = $id('horizonSearch'), searchInput = $id('hzSearchInput'), resultsHost = $id('hzSearchResults');
    if (!main || Object.values(hosts).some(x=>!x) || !brand || !trigger || !progress || !dialog || !searchInput || !resultsHost) return;

    const groups = [
        {id:'production',label:'Production',icon:'◫',keys:['triret','rebut']},
        {id:'synthese',label:'Synthèse',icon:'▥',keys:['mois','dashm']},
        {id:'logistique',label:'Logistique',icon:'▣',keys:[]},
        {id:'references',label:'Références',icon:'⌕',keys:['faux','ref']},
        {id:'administration',label:'Administration',icon:'◉',keys:['sess']}
    ];
    const titles = {triret:'Tri / Retouche',rebut:'Rebut',mois:'Synthèse mensuelle',dashm:'Dashboard mensuel',faux:'Correcteur de références',ref:'Référentiel DATAS',sess:'Gestion des sessions'};
    const compact = {triret:'Tri / Ret',rebut:'Rebut',mois:'Synthèse',dashm:'Dashboard',faux:'Correcteur',ref:'DATAS',sess:'Sessions'};
    const roots = new Map(), signatures = new Map();
    let owner = '', favorites = [], tabs = [], history = [], historyIndex = -1, historyTarget = null;
    let panelOpen = false, focusMode = false, active = false, frame = 0, lastRoute = '', lastView = '';
    let busyTimer = 0, busyKey = '', searchIndex = 0, commands = [], upgradeAttempts = 0, upgradeTimer = 0;
    let searchFrame = 0, searchReturnFocus = null, referenceQuery = '', pendingScrollView = '', fullscreenOwned = false;
    const scrollStates = new Map(), lastLogi = new Map();

    const isHorizon = () => html.dataset.design === 'horizon' && !!body.dataset.role;
    const ownerKey = () => typeof ME !== 'undefined' && ME && ME.id ? String(ME.id) : '';
    const currentKey = () => typeof tab === 'string' ? tab : '';
    const groupFor = key => groups.find(g=>g.keys.includes(key)||(g.id==='logistique' && key.startsWith('logi:')));
    const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').trim();
    const allow = key => !!key && typeof canTab==='function' && canTab(key);
    const originalLinks = () => [...document.querySelectorAll('#nav button[data-tab]')];
    function getRoutes() {
        const seen = new Set();
        return originalLinks().flatMap(button => {
            const key=button.dataset.tab, g=groupFor(key||'');
            if(!g || seen.has(key) || !allow(key)) return [];
            seen.add(key);
            const name=titles[key] || button.textContent.trim().replace(/^[^\p{L}\p{N}]+/u,'').trim() || key;
            return [{key, label:name, short:compact[key]||name, group:g.id, icon:g.icon}];
        });
    }
    const routeFor = (key, routes=getRoutes()) => routes.find(r=>r.key===key);
    function storedFavorites(routes) {
        let value;
        try {value=JSON.parse(localStorage.getItem(KEY+'-horizon-favorites:'+owner));} catch (_) {}
        if(Array.isArray(value)) return [...new Set(value.filter(k=>typeof k==='string'))].slice(0,8);
        const defaults=['triret','dashm','rebut',routes.find(r=>r.group==='logistique')?.key].filter(k=>routeFor(k,routes));
        return defaults.length ? defaults : routes.slice(0,3).map(r=>r.key);
    }
    function persistFavorites() {
        if(!owner)return;
        try {localStorage.setItem(KEY+'-horizon-favorites:'+owner, JSON.stringify(favorites));} catch (_) {}
    }
    function resetSession() {
        owner='';favorites=[];tabs=[];history=[];historyIndex=-1;historyTarget=null;lastRoute='';lastView='';
        panelOpen=false;focusMode=false;referenceQuery='';pendingScrollView='';scrollStates.clear();lastLogi.clear();signatures.clear();
        body.classList.remove('hz-panel-open','hz-focus');
    }
    function ensureOwner(routes) {
        const next=ownerKey();
        if(next===owner)return;
        resetSession();owner=next;if(owner)favorites=storedFavorites(routes);
    }
    function tableWrapper(){return main.querySelector('.tb-card,.logi-table-wrap,.wrap');}
    function viewKey() {
        const key=currentKey();
        if(key.startsWith('logi:') && typeof logiContext!=='undefined' && logiContext.locationId===key.slice(5)){
            return key+'|'+(logiContext.containerId||'')+'|'+(logiContext.boxId||'');
        }
        return key;
    }
    function captureScroll() {
        if(!active || !lastView || viewKey()!==lastView)return;
        const wrap=tableWrapper();
        scrollStates.set(lastView,{top:wrap?.scrollTop||0,left:wrap?.scrollLeft||0,y:window.scrollY||0});
        if(scrollStates.size>40)scrollStates.delete(scrollStates.keys().next().value);
    }
    function restoreScroll(key) {
        const state=scrollStates.get(key)||{top:0,left:0,y:0};
        /* Legacy render also restores scroll. Run after that frame and only
           if the user is still on the same view. */
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
            if(!active || viewKey()!==key)return;
            const ref=main.querySelector('#rt'), cards=main.querySelector('#refCards');
            if(currentKey()==='ref' && ((ref&&!ref.querySelector('tr'))||(cards&&!cards.children.length))){pendingScrollView=key;return;}
            pendingScrollView='';const wrap=tableWrapper();if(wrap){wrap.scrollTop=state.top;wrap.scrollLeft=state.left;}
            window.scrollTo({top:state.y,behavior:'auto'});
        }));
    }
    function rememberLogistics() {
        const key=currentKey();
        if(!key.startsWith('logi:') || typeof logiContext==='undefined' || logiContext.locationId!==key.slice(5))return;
        lastLogi.set(key,{locationId:logiContext.locationId,containerId:logiContext.containerId||null,boxId:logiContext.boxId||null});
    }
    function resumeLogistics(key, context) {
        if(!context || currentKey()!==key || !allow(key) || context.locationId!==key.slice(5))return;
        // Reopen only still-existing targets using their original handlers.
        if(context.boxId && typeof logiFindBox==='function' && typeof logiOpenBox==='function'){
            const found=logiFindBox(context.boxId);
            if(found?.locationId===context.locationId){logiOpenBox(context.locationId,context.boxId,found.container?.id||null);return;}
        }
        if(context.locationId==='yard' && context.containerId && typeof logiOpenContainer==='function' &&
            typeof S!=='undefined' && (S.logi?.containers||[]).some(c=>c.id===context.containerId)){
            logiOpenContainer(context.containerId);
        }
    }
    function beginProgress(key) {
        clearTimeout(busyTimer);busyKey=key;progress.hidden=false;main.setAttribute('aria-busy','true');
        busyTimer=setTimeout(endProgress,6500);
    }
    function endProgress() {
        clearTimeout(busyTimer);busyKey='';progress.hidden=true;main.removeAttribute('aria-busy');
    }
    function maybeEndProgress() {
        if(!busyKey || currentKey()!==busyKey)return;
        if(busyKey==='ref'){
            const table=main.querySelector('#rt'), cards=main.querySelector('#refCards');
            if((table&&!table.querySelector('tr')) || (cards&&!cards.children.length))return;
        }
        requestAnimationFrame(()=>{if(busyKey && currentKey()===busyKey)endProgress();});
    }
    function go(key, options={}) {
        const route=routeFor(key);
        if(!active || !route || !allow(key))return false;
        const button=originalLinks().find(b=>b.dataset.tab===key);
        if(!button)return false;
        const same=currentKey()===key;
        if(same && !options.plan){queueSync();return true;}
        captureScroll();rememberLogistics();
        const resume=options.plan ? null : lastLogi.get(key);
        if(!same)beginProgress(key);
        // Click the exact existing UI control, including original permission
        // and navigation handlers. Never assign to tab, SEL, or business data.
        button.click();
        if(currentKey()!==key){endProgress();queueSync();return false;}
        if(!same && resume && key.startsWith('logi:'))resumeLogistics(key,resume);
        queueSync();return true;
    }
    function recordRoute(key,routes) {
        if(!routeFor(key,routes) || key===lastRoute)return;
        if(historyTarget!==null && history[historyTarget]===key)historyIndex=historyTarget;
        else {
            history=history.slice(0,historyIndex+1);
            history.push(key);if(history.length>40)history.shift();historyIndex=history.length-1;
        }
        historyTarget=null;
        if(!tabs.includes(key)){tabs.push(key);if(tabs.length>10)tabs.shift();}
        lastRoute=key;
    }
    function historyPosition(direction,routes=getRoutes()) {
        for(let i=historyIndex+direction;i>=0&&i<history.length;i+=direction){
            if(history[i]!==currentKey() && routeFor(history[i],routes))return i;
        }
        return -1;
    }
    function moveHistory(direction) {
        const pos=historyPosition(direction);
        if(pos<0)return;
        historyTarget=pos;if(!go(history[pos]))historyTarget=null;
    }
    function flipFavorite(key) {
        if(!routeFor(key))return;
        if(favorites.includes(key))favorites=favorites.filter(k=>k!==key);
        else {if(favorites.length>=8)favorites.shift();favorites.push(key);}
        persistFavorites();queueSync();
    }
    function closeTab(key) {
        const next=tabs.filter(k=>k!==key && routeFor(k));
        if(!next.length)return;
        if(currentKey()===key && !go(next[next.length-1]))return;
        tabs=next;queueSync();
    }
    function togglePanel() {
        if(!active)return;
        if(focusMode){focusMode=false;exitOwnedFullscreen();}
        panelOpen=!panelOpen;queueSync();
    }
    function exitOwnedFullscreen() {
        if(fullscreenOwned && document.fullscreenElement===html)document.exitFullscreen?.().catch(()=>{});
        fullscreenOwned=false;
    }
    function toggleFocus() {
        if(!active)return;
        focusMode=!focusMode;
        if(focusMode){
            panelOpen=false;
            if(!document.fullscreenElement && html.requestFullscreen){
                try{const request=html.requestFullscreen();if(request?.then)request.then(()=>{
                    if(focusMode && active && document.fullscreenElement===html)fullscreenOwned=true;
                    else if(document.fullscreenElement===html)document.exitFullscreen?.().catch(()=>{});
                }).catch(()=>{});}catch(_){}
            }
        }else exitOwnedFullscreen();
        queueSync();
    }
    function getCrumbs() {
        const crumb=main.querySelector('.logi-crumb');
        if(!crumb)return [];
        return [...crumb.querySelectorAll('button,b')].map((node,i)=>({text:node.textContent.trim().replace(/^←\s*/,''),index:i,link:node.tagName==='BUTTON'})).filter(c=>c.text);
    }
    function clickCrumb(index) {
        const node=main.querySelector('.logi-crumb')?.querySelectorAll('button,b')[Number(index)];
        if(node?.tagName==='BUTTON'){captureScroll();node.click();queueSync();}
    }
    function findFilter() {
        return main.querySelector('.tb-filter-panel') || main.querySelector('#rq,#logiFilterQInput,.ss-search');
    }
    function openFilter() {
        const target=findFilter();if(!target)return;
        if(target.tagName==='DETAILS')target.open=true;
        target.scrollIntoView({block:'nearest',behavior:'auto'});
        const input=target.matches('input')?target:target.querySelector('input,select,summary');
        input?.focus({preventScroll:true});
    }

    /* Shared view components. React is used when already available; the native
       equivalent enhances the same UI instantly and offline. */
    function nativeH(tag, props, ...children) {
        const node=document.createElement(tag);
        for(const [key,value] of Object.entries(props||{})){
            if(value==null || key==='key')continue;
            if(key==='className')node.className=value;
            else if(key==='disabled')node.disabled=!!value;
            else node.setAttribute(key,String(value));
        }
        for(const child of children.flat(Infinity))if(child!=null&&child!==false)node.append(child instanceof Node ? child : String(child));
        return node;
    }
    function button(h, action, key, cls, title, children, props={}) {
        return h('button',{key:action+':'+key,type:'button',className:cls,'data-hz-action':action,'data-hz-key':key,title,...props},children);
    }
    const icon=(h,text)=>h('span',{className:'hz-group-icon','aria-hidden':'true'},text);
    function tool(h,id,key,glyph,label,props={}) {
        return button(h,id,key,'hz-tool',label,[h('span',{className:'hz-tool-icon','aria-hidden':'true'},glyph),h('span',{className:'hz-tool-label'},label)],{'aria-label':label,...props});
    }
    function navView(h,s) {
        const activeGroup=groupFor(s.key)?.id;
        return h('div',{},
            h('nav',{className:'hz-nav-groups','aria-label':'Espaces de travail'},groups.filter(g=>s.routes.some(r=>r.group===g.id)).map(g=>
                button(h,'group',g.id,'hz-group',g.label,[icon(h,g.icon),g.label],{'aria-pressed':g.id===activeGroup}))),
            h('nav',{className:'hz-nav-pages','aria-label':'Pages de cet espace'},s.routes.filter(r=>r.group===activeGroup).map(r=>
                button(h,'page',r.key,'hz-page',r.label,r.label,{'aria-current':r.key===s.key?'page':undefined})))
        );
    }
    function workspaceView(h,s) {
        const route=routeFor(s.key,s.routes), group=groupFor(s.key), currentCrumb=s.crumbs.at(-1);
        const heading=currentCrumb && !currentCrumb.link ? currentCrumb.text : (route?.label||'Espace de travail');
        const crumbEls=[h('span',{key:'group'},group?.label||'Espace de travail')];
        if(route){
            crumbEls.push(h('span',{key:'sep','aria-hidden':'true'},'›'));
            crumbEls.push(s.crumbs.length ? button(h,'plan',route.key,'','Revenir à '+route.label,route.label) : h('span',{key:'page','aria-current':'page'},route.label));
        }
        s.crumbs.forEach((c,i)=>{
            if(i===0 && c.link && route && normalize(c.text)===normalize(route.label))return;
            crumbEls.push(h('span',{key:'sep'+i,'aria-hidden':'true'},'›'));
            crumbEls.push(c.link?button(h,'crumb',String(c.index),'',c.text,c.text):h('span',{key:'crumb'+i,'aria-current':'location'},c.text));
        });
        const isFav=s.favorites.includes(s.key);
        return h('div',{},
            h('div',{className:'hz-workspace-top'},
                h('div',{className:'hz-heading-col'},h('nav',{className:'hz-crumbs','aria-label':'Fil d’Ariane'},crumbEls),h('h1',{className:'hz-title'},heading)),
                h('div',{className:'hz-tools'},
                    tool(h,'back','','‹','Précédent',{disabled:!s.back}),
                    tool(h,'forward','','›','Suivant',{disabled:!s.forward}),
                    route?tool(h,'favorite',s.key,isFav?'★':'☆',isFav?'Retirer des favoris':'Ajouter aux favoris',{'aria-pressed':isFav}):null,
                    tool(h,'panel','','☷','Panneau',{'aria-pressed':s.panel}),
                    tool(h,'focus','','⛶',s.focus?'Quitter le plein écran':'Plein écran',{'aria-pressed':s.focus})
                )
            ),
            h('nav',{className:'hz-tabs','aria-label':'Onglets de travail'},s.tabs.map(key=>{
                const r=routeFor(key,s.routes);if(!r)return null;
                return h('div',{key,className:'hz-tab'+(key===s.key?' active':'')},
                    button(h,'go',key,'hz-tab-title',r.label,r.label,{'aria-current':key===s.key?'page':undefined}),
                    s.tabs.length>1?button(h,'close-tab',key,'hz-tab-close','Fermer '+r.label,'×',{'aria-label':'Fermer '+r.label}):null);
            }))
        );
    }
    function dockView(h,s) {
        const pins=s.favorites.map(k=>routeFor(k,s.routes)).filter(Boolean);
        return h('div',{className:'hz-dock-items'},
            h('div',{className:'hza-dock-pins'},pins.map(r=>button(h,'go',r.key,'hz-dock-item',r.label,[icon(h,r.icon),h('span',{},r.short)],{'aria-current':r.key===s.key?'page':undefined}))),
            pins.length?h('span',{className:'hz-dock-divider','aria-hidden':'true'}):null,
            h('div',{className:'hza-dock-actions'},
                button(h,'search','','hz-dock-item','Accès rapide',[icon(h,'⌕'),h('span',{},'Recherche')]),
                button(h,'panel','','hz-dock-item','Favoris et raccourcis',[icon(h,'☷'),h('span',{},'Espace')],{'aria-pressed':s.panel}),
                button(h,'control','','hz-dock-item','Centre de contrôle',[icon(h,'⚙'),h('span',{},'Réglages')]))
        );
    }
    function panelView(h,s) {
        const pins=s.favorites.map(k=>routeFor(k,s.routes)).filter(Boolean);
        const recent=[...new Set([...s.history].reverse())].filter(k=>k!==s.key&&routeFor(k,s.routes)).slice(0,6);
        return h('div',{},
            h('div',{className:'hz-panel-header'},h('h2',{},'Espace de travail'),tool(h,'panel-close','','×','Fermer')),
            h('section',{className:'hz-panel-section'},tool(h,'control','','⚙','Centre de contrôle'),tool(h,'widgets','','▦','Personnaliser le dashboard')),
            h('section',{className:'hz-panel-section'},h('h3',{},'Favoris'),
                pins.length?pins.map(r=>h('div',{key:r.key,className:'hz-panel-item'},
                    button(h,'go',r.key,'hz-panel-link',r.label,[icon(h,r.icon),r.label]),
                    tool(h,'favorite',r.key,'×','Retirer '+r.label))):h('p',{className:'hz-panel-empty'},'Épinglez une page avec l’étoile pour l’ajouter au dock.'),
                routeFor(s.key,s.routes)&&!s.favorites.includes(s.key)?tool(h,'favorite',s.key,'☆','Épingler la page'):null),
            h('section',{className:'hz-panel-section'},h('h3',{},'Pages récentes'),
                recent.length?recent.map(key=>{const r=routeFor(key,s.routes);return button(h,'go',key,'hz-panel-link',r.label,[icon(h,r.icon),r.label]);}):h('p',{className:'hz-panel-empty'},'Les pages visitées pendant cette session apparaîtront ici.')),
            s.hasFilter?h('section',{className:'hz-panel-section'},h('h3',{},'Page actuelle'),button(h,'filter','','hz-panel-link','Ouvrir les filtres',[icon(h,'⌕'),'Ouvrir les filtres / recherche'])):null,
            h('section',{className:'hz-panel-section'},h('h3',{},'Raccourcis clavier'),
                [['Accès rapide','Ctrl / ⌘ K'],['Page précédente / suivante','Alt ← / →'],['Ouvrir un favori','Alt 1–8'],['Plein écran','Ctrl / ⌘ ⇧ Entrée']].map(([l,k])=>h('div',{key:l,className:'hz-panel-shortcut'},h('span',{},l),h('kbd',{},k))))
        );
    }
    const views={nav:navView,work:workspaceView,panel:panelView,dock:dockView};
    function stablePart(part,s) {
        if(part==='nav')return [s.key,s.routes];
        if(part==='work')return [s.key,s.routes,s.tabs,s.crumbs,s.favorites.includes(s.key),s.back,s.forward,s.panel,s.focus];
        if(part==='dock')return [s.key,s.routes,s.favorites,s.panel];
        return [s.key,s.routes,s.favorites,s.history,s.hasFilter];
    }
    function renderPart(part,s,force=false) {
        const host=hosts[part], signature=JSON.stringify(stablePart(part,s));
        if(!force&&signatures.get(part)===signature)return;
        signatures.set(part,signature);
        const root=roots.get(part);
        if(root)root.render(views[part]((tag,props,...children)=>window.React.createElement(tag,props,...children.flat(Infinity)),s));
        else {
            const focused=host.contains(document.activeElement)?document.activeElement:null;
            const action=focused?.dataset.hzAction,key=focused?.dataset.hzKey;
            host.replaceChildren(views[part](nativeH,s));
            if(action){[...host.querySelectorAll('[data-hz-action]')].find(b=>b.dataset.hzAction===action&&b.dataset.hzKey===key)?.focus({preventScroll:true});}
        }
    }
    function state(routes=getRoutes()){
        return {routes,key:currentKey(),tabs:tabs.filter(k=>routeFor(k,routes)),history:[...history],favorites:[...favorites],
            back:historyPosition(-1,routes)>=0,forward:historyPosition(1,routes)>=0,panel:panelOpen,focus:focusMode,crumbs:getCrumbs(),hasFilter:!!findFilter()};
    }
    function tryReact() {
        if(!active || roots.size || upgradeTimer)return;
        if(!window.React || !window.ReactDOM?.createRoot){
            if(upgradeAttempts++<34)upgradeTimer=setTimeout(()=>{upgradeTimer=0;tryReact();},450);
            return;
        }
        if(Object.values(hosts).some(host=>host.contains(document.activeElement))){
            upgradeTimer=setTimeout(()=>{upgradeTimer=0;tryReact();},500);return;
        }
        for(const [part,host] of Object.entries(hosts))roots.set(part,window.ReactDOM.createRoot(host));
        const s=state();for(const part of Object.keys(hosts))renderPart(part,s,true);
    }
    function sync() {
        frame=0;const now=isHorizon(),was=active;active=now;
        if(!now){
            if(fullscreenOwned)exitOwnedFullscreen();
            [brand,trigger,hosts.nav,hosts.work,hosts.panel,hosts.dock,progress].forEach(el=>el.hidden=true);
            body.classList.remove('hz-panel-open','hz-focus');
            if(dialog.open)dialog.close();
            if(busyKey)endProgress();
            if(!body.dataset.role)resetSession();
            return;
        }
        const routes=getRoutes();ensureOwner(routes);
        [brand,trigger,hosts.nav,hosts.work,hosts.dock].forEach(el=>el.hidden=false);
        hosts.panel.hidden=!panelOpen||focusMode;
        body.classList.toggle('hz-panel-open',panelOpen&&!focusMode);
        body.classList.toggle('hz-focus',focusMode);
        const key=currentKey();recordRoute(key,routes);rememberLogistics();
        const nextView=viewKey();
        if(lastView!==nextView){lastView=nextView;pendingScrollView='';restoreScroll(nextView);}
        else if(pendingScrollView===nextView && (main.querySelector('#rt tr')||main.querySelector('#refCards > *')))restoreScroll(nextView);
        const s=state(routes);renderPart('nav',s,!was);renderPart('work',s,!was);renderPart('dock',s,!was);
        if(panelOpen&&!focusMode)renderPart('panel',s,!was);
        if(dialog.open)updateSearch(false);
        maybeEndProgress();tryReact();
    }
    function queueSync(){
        // No Horizon view work while Liquid Glass or Évasion are active.
        if(!active && html.dataset.design!=='horizon' && !(owner&&!body.dataset.role))return;
        if(!frame)frame=requestAnimationFrame(sync);
    }

    function searchCommands(){
        const routes=getRoutes(),key=currentKey();
        const pageCommands=routes.map(r=>({kind:'go',key:r.key,label:r.label,description:groupFor(r.key)?.label||'Page',icon:r.icon}));
        const extra=[
            {kind:'focus',key:'',label:focusMode?'Quitter le plein écran':'Plein écran',description:'Affichage du tableau',icon:'⛶',shortcut:'Ctrl ⇧ Entrée'},
            {kind:'panel',key:'',label:'Ouvrir le panneau de travail',description:'Favoris et pages récentes',icon:'☷'},
            {kind:'control',key:'',label:'Centre de contrôle',description:'Apparence · densité · accessibilité · mode automatique',icon:'⚙',shortcut:'Ctrl ⇧ E'},
            {kind:'widgets',key:'',label:'Personnaliser le dashboard',description:'KPI · graphiques · disposition',icon:'▦'},
            ...(routeFor(key,routes)?[{kind:'favorite',key,label:favorites.includes(key)?'Retirer des favoris':'Épingler cette page',description:'Raccourci dans le dock',icon:'☆'}]:[]),
            ...(findFilter()?[{kind:'filter',key:'',label:'Ouvrir les filtres / recherche',description:'Page actuelle',icon:'⌕'}]:[]),
            ...(historyPosition(-1,routes)>=0?[{kind:'back',key:'',label:'Page précédente',description:'Historique de navigation',icon:'‹',shortcut:'Alt ←'}]:[]),
            ...(historyPosition(1,routes)>=0?[{kind:'forward',key:'',label:'Page suivante',description:'Historique de navigation',icon:'›',shortcut:'Alt →'}]:[])
        ];
        const q=normalize(searchInput.value), tokens=q.split(/\s+/).filter(Boolean);
        const recent=[...new Set([...history].reverse())];
        const rank=c=>{
            const label=normalize(c.label), text=normalize(c.label+' '+c.description+' '+(compact[c.key]||''));
            if(tokens.some(t=>!text.includes(t)))return -1;
            if(q)return (label===q?100:label.startsWith(q)?70:label.includes(q)?40:10)+(favorites.includes(c.key)?2:0);
            return (favorites.includes(c.key)?20:0)+(recent.includes(c.key)?10-Math.min(recent.indexOf(c.key),9):0);
        };
        return [...pageCommands,...extra].map(c=>({c,score:rank(c)})).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score).map(x=>x.c).slice(0,32);
    }
    function updateSearch(reset=true) {
        if(!dialog.open)return;
        const items=searchCommands();
        const changed=JSON.stringify(items)!==JSON.stringify(commands);
        if(!reset&&!changed)return;
        commands=items;if(reset)searchIndex=0;else searchIndex=Math.max(0,Math.min(searchIndex,commands.length-1));
        resultsHost.replaceChildren(...(commands.length?commands.map((c,i)=>nativeH('button',{
            type:'button',className:'hz-result',id:'hzResult'+i,role:'option','aria-selected':i===searchIndex,'data-hz-result':i,tabindex:'-1'
        },icon(nativeH,c.icon),nativeH('span',{className:'hz-result-text'},nativeH('strong',{},c.label),nativeH('small',{},c.description)),c.shortcut?nativeH('kbd',{},c.shortcut):null))
            :[nativeH('p',{className:'hz-panel-empty'},'Aucune page ou action accessible ne correspond à cette recherche.')]));
        setSearchIndex(searchIndex,false);
    }
    function setSearchIndex(index,scroll=true) {
        if(!commands.length){searchInput.removeAttribute('aria-activedescendant');return;}
        searchIndex=Math.max(0,Math.min(index,commands.length-1));
        const buttons=[...resultsHost.querySelectorAll('[data-hz-result]')];
        buttons.forEach((b,i)=>b.setAttribute('aria-selected',String(i===searchIndex)));
        searchInput.setAttribute('aria-activedescendant','hzResult'+searchIndex);
        if(scroll)buttons[searchIndex]?.scrollIntoView({block:'nearest'});
    }
    function openSearch() {
        if(!active||dialog.open||document.querySelector('dialog[open]'))return;
        $id('reactUserMenu')?.dispatchEvent(new CustomEvent('close-user-menu'));
        searchReturnFocus=document.activeElement;searchInput.value='';searchIndex=0;commands=[];
        dialog.showModal();searchInput.setAttribute('aria-expanded','true');updateSearch();searchInput.focus();
    }
    function chooseResult(index) {
        const command=commands[index];if(!command)return;
        searchReturnFocus=null;dialog.close();perform(command.kind,command.key);
    }
    function perform(action,key) {
        if(!active)return;
        switch(action){
            case 'go':go(key);break;
            case 'page':go(key,{plan:key===currentKey()&&key.startsWith('logi:')});break;
            case 'group':{const routes=getRoutes();if(groupFor(currentKey())?.id===key)break;const r=routes.find(r=>r.group===key);if(r)go(r.key);break;}
            case 'plan':go(key,{plan:true});break;
            case 'crumb':clickCrumb(key);break;
            case 'favorite':flipFavorite(key);break;
            case 'close-tab':closeTab(key);break;
            case 'back':moveHistory(-1);break;
            case 'forward':moveHistory(1);break;
            case 'panel':togglePanel();break;
            case 'panel-close':panelOpen=false;queueSync();break;
            case 'focus':toggleFocus();break;
            case 'search':openSearch();break;
            case 'filter':openFilter();break;
            case 'control':window.HorizonAdaptive?.openControl();break;
            case 'widgets':window.HorizonAdaptive?.openWidgets();break;
        }
    }
    for(const host of Object.values(hosts))host.addEventListener('click',event=>{
        const b=event.target.closest('button[data-hz-action]');if(!b||!host.contains(b)||b.disabled)return;
        event.stopPropagation();
        $id('reactUserMenu')?.dispatchEvent(new CustomEvent('close-user-menu'));
        if(host===hosts.panel && b.dataset.hzAction==='go' && window.matchMedia?.('(max-width:1049px)').matches)panelOpen=false;
        perform(b.dataset.hzAction,b.dataset.hzKey||'');
    });
    trigger.addEventListener('click',e=>{e.stopPropagation();openSearch();});
    $id('hzCloseSearch')?.addEventListener('click',e=>{e.stopPropagation();dialog.close();});
    dialog.addEventListener('click',e=>{
        e.stopPropagation();
        const b=e.target.closest('[data-hz-result]');if(b)chooseResult(Number(b.dataset.hzResult));else if(e.target===dialog)dialog.close();
    });
    dialog.addEventListener('close',()=>{
        searchInput.setAttribute('aria-expanded','false');searchInput.removeAttribute('aria-activedescendant');
        if(searchReturnFocus?.isConnected)searchReturnFocus.focus({preventScroll:true});searchReturnFocus=null;
    });
    searchInput.setAttribute('role','combobox');searchInput.setAttribute('aria-controls','hzSearchResults');searchInput.setAttribute('aria-expanded','false');
    searchInput.setAttribute('aria-autocomplete','list');resultsHost.setAttribute('role','listbox');
    searchInput.addEventListener('input',()=>{if(searchFrame)cancelAnimationFrame(searchFrame);searchFrame=requestAnimationFrame(()=>{searchFrame=0;updateSearch();});});
    searchInput.addEventListener('keydown',e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setSearchIndex(searchIndex+(e.key==='ArrowDown'?1:-1));}
        else if(e.key==='Enter'){e.preventDefault();chooseResult(searchIndex);}
    });
    document.addEventListener('keydown',e=>{
        if(!active||e.defaultPrevented||e.isComposing)return;
        const editable=e.target?.matches?.('input,textarea,select,[contenteditable="true"]');
        const otherDialog=document.querySelector('dialog[open]');
        if(otherDialog && otherDialog!==dialog)return;
        if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();if(dialog.open)dialog.close();else openSearch();return;}
        if(otherDialog||editable)return;
        if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key==='Enter'){e.preventDefault();toggleFocus();}
        else if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();moveHistory(e.key==='ArrowLeft'?-1:1);}
        else if(e.altKey&&/^[1-8]$/.test(e.key)){const route=favorites.filter(k=>routeFor(k))[Number(e.key)-1];if(route){e.preventDefault();go(route);}}
        else if(e.key==='Escape'&&!$id('auroraAccountPanel')){if(focusMode){focusMode=false;exitOwnedFullscreen();queueSync();}else if(panelOpen){panelOpen=false;queueSync();}}
    });
    // The existing reference view reads this immediately before rendering.
    // It is local presentation memory only, scoped to the current account.
    window.horizonReferenceQuery=()=>{
        if(html.dataset.design!=='horizon'||!ownerKey())return '';
        if(owner===ownerKey())return main.querySelector('#rq')?.value ?? referenceQuery;
        return '';
    };
    main.addEventListener('input',e=>{if(active&&e.target.id==='rq'&&owner===ownerKey())referenceQuery=e.target.value;},true);
    document.addEventListener('fullscreenchange',()=>{
        if(fullscreenOwned && document.fullscreenElement!==html){fullscreenOwned=false;focusMode=false;queueSync();}
    });
    // Capture only presentation state before legacy navigation or a box opens.
    document.addEventListener('click',e=>{if(active&&e.target.closest('#nav button[data-tab],main .logi-box-card,main .logi-crumb,[data-account-action="sessions"]'))captureScroll();},true);
    window.addEventListener('scroll',captureScroll,{passive:true});
    main.addEventListener('scroll',captureScroll,{capture:true,passive:true});
    const observer=new MutationObserver(queueSync);
    observer.observe(html,{attributes:true,attributeFilter:['data-design','data-theme']});
    observer.observe(body,{attributes:true,attributeFilter:['data-role']});
    const legacyNav=$id('nav');if(legacyNav)observer.observe(legacyNav,{childList:true,subtree:true});
    observer.observe(main,{childList:true,subtree:true});
    const who=$id('who');if(who)observer.observe(who,{childList:true,characterData:true,subtree:true});
    queueSync();
})();
