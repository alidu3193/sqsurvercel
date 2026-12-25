        /* ---- Logistique : stock par emplacement, dashboard, import, scan, transferts ---- */
        const LOGI_COLS = ['Référence', 'Désignation', 'Quantité', 'État', 'Seuil min', 'Date entrée', 'Heure entrée', 'Commentaire'];
        const LOGI_ETATS = ['Conforme', 'À retoucher', 'À cafuter'];
        let logiView = {}, logiImportLoc = null, transferLoc = null;
        function timeStr() {const d = new Date(), p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes())}
        async function searchLogi(locId, i, j, v) {
            const q = String(v || '').trim().toLowerCase();
            if (!q) return;
            const seen = new Set(), out = [];
            let refs = [];
            try { refs = await refApiSearch(q, j ? 'designation' : 'reference'); }
            catch (error) { console.warn('searchLogi', error); refs = localRefSearch(q, j ? 'designation' : 'reference'); }
            for (const raw of refs) {
                const d = normalizeRefRow(raw);
                const a = d[0].toLowerCase(), b = d[1].toLowerCase();
                // Référence : fin de code OU sous-chaîne ; désignation : sous-chaîne
                const ok = j ? b.includes(q) : (a.endsWith(q) || a.includes(q));
                if (!ok) continue;
                const k = a + '|' + b;
                if (seen.has(k)) continue;
                seen.add(k);
                out.push(d);
                if (out.length >= 300) break;
            }
            if (!out.length) return;
            const ul = $('#dlg ul'); if (!ul) return;
            ul.innerHTML = out.map((d, k) => `<li data-k="${k}"><b>${esc(d[0])}</b> — ${esc(d[1])} <small>${esc(d[2])}</small></li>`).join('');
            ul.onclick = e => {
                const li = e.target.closest('li'); if (!li) return;
                const d = out[+li.dataset.k], row = logiRows(locId)[i]; if (!d || !row) return;
                row[0] = String(d[0] ?? '');
                row[1] = String(d[1] ?? '');
                if (!LOGI_ETATS.includes(row[3])) row[3] = 'Conforme';
                save(); const dlg = $('#dlg'); if (dlg && dlg.open) dlg.close(); render();
            };
            const dlg = $('#dlg'); if (dlg) dlg.showModal();
        }
        function logiStatus(row) {
            const qty = num(row[2]), seuil = num(row[4]);
            if (qty <= 0) return {cls: 'badge-out', label: 'Rupture'};
            if (seuil > 0 && qty <= seuil) return {cls: 'badge-low', label: 'Stock faible'};
            return {cls: 'badge-ok', label: 'Disponible'};
        }
        function cellLogi(locId, row, i, j) {
            const disabled = rowIsEditable('logi', locId, row) ? '' : ' disabled';
            if (j === 3) {
                const value = LOGI_ETATS.includes(row[3]) ? row[3] : 'Conforme';
                return `<select data-loc="${locId}" data-li="${i}" data-lj="3"${disabled}>${LOGI_ETATS.map(x => `<option${value === x ? ' selected' : ''}>${x}</option>`).join('')}</select>`;
            }
            const numeric = j === 2 || j === 4;
            const raw = row[j];
            const text = (raw == null || typeof raw === 'object') ? '' : String(raw);
            return `<input value="${esc(text)}" data-loc="${locId}" data-li="${i}" data-lj="${j}" inputmode="${numeric ? 'decimal' : 'text'}" spellcheck="false" autocomplete="off"${disabled ? ' readonly' : ''}>`;
        }
        async function delLogiRow(locId, i) {
            if (!rowIsEditable('logi', locId, logiRows(locId)[i])) return alert('Cette ligne est validée et verrouillée. Demandez au manager la permission de modifier les lignes validées.');
            if (!await authorizeServerPermission('deleteRows', 'La suppression de lignes logistiques n’est pas autorisée pour cette session. Demandez au manager d’activer la permission correspondante.')) return;
            if (!await uiConfirm('Supprimer cette référence du stock ?', {title: 'Supprimer la référence', danger: true, okLabel: 'Supprimer'})) return;
            const row = logiRows(locId)[i];
            logiRows(locId).splice(i, 1); auditLog('Référence de stock supprimée', `${(logiLoc(locId) || {}).name || locId} · ${row && row[0] ? row[0] : 'ligne ' + (i + 1)}`); save(); render();
        }
        function logiPickImport(id) {logiImportLoc = id; const input = $('#fLogiImport'); if (input) {input.value = ''; input.click()}}
        async function expLogi(locId) {
            const loc = S.logi.locations.find(item => item.id === locId);
            if (!loc) return alert('Emplacement logistique introuvable.');
            const denialMessage = 'L’export Excel de Logistique n’est pas autorisé pour cette session. Demandez au manager d’activer cette permission.';
            if (SERVER_AUTH_MODE) {
                if (!await authorizeServerPermission('exportData', denialMessage)) return;
            } else if (!canExportShared()) {
                auditLog('Export refusé', `Logistique · ${loc.name} · permission absente`);
                return alert(denialMessage);
            }
            if (!window.XLSX) return alert('La bibliothèque Excel n’est pas disponible. Vérifiez votre connexion Internet puis réessayez.');
            const rows = logiRows(loc.id);
            const worksheet = XLSX.utils.aoa_to_sheet([LOGI_COLS, ...rows.map(row => LOGI_COLS.map((_, index) => row[index] ?? ''))]);
            worksheet['!cols'] = LOGI_COLS.map((header, index) => ({wch: index === 1 ? 38 : index === 7 ? 24 : Math.max(12, header.length + 2)}));
            worksheet['!autofilter'] = {ref: XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: Math.max(rows.length, 1), c: LOGI_COLS.length - 1}})};
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, loc.name.slice(0, 31));
            auditLog('Export Excel', `Logistique · ${loc.name}`);
            XLSX.writeFile(workbook, `Logistique_${loc.id}_${today().split('/').reverse().join('-')}.xlsx`);
        }

        
                function renderNavigation() {
            const currentGroup = groupForTab(tab);
            $('#nav').innerHTML = Object.entries(NAV_GROUPS).map(([key, item]) => {
                const expanded = !!expandedGroups[key] && !sidebarCollapsed;
                const active = key === currentGroup;
                const vis = item.tabs.filter(([k]) => canTab(k)); if (!vis.length) return '';
                const children = vis.map(([tabKey, label]) => {
                    const childLabel = String(tabKey).indexOf('logi:') === 0 ? `${logiIcon(tabKey.slice(5))} ${label}` : label;
                    return `<button class="sub-tab ${tabKey === tab ? 'on' : ''}" data-tab="${tabKey}"${String(tabKey).indexOf('logi:') === 0 ? ` onclick="logiNavigate('${tabKey.slice(5)}',event)"` : ''}>${childLabel}</button>`;
                }).join('');
                return `<section class="nav-group ${expanded ? 'expanded' : ''}">
                    <button class="group-tab ${active ? 'on' : ''}" data-group="${key}" title="${item.label}" aria-expanded="${expanded}">
                        <span class="nav-icon">${item.icon}</span><span class="nav-label">${item.label}</span><span class="nav-chevron">›</span>
                    </button>
                    <div class="group-children" ${expanded ? '' : 'hidden'}>${children}</div>
                </section>`;
            }).join('');
        }
        const BN_ICONS = {triret: '<path d="M9 11l3 3 8-8M20 12v7H4V5h11"/>', rebut: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', logi: '<path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>', more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'};
        function renderBottomNav() {
            const bn = $('#bnav'); if (!bn) return;
            const logiTab = ((NAV_GROUPS.logi.tabs || [])[0] || [])[0] || 'triret', isLogi = String(tab).indexOf('logi:') === 0, isMore = ['mois', 'dashm', 'faux', 'ref'].includes(tab);
            const ic = k => `<svg aria-hidden="true" viewBox="0 0 24 24">${BN_ICONS[k]}</svg>`;
            bn.innerHTML = [['triret', 'Tri/Ret', 'triret', tab === 'triret'], ['rebut', 'Rebut', 'rebut', tab === 'rebut'], [logiTab, 'Logistique', 'logi', isLogi]]
                .filter(x => canTab(x[0])).map(([t, l, k, on]) => `<button data-tab="${t}"${String(t).startsWith('logi:') ? ` onclick="logiNavigate('${t.slice(5)}',event)"` : ''} class="${on ? 'on' : ''}">${ic(k)}${l}</button>`).join('') + `<button data-more class="${isMore ? 'on' : ''}">${ic('more')}Plus</button>`;
            $('#moreList').innerHTML = [['mois', 'Synthèse mensuelle'], ['dashm', 'Dashboard mensuel'], ['faux', 'Correcteur de Références'], ['ref', 'Référentiel DATAS'], ['sess', 'Sessions']].filter(([t]) => canTab(t)).map(([t, l]) => `<button data-tab="${t}" class="${tab === t ? 'on' : ''}">${l}</button>`).join('')
                + (isMaster() && (!SERVER_AUTH_MODE || SERVER_DATA_READY) ? `<button onclick="$('#f').click()">Importer un classeur Excel</button><button onclick="exp()">Exporter en Excel</button>` : '') + `<button onclick="logout()">⎋ Déconnexion (${esc(ME.id)})</button>`;
        }
        document.addEventListener('click', e => {if (e.target.closest('[data-more]')) $('#moreDlg').showModal()});
        $('#moreDlg').addEventListener('click', e => {if (e.target === e.currentTarget || e.target.closest('button')) $('#moreDlg').close()});
        async function render() {
            // Mémorise le scroll du tableau courant avant de reconstruire le DOM.
            const previousTable = document.querySelector('main .tb-card, main .logi-table-wrap, main .wrap');
            const scrollState = previousTable ? {tab, top: previousTable.scrollTop, left: previousTable.scrollLeft, windowY: window.scrollY} : null;
            const restoreTableScroll = () => {
                if (!scrollState) return;
                requestAnimationFrame(() => {
                    if (tab !== scrollState.tab) return;
                    const nextTable = document.querySelector('main .tb-card, main .logi-table-wrap, main .wrap');
                    if (nextTable) {nextTable.scrollTop = scrollState.top; nextTable.scrollLeft = scrollState.left;}
                    window.scrollTo({top: scrollState.windowY, behavior: 'auto'});
                });
            };
            if (!ME) { showLogin(); restoreTableScroll(); return; }
            if (SERVER_AUTH_MODE) {
                if (ME.active === false) {logout(); return}
            } else {
                const cur = findAcc(ME.id); if (!cur || cur.active === false) { logout(); return } ME = cur
            }
            if (ME && Array.isArray(ME.pages)) ME.pages = ME.pages.filter(page => page !== 'dash');
            if (!canTab(tab)) tab = firstTab();
            applySession();
            applyTheme(); charts.forEach(c => c.destroy()); charts = [];
            const mobile = window.matchMedia('(max-width: 760px)').matches;
            renderNavigation(); renderBottomNav();
            if (tab === 'sess') { $('main').innerHTML = sessView(); restoreTableScroll(); return; }
            if (SERVER_AUTH_MODE && !SERVER_DATA_READY) {
                $('main').innerHTML = '<section class="ss-box"><h2>Stockage centralisé indisponible</h2><p>L’authentification et les comptes sont gérés côté serveur, mais l’API de données et les contrôles de chaque opération ne sont pas encore connectés. Les données locales ne sont pas chargées dans cette session. L’utilisation métier restera verrouillée jusqu’à la mise en place et la validation de cette API.</p></section>';
                restoreTableScroll(); return;
            }
            if (String(tab).indexOf('logi:') === 0) { syncLogiNav(); logiRender(tab.slice(5), mobile); restoreTableScroll(); return; }
            if (tab === 'dashm') board(tab, mobile);
            else if (T[tab]) {
                const cards = DESIGN === 'horizon' && window.HorizonAdaptive ? window.HorizonAdaptive.tableMobile(mobile) : mobile;
                $('main').innerHTML = cards ? tblMobile(tab) : tblDesktop(tab);
                if (cards) $('main').insertAdjacentHTML('beforeend', `<button class="m-fab" onclick="addRow('${tab}')" aria-label="Ajouter une ligne">＋</button>`);
            }
            else if (tab === 'faux') $('main').innerHTML = mobile ? fauxViewMobile() : fauxView();
            else if (!mobile) {
                $('main').innerHTML = refView();
                await refList();
                const rq = $('#rq'); if (rq) rq.oninput = refList;
            }
            else {
                $('main').innerHTML = refViewMobile();
                await renderMobileRefList();
                const rq = $('#rq'); if (rq) rq.oninput = renderMobileRefList;
            }
            restoreTableScroll();
        }
        // Les emplacements logistiques utilisent un gestionnaire direct sur chaque bouton.
        document.addEventListener('click', e => {
            const mobile = window.matchMedia('(max-width:760px)').matches;
            const toggleButton = e.target.closest('[data-sidebar-toggle]');
            if (toggleButton) {setSidebarCollapsed(!sidebarCollapsed); renderNavigation(); return}
            if (mobile && !sidebarCollapsed && !e.target.closest('#sidebar') && !e.target.closest('[data-sidebar-toggle]')) {
                setSidebarCollapsed(true); renderNavigation(); return;
            }
            const groupButton = e.target.closest('[data-group]');
            const tabButton = e.target.closest('[data-tab]');
            if (groupButton) {
                const key = groupButton.dataset.group, group = NAV_GROUPS[key];
                if (!group) return;
                const wasCollapsed = sidebarCollapsed;
                if (wasCollapsed) setSidebarCollapsed(false);
                if (groupForTab(tab) !== key) {
                    tab = group.tabs[0][0];
                    if (String(tab).startsWith('logi:')) {
                        const nextLocation = tab.slice(5);
                        logiContext = {locationId: nextLocation, containerId: null, boxId: null};
                        logiView[nextLocation] = 'plan';
                    }
                    expandedGroups = {day: false, month: false, logi: false, tools: false};
                    expandedGroups[key] = true;
                    Object.values(SEL).forEach(s => {s.on = false; s.rows.clear()});
                } else {
                    expandedGroups[key] = wasCollapsed ? true : !expandedGroups[key];
                }
                render(); return;
            }
            if (tabButton) {
                const nextTab = tabButton.dataset.tab;
                if (String(nextTab).startsWith('logi:') && nextTab !== tab) {
                    const nextLocation = nextTab.slice(5);
                    logiContext = {locationId: nextLocation, containerId: null, boxId: null};
                    if (nextLocation === 'yard') logiView.yard = 'plan';
                    else if (logiView[nextLocation] === 'box') logiView[nextLocation] = 'plan';
                }
                tab = nextTab;
                expandedGroups[groupForTab(tab)] = true;
                Object.values(SEL).forEach(s => {s.on = false; s.rows.clear()});
                if (mobile) setSidebarCollapsed(true);
                render();
            }
        });
        document.addEventListener('change', e => {
            const el = e.target;
            if (el.dataset.monthDate !== undefined) { FM.date = el.value || ''; sl('mois').rows.clear(); render(); return; }
            if (el.dataset.shiftDate !== undefined) { SH[el.dataset.shiftDate].date = el.value || ''; sl(el.dataset.shiftDate).rows.clear(); render(); return; }
            if (el.dataset.shiftSort !== undefined) { SH[el.dataset.shiftSort].sort = el.checked; render(); return; }
            if (el.dataset.st !== undefined) {const s = sl(el.dataset.st); el.checked ? s.rows.add(+el.dataset.si) : s.rows.delete(+el.dataset.si); $('#sc').textContent = s.rows.size; return }
            if (el.dataset.ssp !== undefined) {ssPages(el.dataset.ssp, el.dataset.k, el.checked); return}
            if (el.dataset.sperm !== undefined) {ssPermission(el.dataset.sperm, el.dataset.k, el.checked); return}
            if (el.id === 'fTriImport' || el.id === 'fRebutImport') {
                const files = Array.from(el.files || []);
                const targetKind = el.id === 'fTriImport' ? 'triret' : 'rebut';
                el.value = '';
                if (files.length) importOperationalFiles(targetKind, files);
                return;
            }
            if (el.id === 'fFauxImport') {
                const files = Array.from(el.files || []);
                el.value = '';
                if (files.length) importFauxFiles(files);
                return;
            }
            if (el.id === 'fMoisImport') {
                const files = Array.from(el.files || []);
                el.value = '';
                if (files.length) importMois(files);
                return;
            }
            if (el.id === 'fLogiImport') {
                const files = Array.from(el.files || []);
                el.value = '';
                if (files.length && logiImportLoc) importOperationalFiles('stock', files, {locId: logiImportLoc});
                return;
            }
            if (el.id === 'f2') {if (el.files[0]) importOperationalFiles('triret', [el.files[0]]); el.value = ''; return }
            if (el.dataset.fm !== undefined) {FM[el.dataset.fm] = el.value; render(); return }
            if (el.id === 'seuil') {S.seuil=+el.value; save(); return}
            if (el.id === 'nm') {S.ignorerEspaces=!!el.checked; save(); return}
            if (el.id === 'f') {if (el.files[0]) imp(el.files[0]); el.value = ''; return }
            if (el.dataset.f !== undefined) {F[el.dataset.f] = el.value; render(); return }
            if (el.dataset.fx !== undefined) {S.faux[el.dataset.fx][0] = el.value.trim(); save(); return }
            if (el.dataset.loc !== undefined) {
                const loc = el.dataset.loc, i = +el.dataset.li, j = +el.dataset.lj, rows = logiRows(loc), r = rows[i];
                if (!r) return;
                const v = el.value.trim();
                const previous = r[j];
                r[j] = (j === 2 || j === 4) && v !== '' && !isNaN(v.replace(',', '.')) ? Number(v.replace(',', '.')) : v;
                if (j === 5 && !v) r[5] = today();
                if (j === 6 && !v) r[6] = timeStr();
                if (previous !== r[j]) auditLog('Stock modifié', `${(logiLoc(loc) || {}).name || loc} · ${r[0] || 'nouvelle référence'} · ${LOGI_COLS[j]}`);
                save();
                if (j === 2 || j === 4) {
                    const st = logiStatus(r);
                    document.querySelectorAll(`[data-lb="${loc}:${i}"]`).forEach(b => {b.className = 'logi-badge ' + st.cls; b.textContent = st.label});
                }
                if (j < 2 && v) searchLogi(loc, i, j, v);
                return;
            }
            if (!el.dataset.t) return; const {t, i} = el.dataset, j = +el.dataset.j, v = el.value.trim(), r = S[t][i];
            const previousRowSignature = JSON.stringify(r), previousRow = [...r];
            const prev = r[j]; r[j] = T[t].q.includes(j) && v !== '' && !isNaN(v) ? Number(v) : v;
            if (T[t].ctl && [2, 4, 6].includes(j)) ctrl(r, 1);
            if (T[t].selects && T[t].selects[j] && v && !T[t].selects[j].some(x => normOption(x) === normOption(v))) r[j] = prev; {const dt = T[t].dt; if (dt !== undefined) {if (j !== dt || v === '') {if (!(T[t].dtKeep && j !== dt && r[dt])) r[dt] = nowStr();} else if (!/^\d{2}\/\d{2}\/\d{4}( \d{2}:\d{2})?$/.test(v)) {r[dt] = prev; alert('Format de date attendu : jj/mm/aaaa HH:MM')}}}
            if (JSON.stringify(r) !== previousRowSignature) {
                const lockScope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
                S.rowLocks = (S.rowLocks || []).filter(lock => !(lock.section === t && lock.scope === lockScope && JSON.stringify(lock.row) === previousRowSignature));
                auditLog('Ligne modifiée', `${T[t].n} · ${r[0] || 'ligne ' + (+i + 1)} · ${T[t].h[j]}`);
            }
            save(); refreshRow(t, i); if (j < 2 && v) search(t, i, j, v)
        });
        let lastResponsiveMode = window.matchMedia('(max-width: 760px)').matches;
        window.addEventListener('resize', () => {
            const nextMode = window.matchMedia('(max-width: 760px)').matches;
            if (nextMode !== lastResponsiveMode) {lastResponsiveMode = nextMode; if (nextMode) setSidebarCollapsed(true); render();}
        });
