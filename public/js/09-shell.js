/* Presentation: current heading and outside-click detection. No business state is changed. */
(() => {
    const title=document.querySelector('.header-title h1');
    const labels={triret:'Tri / Retouche',rebut:'Rebut',mois:'Synthèse mensuelle',dashm:'Dashboard mensuel',faux:'Correcteur de références',ref:'Référentiel DATAS',sess:'Gestion des sessions'};
    const update=()=>{
        if(!title)return;
        const key=typeof tab==='undefined'?'':tab;
        const active=document.querySelector('.sidebar .sub-tab.on');
        const text=labels[key] || (active?.textContent.trim()) || 'Revalorisation Management';
        if(title.textContent!==text)title.textContent=text;
    };
    const main=document.querySelector('main');
    if(main)new MutationObserver(update).observe(main,{childList:true,subtree:true});
    document.addEventListener('click',e=>{
        const root=document.getElementById('reactUserMenu');
        // The native renderer can replace the clicked element during dispatch.
        // composedPath retains the original ancestors, unlike contains(target).
        if(root && !e.composedPath().includes(root))root.dispatchEvent(new CustomEvent('close-user-menu'));
    });
    if(typeof applyTheme==='function')applyTheme();
    update();
})();
