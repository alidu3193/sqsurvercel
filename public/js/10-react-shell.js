/* Aurora account shell: React when available, equivalent native UI immediately.
   Business operations are always delegated to the original handlers. */
(() => {
    const mount = document.getElementById('reactUserMenu');
    if (!mount) return;
    const html = document.documentElement;
    let open = false, root = null, last = '';
    const getState = () => ({
        label: document.getElementById('who')?.textContent.trim() || 'Compte',
        role: document.body.dataset.role || '',
        design: ['evasion','ios-glass','horizon'].includes(html.dataset.design) ? html.dataset.design : 'ios-glass',
        mode: html.dataset.theme === 'dark' ? 'dark' : 'light',
        workbook: typeof SERVER_AUTH_MODE !== 'undefined' && (!SERVER_AUTH_MODE || SERVER_DATA_READY)
    });
    const close = (restoreFocus = false) => {
        if (!open) return;
        open = false; paint();
        if (restoreFocus) requestAnimationFrame(() => mount.querySelector('.react-user-trigger')?.focus());
    };
    const actions = {
        toggle() {open = !open; paint();},
        sessions() {close(); window.openSessionsFromUserMenu?.();},
        import() {close(); if (getState().role === 'master' && getState().workbook) document.getElementById('f')?.click();},
        export() {close(); if (getState().role === 'master' && getState().workbook) exp();},
        logout() {close(); logout();},
        'ios-glass'() {if (getState().design !== 'ios-glass') setDesign('ios-glass'); paint();},
        evasion() {if (getState().design !== 'evasion') setDesign('evasion'); paint();},
        horizon() {if (getState().design !== 'horizon') setDesign('horizon'); paint();},
        light() {if (getState().mode !== 'light') toggleTheme(); paint();},
        dark() {if (getState().mode !== 'dark') toggleTheme(); paint();}
    };
    // Single component tree, used by React and the native (no CDN) renderer.
    function AccountMenu(h, s) {
        const role = s.role === 'master' ? 'Master' : s.role === 'manager' ? 'Manager' : s.role === 'operator' ? 'Opérateur' : 'Compte';
        const initials = s.label.split(/[\s·]+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase() || '•';
        const avatar = () => h('span',{className:'react-user-avatar','aria-hidden':'true'},initials);
        const button = (id, cls, props, ...children) => h('button',{type:'button',className:cls,'data-account-action':id,...props},...children);
        const caption = label => h('div',{className:'react-menu-caption'},label);
        const item = (id, icon, label, cls='') => button(id,'react-menu-action '+cls,{},h('span',{'aria-hidden':'true'},icon),label);
        const swatch = id => h('span',{className:'react-theme-swatch '+id,'aria-hidden':'true'},h('span',{className:'react-swatch-rail'}),h('span',{className:'react-swatch-content'},h('span',{}),h('span',{})));
        const themeCard = (id,title,sub) => button(id,'react-theme-card',{'aria-pressed':s.design===id},swatch(id),h('strong',{},title),h('small',{},sub));
        return h('div',{className:'react-user-menu'},
            button('toggle','react-user-trigger',{'aria-expanded':open,'aria-controls':'auroraAccountPanel','aria-label':'Menu utilisateur'},avatar(),h('span',{className:'react-user-label'},h('strong',{},s.label),h('small',{},role)),h('span',{className:'react-user-chevron','aria-hidden':'true'},open?'⌃':'⌄')),
            open ? h('div',{id:'auroraAccountPanel',className:'react-user-panel',role:'group','aria-label':'Options utilisateur'},
                h('div',{className:'react-user-identity'},avatar(),h('div',{},h('strong',{},s.label),h('small',{},role))),
                s.role==='master' && s.workbook ? caption('Classeur') : null,
                s.role==='master' && s.workbook ? item('import','↑','Importer le classeur') : null,
                s.role==='master' && s.workbook ? item('export','↓','Exporter en Excel') : null,
                s.role==='master'||s.role==='manager' ? item('sessions','◉','Gérer les sessions') : null,
                caption('Apparence'),
                h('div',{className:'react-theme-grid'},themeCard('ios-glass','Liquid Glass','Verre & lumière'),themeCard('evasion','Évasion','Minéral & végétal'),themeCard('horizon','Horizon','Espace de travail')),
                caption('Mode de couleur'),
                h('div',{className:'react-mode-grid'},button('light','react-mode',{'aria-pressed':s.mode==='light'},'☀  Clair'),button('dark','react-mode',{'aria-pressed':s.mode==='dark'},'☾  Sombre')),
                h('div',{className:'react-menu-separator'}),item('logout','↪','Déconnexion','react-menu-logout')
            ) : null
        );
    }
    function nativeH(tag, props, ...children) {
        const node = document.createElement(tag);
        for (const [key,value] of Object.entries(props || {})) {
            if (value == null) continue;
            if (key === 'className') node.className = value;
            else node.setAttribute(key,String(value));
        }
        for (const child of children) if (child != null && child !== false) node.append(child instanceof Node ? child : String(child));
        return node;
    }
    function paint(force = false) {
        const s = getState(), signature = JSON.stringify([s,open]);
        if (!force && last === signature) return;
        last = signature;
        if (root) root.render(AccountMenu(window.React.createElement,s));
        else {
            const focused = mount.contains(document.activeElement) && document.activeElement.dataset.accountAction;
            mount.replaceChildren(AccountMenu(nativeH,s));
            if (focused) mount.querySelector('[data-account-action="'+focused+'"]')?.focus({preventScroll:true});
        }
    }
    mount.addEventListener('click',e=>{
        const button=e.target.closest('[data-account-action]');
        if (button && mount.contains(button)) actions[button.dataset.accountAction]?.();
    });
    mount.addEventListener('close-user-menu',()=>close());
    document.addEventListener('keydown',e=>{if(e.key==='Escape' && open){e.preventDefault();close(true);}});
    const sync = () => {if (!document.body.dataset.role) open=false; paint();};
    const observer=new MutationObserver(sync);
    observer.observe(html,{attributes:true,attributeFilter:['data-theme','data-design']});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-role','class']});
    const who=document.getElementById('who');
    if(who) observer.observe(who,{childList:true,subtree:true,characterData:true});
    paint();
    // Never block the menu or the business app on third-party availability.
    function loadScript(src) {
        return new Promise((resolve,reject)=>{
            const script=document.createElement('script');
            script.src=src;script.async=true;script.crossOrigin='anonymous';
            script.onload=resolve;script.onerror=()=>reject(new Error('CDN indisponible'));
            document.head.append(script);
        });
    }
    async function enableReact() {
        try {
            if (!window.React) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js');
            if (!window.ReactDOM) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js');
            if (!window.ReactDOM?.createRoot) return;
            // Keep keyboard focus and avoid replacing an already open menu.
            const upgrade=()=>{
                if (open || mount.contains(document.activeElement)) {setTimeout(upgrade,500);return;}
                root=window.ReactDOM.createRoot(mount);paint(true);
            };
            upgrade();
        } catch (_) { /* Native shell already works; no action is lost. */ }
    }
    enableReact();
})();
