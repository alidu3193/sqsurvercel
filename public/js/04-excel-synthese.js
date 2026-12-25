        /* ---- Import / Export Excel — Correcteur de Références ---- */
        /* ---- Import / Export Excel — Correcteur de Références ---- */
        const fauxReferenceHeaders = new Set(['ref', 'reference', 'references']);
        async function importFauxFiles(fileList) {
            const files = Array.from(fileList || []);
            if (!files.length) return;
            if (!window.XLSX) return alert('La bibliothèque Excel n’est pas disponible. Vérifiez votre connexion Internet puis réessayez.');
            const detected = [], readErrors = [];
            const normalizeFauxHeader = value => nz(value).replace(/\s+/g, '');
            for (const file of files) {
                try {
                    const wb = XLSX.read(await readAsArrayBuffer(file), {type: 'array'});
                    for (const sheetName of wb.SheetNames) {
                        const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {header: 1, defval: ''});
                        let headerRow = -1, refColumn = -1;
                        for (let r = 0; r < data.length; r++) {
                            const c = (data[r] || []).findIndex(value => fauxReferenceHeaders.has(normalizeFauxHeader(value)));
                            if (c >= 0) {headerRow = r; refColumn = c; break}
                        }
                        if (headerRow < 0) continue;
                        for (const row of data.slice(headerRow + 1)) {
                            const reference = String(row[refColumn] ?? '').trim();
                            if (reference) detected.push({fileName: file.name, sheetName, reference});
                        }
                    }
                } catch (error) {
                    readErrors.push(`${file.name} : ${error.message || 'fichier illisible'}`);
                }
            }
            if (!detected.length) {
                return alert(`Aucune colonne de références reconnue.\n\nChaque feuille doit contenir une colonne nommée Ref, Référence ou Références (sans distinction de casse).\n\n${readErrors.join('\n')}`);
            }
            const choice = await showImportPreview({
                title: 'Aperçu — Correcteur de Références',
                subtitle: `${files.length} fichier(s) · ${detected.length} référence(s) détectée(s)${readErrors.length ? ' · ' + readErrors.length + ' fichier(s) illisible(s)' : ''}. Seules les valeurs de la colonne Référence seront importées.`,
                columns: ['Référence'],
                items: detected.map(item => ({cells: [item.reference], tag: `${item.fileName} · ${item.sheetName}`})) 
            });
            if (!choice) return;
            const selected = detected.filter((item, index) => choice.selected[index]);
            if (!selected.length) return alert('Aucune référence sélectionnée pour l’import.');
            const added = selected.map(item => [item.reference.toUpperCase(), '', '', '']);
            S.faux = S.faux.concat(added);
            auditLog('Import Excel', `Correcteur de Références · ${added.length} référence(s)`);
            save();
            render();
            alert(`Import terminé : ${added.length} référence(s) ajoutée(s).\nLes références corrigées peuvent ensuite être calculées avec « Corriger les références ».`);
        }
        function expFaux() {
            if (!window.XLSX) return alert('La bibliothèque Excel n’est pas disponible. Vérifiez votre connexion Internet puis réessayez.');
            auditLog('Export Excel', 'Correcteur de Références');
            const headers = ['Réf fausse', 'Réf corrigée', 'Désignation', 'Score · Niveau'];
            const ws = XLSX.utils.aoa_to_sheet([headers, ...S.faux.map(row => headers.map((_, index) => row[index] ?? ''))]);
            ws['!cols'] = [{wch: 22}, {wch: 22}, {wch: 40}, {wch: 22}];
            ws['!autofilter'] = {ref: XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: Math.max(S.faux.length, 1), c: headers.length - 1}})};
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Correcteur Références');
            XLSX.writeFile(wb, 'Correcteur_de_References_' + today().split('/').reverse().join('-') + '.xlsx');
        }
        function fauxView() {
            return `<div class="bar"><button onclick="S.faux.push(['','','','']);save();render()">+ Ligne</button><button onclick="$('#fFauxImport').click()">⬆ Importer Excel (Références)</button><button onclick="expFaux()">⬇ Exporter Excel (.xlsx)</button>${selBar('faux')}<button class="x" onclick="resetTab('faux')">↺ Réinitialiser</button>
 <button onclick="fix()">▶ Corriger les références</button>
 <span class="note" style="align-self:center">Moteur VBA : exact → ratio ≥ 70 % → score HAUTE/MOYENNE/FAIBLE (auto si HAUTE)</span></div>
 <div class="wrap card"><table><tr>${selTh('faux')}<th>Réf fausse</th><th>Réf corrigée</th><th>Désignation</th><th>Score · Niveau</th><th></th></tr>
 ${S.faux.map((r, i) => {
                    const cands = Array.isArray(r[4]) ? r[4] : [];
                    const candUi = cands.length > 1
                        ? `<select class="faux-cand" data-fi="${i}" onchange="applyFauxCandidate(${i}, +this.value)" title="Choisir un candidat">
                            ${cands.map((c, ci) => `<option value="${ci}"${String(r[1])===String(c.ref)?' selected':''}>${esc(c.ref)} (${c.score} pts)${c.des ? ' — ' + esc(String(c.des).slice(0,40)) : ''}</option>`).join('')}
                           </select>`
                        : (cands.length === 1
                            ? `<span class="note">1 candidat</span>`
                            : '');
                    return `<tr>${selTd('faux', i)}<td><input value="${esc(r[0])}" data-fx="${i}"${rowIsEditable('faux', 'session', r) ? '' : ' readonly'}></td><td class="ro">${esc(r[1])}${candUi ? '<div style="margin-top:4px">'+candUi+'</div>' : ''}</td><td class="ro">${esc(r[2])}</td><td class="ro">${esc(r[3])}</td><td>${rowValidationButton('faux', 'session', i, r)}${canDeleteRows('faux') && rowIsEditable('faux', 'session', r) ? `<button class="x" onclick="delRow('faux',${i})">✕</button>` : ''}</td></tr>`;
                }).join('')}</table></div>`
        }
        /* ---- Référentiel DATAS ---- */
        function refView() {return `<div class="bar"><input type="search" id="rq" value="${esc(window.horizonReferenceQuery?.() || '')}" placeholder="Rechercher référence ou désignation…" style="width:340px"><span class="note">lignes dans le référentiel DATAS</span><button class="x" onclick="resetTab('ref')">↺ Réinitialiser</button></div><div class="wrap card"><table id="rt"></table></div>`}
        async function refList() {
            const q = ($('#rq').value || '').toLowerCase(); refShown = [];
            const allRefs = await refApiList(0, 20000); S.datas = allRefs;
            const refNote = document.querySelector('#rt')?.closest('.wrap')?.previousElementSibling?.querySelector('.note'); if (refNote) refNote.textContent = `${allRefs.length} références dans le référentiel DATAS`;
            for (let i = 0; i < allRefs.length && refShown.length < 200; i++) {const d = allRefs[i]; if (!q || (d[0] + ' ' + d[1]).toLowerCase().includes(q)) refShown.push(i)}
            $('#rt').innerHTML = `<tr>${selTh('ref')}<th>Référence</th><th>Désignation</th><th>Type</th><th></th></tr>` + refShown.map(i => {const d = allRefs[i]; return `<tr>${selTd('ref', i)}<td class="ro">${esc(d[0])}</td><td class="ro">${esc(d[1])}</td><td class="ro">${esc(d[2])}</td><td>${rowValidationButton('datas', 'shared', i, d)}</td></tr>`}).join('')
        }
        /* ---- Dashboards : jour (Tri/Retouche + Rebut du jour) et mois (Synthèse mois + Rebut) ---- */
        const mkc = (id, type, title, data, o = {}) => {
            // Horizon V24 changes only the chart presentation; the original data series remain untouched.
            if (window.HorizonDashboard?.active() && $(id)?.closest('.hzd-chart')) {
                const prepared = window.HorizonDashboard.prepareChart(id, type, title, data, o);
                if (!prepared.ready) return;
                const canvas = $(id);
                const draw = () => {
                    try {return charts.push(new Chart(canvas, prepared.config))}
                    catch (error) {
                        console.warn('Graphique Horizon : affichage de secours.', error);
                        window.HorizonDashboard.renderFallback(id, data, prepared.config);
                    }
                };
                if(window.HorizonAdaptive?.active())return window.HorizonAdaptive.scheduleChart(canvas, draw);
                return draw();
            }
            Chart.defaults.font.family = "Inter, system-ui, sans-serif";

            Chart.defaults.plugins.legend.position = 'bottom';

            Chart.defaults.elements.line.tension = .4;

            return charts.push(new Chart($(id), {type, data, options: {responsive: true, maintainAspectRatio: false, plugins: {title: {display: true, text: title, font: {size: 13}}}, ...o}}));
        };
        const srtd = d => Object.entries(d).sort((a, b) => b[1] - a[1]);
        const nrm = (s, r) => {
            const t = x => String(x ?? '').trim(), opt = (options, value) => matchOption(options, value) || t(value); return s === 'Rebut'
                ? {s, ref: t(r[0]), des: t(r[1]), op: opt(SELECT_OPTIONS.rebutOp, r[3]), eq: opt(SELECT_OPTIONS.unite, r[4]), C: num(r[2]), cf: num(r[5]), rt: num(r[6]), nk: num(r[7]), cm: opt(SELECT_OPTIONS.comment, r[8]), d: t(r[10])}
                : {s, ref: t(r[0]), des: t(r[1]), op: opt(SELECT_OPTIONS.triretOp, r[3]), eq: '', C: num(r[2]), cf: Math.max(num(r[4]) - num(r[5]), 0), rt: num(r[5]), nk: num(r[6]), cm: opt(SELECT_OPTIONS.comment, r[7]), d: t(r[8])}
        };
        function board(kind, mobile = false) {
            const st = FM, at = 'fm', td = today(),
                all = S.mois.map(r => nrm('Synthèse mensuelle', r)).concat(S.rebut.map(r => nrm('Rebut', r))).filter(x => x.ref);
            all.forEach(x => {x.m = x.d.slice(3, 10); x.j = x.d.slice(0, 10)});
            const L = all,
                fl = [['m', 'Mois', 'm'], ['s', 'Source', 's'], ['e', 'Unité', 'eq'], ['o', 'Opération', 'op'], ['c', 'Commentaire', 'cm']],
                ymd = a => a.split('/').reverse().join(''), u = f => [...new Set(L.map(x => x[f]).filter(Boolean))].sort((f === 'm' || f === 'j') ? (a, b) => ymd(a).localeCompare(ymd(b)) : (a, b) => a.localeCompare(b, 'fr')),
                sel = ([k, l, f]) => `<label>${l} <select data-${at}="${k}"><option value="">Tous</option>${u(f).map(v => `<option value="${esc(v)}"${st[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`,
                Lf = L.filter(x => fl.every(([k, , f]) => !st[k] || x[f] === st[k]));
            let C = 0, Cf = 0, Rt = 0, Rb = 0, N = 0; const dc = {}, dop = {}, deq = {}, dr = {}, add = (d, k, v) => d[k] = (d[k] || 0) + v;
            for (const x of Lf) {
                C += x.C; Cf += x.cf; if (x.s === 'Rebut') Rb += x.rt; else Rt += x.rt; N += x.nk; const nc = x.rt + x.nk;
                if (x.cm && nc > 0 && x.cm.toLowerCase() !== 'conforme') add(dc, x.cm, nc); if (x.op) add(dop, x.op, x.C); if (x.eq) add(deq, x.eq, x.C); if (x.nk > 0) add(dr, x.ref + ' - ' + x.des, x.nk)
            }
            const k = (l, v) => `<div class="card kpi"><small>${l}</small>${v.toLocaleString('fr-FR')}</div>`, pc = x => C ? (x / C * 100).toFixed(1) + ' %' : '0 %',
                cnt = ['Tri/Retouche', 'Synthèse mensuelle', 'Rebut'].map(s => [s, Lf.filter(x => x.s === s).length]).filter(a => a[1]), heq = Object.keys(deq).length > 0;
            const hero = `
<div class="desktop-hero">

<div>
<span>PERFORMANCE GLOBALE</span>
<h2>${C ? Math.round(Cf/C*100) : 0}%</h2>
<p>
${Cf.toLocaleString('fr-FR')}
conformes
</p>
</div>

</div>
`;
            const boardTitle = 'Dashboard mensuel';
            const boardSources = `Synthèse mensuelle + Rebut${cnt.length ? ' — ' + cnt.map(a => a[0] + ' : ' + a[1] + ' ligne(s)').join(', ') : ' — aucune donnée pour cette période.'}`;
            const filterMarkup = fl.map(sel).join('');
            const kpiMarkup = `${k('PIÈCES ENTRANTES', C)}${k('PIÈCES CONFORMES', Cf)}${k('RETOUCHÉ', Rt)}${k('À RETOUCHER (REBUT)', Rb)}${k('TAUX DE RETOUCHE', pc(Rt))}${k('À CAFUTER', N)}${k('RÉFÉRENCES À CAFUTER', Object.keys(dr).length)}`;
            const chartMarkup = ['c1', 'c2', 'c3', 'c4'].concat(heq ? ['c5'] : []).map(i => `<div class="card ch"><canvas id="${i}"></canvas></div>`).join('');
            const horizonDashboard = window.HorizonDashboard?.active();
            $('main').innerHTML = horizonDashboard
                ? window.HorizonDashboard.render({
                    total:C, conforming:Cf, retouched:Rt, pending:Rb, scrap:N,
                    conformRate:pc(Cf), retouchRate:pc(Rt), pendingRate:pc(Rb), scrapRate:pc(N),
                    lines:Lf.length, distinctReferences:new Set(Lf.map(x=>x.ref)).size,
                    defectTypes:Object.keys(dc).length, scrapReferences:Object.keys(dr).length,
                    sources:boardSources, filterMarkup, hasUnit:heq, mobile
                })
                : mobile
                ? `<section class="m-board"><div class="m-section-heading"><div><span class="m-eyebrow">Synthèse du mois</span><h2>${esc(boardTitle)}</h2></div></div><div class="m-hero"><span>Taux conforme</span><b>${C ? Math.round(Cf / C * 100) : 0} %</b><div class="m-bar"><i style="width:${C ? Math.round(Cf / C * 100) : 0}%"></i></div><small>${Cf.toLocaleString('fr-FR')} sur ${C.toLocaleString('fr-FR')} pièces entrantes · ${Lf.length} ligne(s)</small></div><div class="m-kpi3 m-kpi-board"><div><span>Conformes</span><b class="ok">${Cf.toLocaleString('fr-FR')}</b></div><div><span>Retouché</span><b class="wa">${Rt.toLocaleString('fr-FR')}</b></div><div><span>À retoucher (rebut)</span><b class="wa">${Rb.toLocaleString('fr-FR')}</b></div><div><span>Taux de retouche</span><b class="wa">${pc(Rt)}</b></div><div><span>À cafuter</span><b class="er">${N.toLocaleString('fr-FR')}</b></div></div><details class="m-filter-panel"><summary>Filtres</summary><div class="m-filter-grid">${filterMarkup}</div><button class="m-reset" onclick="FM={};render()">Réinitialiser les filtres</button></details><section class="m-chart-list">${chartMarkup}</section></section>`
                : `<div class="card" style="font-weight:700;margin-bottom:10px">${esc(boardTitle)}<div class="note">Sources : ${esc(boardSources)}</div></div><div class="bar card">${filterMarkup}<button onclick="FM={};render()">Reset filtres</button></div>${hero}<div class="kpis">${kpiMarkup}</div><div class="card note" style="text-align:center;font-weight:700;margin-bottom:10px">LIGNES ANALYSÉES : ${Lf.length} | TAUX CONFORME : ${pc(Cf)} | TAUX À CAFUTER : ${pc(N)}</div><div class="grid">${chartMarkup}</div>`;
            if (!window.Chart && !horizonDashboard) return;
            const pr = srtd(dc), tot = pr.reduce((s, x) => s + x[1], 0); let cu = 0;
            mkc('#c1', 'bar', 'PARETO 80/20 - ANALYSE DES DÉFAUTS', {
                labels: pr.map(x => x[0]), datasets: [{label: 'Quantité non conforme', data: pr.map(x => x[1]), backgroundColor: '#1b77a0', yAxisID: 'y'},
                {type: 'line', label: '% cumulé', data: pr.map(x => tot ? Math.round((cu += x[1]) / tot * 100) : 0), borderColor: '#0091be', yAxisID: 'y1'},
                {type: 'line', label: 'Seuil 80%', data: pr.map(() => 80), borderColor: '#dc4141', borderDash: [6, 4], pointRadius: 0, yAxisID: 'y1'}]
            },
                {scales: {y1: {position: 'right', min: 0, max: 100, grid: {drawOnChartArea: false}, ticks: {callback: v => v + '%'}}}});
            const op = srtd(dop); mkc('#c2', 'bar', 'PIÈCES ENTRANTES PAR OPÉRATION', {labels: op.map(x => x[0]), datasets: [{label: 'Pièces entrantes', data: op.map(x => x[1]), backgroundColor: '#1b77a0'}]});
            mkc('#c3', 'doughnut', 'RÉPARTITION DES PIÈCES', {labels: ['Conformes', 'Retouché', 'À retoucher (rebut)', 'À cafuter'], datasets: [{data: [Cf, Rt, Rb, N], backgroundColor: ['#2e9e6b', '#f0a30a', '#c47b0b', '#dc4141']}]});
            const tp = srtd(dr).slice(0, 5); mkc('#c4', 'bar', 'TOP 5 RÉFÉRENCES À CAFUTER', {labels: tp.map(x => x[0]), datasets: [{label: 'Quantité', data: tp.map(x => x[1]), backgroundColor: '#dc4141'}]}, {indexAxis: 'y'});
            if (heq) {const eq = srtd(deq); mkc('#c5', 'bar', 'RÉPARTITION PAR UNITÉ', {labels: eq.map(x => x[0]), datasets: [{label: 'Pièces entrantes', data: eq.map(x => x[1]), backgroundColor: '#1b77a0'}]})}
        }
        /* ---- Import / Export Excel ---- */
        async function imp(file) {
            if (!isMaster()) return alert('Action réservée à la session manager.');
            if (!file) return;
            if (!window.XLSX) return alert('La bibliothèque Excel n’est pas disponible. Vérifiez votre connexion Internet puis réessayez.');
            try {
                const wb = XLSX.read(await readAsArrayBuffer(file), {type: 'array'});
                const specs = [
                    {names: ['DATAS'], key: 'datas', width: 3, headers: ['Référence', 'Désignation', 'Type']},
                    {names: ['synthese Tri Ret'], key: 'triret', width: 9, headers: T.triret.h},
                    {names: ['Synthese Rebut'], key: 'rebut', width: 11, headers: T.rebut.h},
                    {names: ['Références_Fausses'], key: 'faux', width: 4, headers: ['Réf fausse', 'Réf corrigée', 'Désignation', 'Score · Niveau']},
                    {names: ['Synthèse mensuelle', 'Synthese Mois'], key: 'mois', width: 9, headers: T.mois.h}
                ];
                const candidates = [];
                for (const spec of specs) {
                    const sheetName = wb.SheetNames.find(name => spec.names.some(candidate => name.trim().toLowerCase() === candidate.toLowerCase()));
                    if (!sheetName) continue;
                    const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {header: 1, defval: ''});
                    const headerRow = data.findIndex(row => /^r[ée]f/i.test(String(row[0]).trim()));
                    if (headerRow < 0) continue;
                    const rows = data.slice(headerRow + 1)
                        .filter(row => String(row[0]).trim() !== '')
                        .map(row => Array.from({length: spec.width}, (_, index) =>
                            index < 2 || spec.key === 'datas' || spec.key === 'faux'
                                ? String(row[index] ?? '').trim()
                                : row[index] ?? ''
                        ));
                    if (rows.length) candidates.push({...spec, sheetName, rows});
                }
                const flat = candidates.flatMap(candidate => candidate.rows.map(row => ({candidate, row})));
                if (!flat.length) return alert('Aucune ligne exploitable trouvée dans les feuilles reconnues du classeur.');
                const choice = await showImportPreview({
                    title: 'Aperçu — Import du classeur complet',
                    subtitle: `${file.name} · ${candidates.length} feuille(s) · ${flat.length} ligne(s) détectée(s). Les lignes sélectionnées remplaceront les données des feuilles correspondantes.`,
                    columns: ['Feuille', 'Référence', 'Désignation', 'Autres valeurs'],
                    items: flat.map(({candidate, row}) => ({
                        cells: [
                            candidate.sheetName,
                            row[0],
                            row[1],
                            row.slice(2).map((value, index) => {
                                const label = candidate.headers[index + 2] || `Colonne ${index + 3}`;
                                return String(value ?? '').trim() ? `${label}: ${value}` : '';
                            }).filter(Boolean).join(' · ')
                        ],
                        tag: file.name
                    }))
                });
                if (!choice || choice.selected.length !== flat.length) return;
                const selectedByKey = new Map(candidates.map(candidate => [candidate.key, []]));
                flat.forEach(({candidate, row}, index) => {
                    if (choice.selected[index]) selectedByKey.get(candidate.key).push(row);
                });
                const changes = candidates
                    .map(candidate => ({key: candidate.key, rows: selectedByKey.get(candidate.key)}))
                    .filter(change => change.rows.length);
                if (!changes.length) return alert('Aucune ligne sélectionnée pour l’import.');
                const datasChange = changes.find(c => c.key === 'datas');
                const otherChanges = changes.filter(c => c.key !== 'datas');
                const previous = new Map(otherChanges.map(change => [change.key, S[change.key]]));
                const log = [];
                if (datasChange) {
                    try {
                        await fetch('/api/references/import', {
                            method: 'POST',
                            headers: {'content-type': 'application/json'},
                            body: JSON.stringify({rows: datasChange.rows})
                        });
                        REF_CACHE.invalidate();
                        const cand = candidates.find(item => item.key === 'datas');
                        log.push(`${cand.names[0]} : ${datasChange.rows.length} ligne(s)`);
                    } catch (error) {
                        console.error('Import DATAS impossible.', error);
                        alert(`Échec de l'import DATAS. ${error.message || ''}`);
                    }
                }
                otherChanges.forEach(change => {
                    S[change.key] = change.rows;
                    const candidate = candidates.find(item => item.key === change.key);
                    log.push(`${candidate.names[0]} : ${change.rows.length} ligne(s)`);
                });
                try {
                    await save();
                    if (SERVER_AUTH_MODE) {
                        await SERVER_SAVE_QUEUE;
                        if (SERVER_SAVE_BLOCKED) {
                            await loadServerData();
                            render();
                            return alert('L’import n’a pas été enregistré. Les données serveur ont été rechargées.');
                        }
                    }
                } catch (error) {
                    for (const [key, rows] of previous) S[key] = rows;
                    throw error;
                }
                auditLog('Import Excel complet', log.join(' · '));
                render();
                alert('Import terminé\n' + log.join('\n'));
            } catch (error) {
                console.error('Import Excel complet impossible.', error);
                alert(`Échec de l’import du classeur. ${error.message || 'Aucune modification confirmée.'}`);
            }
        }
        function exp() {
            if (!isMaster()) return alert('Action réservée à la session manager.');
            auditLog('Export Excel complet');
            const wb = XLSX.utils.book_new(), add = (n, h, r) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([h, ...r]), n);
            add('synthese Tri Ret', T.triret.h, S.triret);
            add('Synthese Rebut', T.rebut.h, S.rebut); add('Synthèse mensuelle', T.mois.h, S.mois); add('Références_Fausses', ['Réf fausse', 'Réf corrigée', 'Désignation', 'Score · Niveau'], S.faux);
            XLSX.writeFile(wb, 'Synthese_export.xlsx')
        }
        async function pwdOk() {
            if (SERVER_AUTH_MODE) return isMaster();
            const p = await uiPrompt('Confirmez votre passcode manager :', '', {label: 'Passcode', inputType: 'password'}); if (p === null) return false;
            const master = ME && findAcc(ME.id);
            const ok = !!master && isManagerRole(master.role) && master.hash === hashPw(master.id, p, master.salt);
            if (!ok) alert('Mot de passe incorrect.'); return ok
        }
        async function resetTab(t) {
            if (!isMaster()) return alert('Action réservée à la session manager.');
            if (!await pwdOk()) return;
            if (t === 'ref') {if (!await uiConfirm('Restaurer le référentiel initial (feuille DATAS) ?', {title: 'Réinitialiser le référentiel', danger: true, okLabel: 'Restaurer'})) return; try {await refApiRestore()} catch { } }
            else {const nm = {triret: 'Tri / Retouche', rebut: 'Rebut', mois: 'Synthèse mensuelle', faux: 'Correcteur de Références'}[t]; if (!await uiConfirm(`Vider entièrement l'onglet « ${nm} » ? Cette action est définitive.`, {title: 'Vider l’onglet', danger: true, okLabel: 'Vider'})) return; S[t] = []}
            if (t !== 'triret') auditLog('Onglet réinitialisé', t === 'ref' ? 'Référentiel DATAS' : t);
            save(); render()
        }
        const nowStr = () => {const d = new Date(), p = n => String(n).padStart(2, '0'); return today() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())};
        function applyTheme() {
            if (DESIGN === 'horizon' && window.HorizonAdaptive) TH = window.HorizonAdaptive.resolveTheme(TH);
            document.documentElement.dataset.theme = TH;
            document.documentElement.dataset.design = DESIGN;
            const evasion = $('#themeEvasion'), night = $('#nightModeBtn');
            if (evasion) evasion.setAttribute('aria-pressed', DESIGN === 'evasion' ? 'true' : 'false');
            const iosGlass = $('#themeIosGlass');
            if (iosGlass) iosGlass.setAttribute('aria-pressed', DESIGN === 'ios-glass' ? 'true' : 'false');
            if (night) night.textContent = TH === 'dark' ? '☀ Désactiver le mode nuit' : '☾ Activer le mode nuit';
            if (window.Chart) {const cs = getComputedStyle(document.documentElement); Chart.defaults.color = cs.getPropertyValue('--tx').trim(); Chart.defaults.borderColor = cs.getPropertyValue('--br').trim()}
        }
        function setDesign(design) {
            if (!['evasion','ios-glass','horizon'].includes(design)) return;
            DESIGN = design;
            TH = THEME_MODES[DESIGN] || 'light';
            try {localStorage.setItem(KEY + '-design', DESIGN)} catch { }
            applyTheme();
            const menu = $('#appearanceMenu'); if (menu) menu.open = false;
            render();
        }
        function toggleTheme() {
            TH = TH === 'dark' ? 'light' : 'dark';
            if (DESIGN === 'horizon') window.HorizonAdaptive?.manualTheme(TH);
            THEME_MODES[DESIGN] = TH;
            try {localStorage.setItem(KEY + '-' + DESIGN + '-th', TH); if (DESIGN === 'classic') localStorage.setItem(KEY + '-th', TH)} catch { }
            applyTheme();
            const menu = $('#appearanceMenu'); if (menu) menu.open = false;
            render();
        }
        const tick = () => {const d = new Date(), p = n => String(n).padStart(2, '0'); $('#clk').textContent = p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); updateGreeting()}; let LD = ''; const tick2 = () => {tick(); const s = $('#clk').textContent.slice(0, 10); if (LD && LD !== s && tab === 'dashm') render(); LD = s}; tick2(); setInterval(tick2, 1000);
        async function expRebut() {
            if (SERVER_AUTH_MODE) {
                if (!await authorizeServerPermission('exportData', 'L’export Excel de Rebut n’est pas autorisé pour cette session. Demandez au manager d’activer cette permission.')) return;
            } else if (!canExportShared()) {
                auditLog('Export refusé', 'Rebut · permission absente');
                return alert('L’export Excel de Rebut n’est pas autorisé pour cette session. Demandez au manager d’activer cette permission.');
            }
            auditLog('Export Excel', 'Rebut');
            const H = T.rebut.h, ws = XLSX.utils.aoa_to_sheet([H, ...S.rebut.map(r => H.map((_, j) => r[j] ?? ''))]);
            ws['!cols'] = H.map((x, j) => ({wch: j === 1 ? 38 : j === 8 ? 24 : Math.max(12, x.length + 2)}));
            ws['!autofilter'] = {ref: XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: Math.max(S.rebut.length, 1), c: H.length - 1}})};
            const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Synthese Rebut'); XLSX.writeFile(wb, 'Synthese_Rebut_' + today().split('/').reverse().join('-') + '.xlsx')
        }
        function expTri() {
            auditLog('Export Excel', 'Tri / Retouche');
            const H = T.triret.h, ws = XLSX.utils.aoa_to_sheet([H, ...S.triret.map(r => H.map((_, j) => r[j] ?? ''))]);
            ws['!cols'] = H.map((x, j) => ({wch: j === 1 ? 38 : j === 7 ? 24 : Math.max(12, x.length + 2)}));
            ws['!autofilter'] = {ref: XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: Math.max(S.triret.length, 1), c: H.length - 1}})};
            const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'synthese Tri Ret'); XLSX.writeFile(wb, 'Synthese_Tri_Ret_' + today().split('/').reverse().join('-') + '.xlsx')
        }

        /* ---- Synthèse mensuelle : export / import Excel ---- */
        async function expMois() {
            if (SERVER_AUTH_MODE) {
                if (!await authorizeServerPermission('exportData', 'L’export Excel de la Synthèse mensuelle n’est pas autorisé pour cette session. Demandez au manager d’activer cette permission.')) return;
            } else if (!canExportShared()) {
                auditLog('Export refusé', 'Synthèse mensuelle · permission absente');
                return alert('L’export Excel de la Synthèse mensuelle n’est pas autorisé pour cette session. Demandez au manager d’activer cette permission.');
            }
            auditLog('Export Excel', 'Synthèse mensuelle');
            const H = T.mois.h, ws = XLSX.utils.aoa_to_sheet([H, ...S.mois.map(r => H.map((_, j) => r[j] ?? ''))]);
            ws['!cols'] = H.map((x, j) => ({wch: j === 1 ? 38 : j === 7 ? 24 : Math.max(12, x.length + 2)}));
            ws['!autofilter'] = {ref: XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: Math.max(S.mois.length, 1), c: H.length - 1}})};
            const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Synthèse mensuelle'); XLSX.writeFile(wb, 'Synthese_Mensuelle_' + today().split('/').reverse().join('-') + '.xlsx')
        }
        async function importMois(files) {
            const norm = x => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const H = T.mois.h, keys = H.map(norm), rows = [], log = [];
            for (const file of files) {
                try {
                    const wb = XLSX.read(await readAsArrayBuffer(file), {type: 'array'});
                    const sheets = [...wb.SheetNames].sort((a, b) => /mois|mensuel/i.test(b) - /mois|mensuel/i.test(a));
                    let done = false;
                    for (const sn of sheets) {
                        const a = XLSX.utils.sheet_to_json(wb.Sheets[sn], {header: 1, defval: ''});
                        const h = a.slice(0, 30).findIndex(r => /^r[ée]f/i.test(String(r[0]).trim()) && r.length >= 7);
                        if (h < 0) continue;
                        const hd = a[h].map(norm);
                        const col = keys.map((k, j) => { const i = hd.indexOf(k); return i >= 0 ? i : (hd.length >= 7 && !hd.some(x => keys.includes(x)) ? j : -1) });
                        if (col[0] < 0) continue;
                        const got = a.slice(h + 1).filter(r => String(r[col[0]] ?? '').trim() !== '').map(r => H.map((_, j) => {
                            const v = col[j] >= 0 ? r[col[j]] : '';
                            if (j === 0) return String(v).trim().toUpperCase();
                            if (j === 1 || j === 3 || j === 7) return String(v ?? '').trim();
                            if (T.mois.q.includes(j)) return v === '' || isNaN(String(v).replace(',', '.')) ? (v === '' ? 0 : v) : Number(String(v).replace(',', '.'));
                            return j === 8 && !v ? today() : (v instanceof Date ? v.toLocaleDateString('fr-FR') : String(v ?? '').trim());
                        }));
                        rows.push(...got); log.push(file.name + ' · ' + sn + ' : ' + got.length + ' ligne(s)'); done = true; break;
                    }
                    if (!done) log.push(file.name + ' : aucune feuille reconnue');
                } catch (e) { log.push(file.name + ' : lecture impossible') }
            }
            if (!rows.length) return alert('Import impossible\n' + log.join('\n'));
            const choice = await showImportPreview({
                title: 'Aperçu — Synthèse mensuelle',
                subtitle: `${files.length} fichier(s) · ${rows.length} ligne(s) détectée(s) · ${S.mois.length} ligne(s) déjà présentes`,
                columns: H,
                items: rows.map(row => ({cells: H.map((_, j) => String(row[j] ?? '')), tag: row[0]})),
                mode: S.mois.length ? {
                    options: [{value: 'append', label: 'Ajouter aux lignes existantes'}, {value: 'replace', label: 'Remplacer le contenu actuel'}],
                    value: 'append'
                } : null
            });
            if (!choice) return;
            const selected = rows.filter((row, i) => choice.selected[i]);
            if (!selected.length) return alert('Aucune ligne sélectionnée pour l’import.');
            const replace = choice.mode === 'replace';
            if (replace && S.mois.some(row => !rowIsEditable('mois', 'shared', row))) return alert('Le remplacement supprimerait des lignes validées et verrouillées. Demandez au manager la permission de modifier les lignes validées.');
            S.mois = replace ? selected : S.mois.concat(selected); auditLog('Import Excel', `Synthèse mensuelle · ${selected.length} ligne(s)`); save(); render();
            alert('Import terminé\n' + log.join('\n'))
        }
        /* ---- Générer synthèse (Tri/Retouche -> Synthèse mois) ---- */
        const today = () => {const d = new Date(), p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear()};
        async function genSyn() {
            const editableRows = S.triret.filter(r => rowIsEditable('triret', 'session', r));
            const rows = editableRows.filter(r => String(r[0]).trim());
            const lockedRows = S.triret.length - editableRows.length;
            if (!rows.length) return alert(lockedRows ? 'Toutes les lignes Tri/Ret sont validées et verrouillées. Demandez au manager la permission de modifier les lignes validées.' : 'Aucune ligne à traiter.');
            const bad = rows.filter(r => ctrl(r, 0) >= 2).length;
            if (!await uiConfirm(`Générer la synthèse avec ${rows.length} ligne(s) ?` + (bad ? `\n⚠ ${bad} ligne(s) en anomalie.` : '') + (lockedRows ? `\n${lockedRows} ligne(s) validée(s) resteront dans Tri/Retouche.` : '') + `\nLes lignes traitées seront retirées après le transfert.`, {title: 'Générer la synthèse', okLabel: 'Générer'})) return;
            const d = today();
            if (SERVER_AUTH_MODE) {
                const operationKey = `${KEY}-monthly-synthesis-${ME.id.toLowerCase()}`;
                let operationId;
                try {
                    operationId = sessionStorage.getItem(operationKey);
                    if (!operationId || !/^[0-9a-f-]{36}$/i.test(operationId)) {
                        operationId = crypto.randomUUID();
                        sessionStorage.setItem(operationKey, operationId);
                    }
                    await SERVER_SAVE_QUEUE;
                    const result = await serverApi('/api/data/monthly-synthesis', {
                        method: 'POST',
                        body: {operationId, date: d, sourceRows: editableRows.map(row => Array.from({length: 9}, (_, index) => row[index] ?? ''))}
                    });
                    await loadServerData();
                    sessionStorage.removeItem(operationKey);
                    tab = canTab('mois') ? 'mois' : 'triret';
                    render();
                    if (result.duplicate) alert('Cette synthèse avait déjà été enregistrée. Les données ont été rechargées.');
                    else alert(`Synthèse générée : ${result.accumulated} ligne(s) cumulée(s), ${result.created} nouvelle(s) ligne(s).`);
                } catch (error) {
                    console.error('Génération de la synthèse centralisée impossible.', error);
                    alert(error.status === 409
                        ? 'Les données Tri/Ret ont changé dans une autre session. Rechargez la page avant de réessayer.'
                        : `La synthèse centralisée n’a pas pu être enregistrée. Vos lignes Tri/Ret sont conservées. ${error.message || ''}`);
                }
                return;
            }
            // Cumul strict : Référence + Désignation + Tri/Ret + Commentaire + même date + même shift.
            // L'heure HH:MM n'est pas un critère en soi : elle sert uniquement à déterminer le shift.
            const normCum = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
            const k = r => JSON.stringify([
                normCum(r[0]),
                normCum(r[1]),
                normCum(r[3]),
                normCum(r[7]),
                dateOnly(r[8]),
                (shiftOf(r[8]) || {}).key || 'sans-shift'
            ]);
            const idx = new Map();
            S.mois.forEach((r, i) => {idx.set(k(r), i)}); let nw = 0, cu = 0;
            for (const r of rows) {
                const key = k(r), i = idx.get(key);
                if (i !== undefined) {const m = S.mois[i];[2, 4, 5, 6].forEach(j => m[j] = num(m[j]) + num(r[j])); cu++}
                else {S.mois.push([String(r[0]).trim().toUpperCase(), r[1], num(r[2]), r[3], num(r[4]), num(r[5]), num(r[6]), r[7], r[8] || d]); idx.set(key, S.mois.length - 1); nw++}
            }
            S.triret = S.triret.filter(r => !rowIsEditable('triret', 'session', r)); auditLog('Synthèse générée', `${rows.length} ligne(s) · ${cu} cumulée(s), ${nw} nouvelle(s)`); save(); tab = 'mois'; render(); alert(`Synthèse générée : ${cu} ligne(s) cumulée(s), ${nw} nouvelle(s) ligne(s).`)
        }
        /* ---- Import d'un tableau Excel vers Tri/Retouche (colonnes lues par leur titre) ---- */
        const nz = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/ ]/g, '').trim();
        function readAsArrayBuffer(file) {
            if (file.arrayBuffer) return file.arrayBuffer();
            return new Promise((resolve, reject) => {
                const rd = new FileReader();
                rd.onload = e => resolve(e.target.result);
                rd.onerror = () => reject(new Error('Lecture impossible'));
                rd.readAsArrayBuffer(file);
            });
        }
        // Compte uniquement les colonnes consécutives du tableau principal depuis A.
        // Les feuilles journalières peuvent contenir d'autres blocs à droite, séparés par une colonne vide.
        const leadingHeaderColumnCount = row => {
            let count = 0;
            for (const value of (row || [])) {
                if (String(value ?? '').trim() === '') break;
                count++;
            }
            return count;
        };
        function findImportHeader(data) {
            return data.findIndex(row => /^refs?($|\b)/.test(nz(row?.[0])) || nz(row?.[0]).startsWith('reference'));
        }
        function mapImportHeaders(header, kind) {
            const H = header.map(nz);
            const exact = names => H.findIndex(x => names.includes(x));
            const starts = names => H.findIndex(x => names.some(n => x.startsWith(n)));
            const has = names => H.findIndex(x => names.some(n => x.includes(n)));
            const first = (...values) => values.find(value => value >= 0) ?? -1;
            if (kind === 'stock') {
                const c = {
                    ref: first(starts(['ref']), exact(['article', 'code', 'sku']), starts(['code'])),
                    des: first(starts(['designation']), starts(['des']), exact(['libelle', 'produit'])),
                    qty: first(has(['quantite', 'qte', 'qty', 'stock', 'inventaire']), starts(['qte'])),
                    etat: has(['etat', 'statut', 'conform', 'retouch', 'cafut']),
                    seuil: has(['seuil', 'minimum', 'alerte']),
                    date: has(['date']),
                    time: has(['heure']),
                    comment: has(['comment', 'observ', 'remarque'])
                };
                return c.ref >= 0 && c.qty >= 0 ? c : null;
            }
            const c = {
                ref: starts(['ref']),
                des: starts(['designation']),
                qty: starts(['pieces entr', 'piece entr', 'quantite entr', 'quantite']),
                op: starts(['tri/ret', 'tri ret', 'tri']),
                comment: has(['comment', 'defaut', 'défaut'])
            };
            if (kind === 'triret') {
                c.ok = exact(['ok']);
                c.cf = starts(['conforme']);
                c.rt = has(['retouch']);
                c.nk = starts(['nok']);
                const valid = [c.ref, c.des, c.qty, c.op, c.rt, c.nk, c.comment].every(i => i >= 0) && (c.ok >= 0 || c.cf >= 0);
                return valid ? c : null;
            }
            c.team = starts(['unite', 'equipe']);
            c.cf = starts(['conforme']);
            c.rt = has(['retouch']);
            c.cafut = has(['cafut']);
            const valid = [c.ref, c.des, c.qty, c.op, c.team, c.cf, c.rt, c.cafut, c.comment].every(i => i >= 0);
            return valid ? c : null;
        }
        function findStockHeader(data) {
            for (let r = 0; r < Math.min(data.length, 30); r++) if (mapImportHeaders(data[r] || [], 'stock')) return r;
            return -1;
        }
        function detectOperationalSheet(sheetName, data, kind) {
            const headerRow = kind === 'stock' ? findStockHeader(data) : findImportHeader(data);
            if (headerRow < 0) return null;
            const header = data[headerRow] || [];
            const columnCount = leadingHeaderColumnCount(header);
            const name = nz(sheetName).replace(/\s+/g, ' ');
            if (kind === 'stock') {
                const columns = mapImportHeaders(header, kind);
                return columns ? {headerRow, header, columns, columnCount, nameMatches: true} : null;
            }
            const expectedColumns = kind === 'triret' ? 8 : 9;
            if (columnCount !== expectedColumns) return null;
            // Un nom qui désigne explicitement l'autre tableau est toujours écarté.
            if (kind === 'triret' && name.includes('rebut')) return null;
            if (kind === 'rebut' && (name.includes('retouche') || name === 'tri ret')) return null;
            const columns = mapImportHeaders(header.slice(0, expectedColumns), kind);
            if (!columns) return null;
            // Validation supplémentaire de l'identité de la feuille : nom explicite OU structure complète.
            const nameMatches = kind === 'rebut'
                ? name.includes('rebut')
                : (name === 'tri' || name.includes('tri ret') || name.includes('retouche'));
            return {headerRow, header, columns, columnCount, nameMatches};
        }
        function importFileMetadata(fileName) {
            const dateMatch = String(fileName).match(/(?:^|[^0-9])(\d{2})[-_.](\d{2})[-_.](\d{4})(?!\d)/);
            const date = dateMatch ? `${dateMatch[1]}/${dateMatch[2]}/${dateMatch[3]}` : nowStr();
            const base = String(fileName).replace(/\.[^.]+$/, '');
            const groupMatch = [...base.matchAll(/(?:^|[\s_-])(VSD|A)(?=$|[\s_-])/ig)].pop();
            return {date, group: groupMatch ? groupMatch[1].toUpperCase() : ''};
        }
        function buildImportedRows(data, detection, kind, metadata) {
            const {headerRow, columns: c} = detection;
            const rows = [];
            for (const source of data.slice(headerRow + 1)) {
                const g = index => index < 0 ? '' : source[index] ?? '';
                const ref = String(g(c.ref)).trim().toUpperCase();
                if (!ref) continue;
                if (kind === 'stock') {
                    const rawEtat = String(g(c.etat)).trim();
                    const etat = /cafut/i.test(rawEtat) ? 'À cafuter' : /retouch/i.test(rawEtat) ? 'À retoucher' : 'Conforme';
                    const rawDate = String(g(c.date)).trim();
                    const date = c.date >= 0 && rawDate && !/^\d{4,6}(?:\.\d+)?$/.test(rawDate) ? rawDate : metadata.date.slice(0, 10);
                    const time = c.time >= 0 ? String(g(c.time)).trim() : timeStr();
                    rows.push([ref, String(g(c.des)).trim(), num(g(c.qty)), etat, c.seuil >= 0 ? num(g(c.seuil)) : 0, date, time, String(g(c.comment)).trim()]);
                } else if (kind === 'triret') {
                    const retouche = num(g(c.rt));
                    const ok = c.ok >= 0 ? num(g(c.ok)) : num(g(c.cf)) + retouche;
                    rows.push([
                        ref, String(g(c.des)).trim(), num(g(c.qty)), String(g(c.op)).trim(),
                        ok, retouche, num(g(c.nk)), String(g(c.comment)).trim(), metadata.date
                    ]);
                } else {
                    rows.push([
                        ref, String(g(c.des)).trim(), num(g(c.qty)), String(g(c.op)).trim(),
                        String(g(c.team)).trim(), num(g(c.cf)), num(g(c.rt)), num(g(c.cafut)),
                        String(g(c.comment)).trim(), metadata.group, metadata.date
                    ]);
                }
            }
            return rows;
        }
        function detectLogiSheet(sheetName, data) {
            // Même mécanisme que l'import Rebut (9 colonnes), puis le stock natif (Référence + Quantité).
            for (const layout of ['rebut']) {
                const d = detectOperationalSheet(sheetName, data, layout);
                if (d) return {...d, layout};
            }
            const d = detectOperationalSheet(sheetName, data, 'stock');
            return d ? {...d, layout: 'stock'} : null;
        }
        function buildLogiRowsFromOperational(data, detection, metadata) {
            // Colonnes utiles : Référence, Désignation, Commentaire + les trois quantités Conforme / À retoucher / À cafuter.
            // Chaque quantité positive devient une ligne logistique avec son propre état. Les autres colonnes sont ignorées.
            const {headerRow, columns: c} = detection, rows = [];
            let skipped = 0;
            for (const source of data.slice(headerRow + 1)) {
                const g = index => index < 0 ? '' : source[index] ?? '';
                const ref = String(g(c.ref)).trim().toUpperCase();
                if (!ref) continue;
                const des = String(g(c.des)).trim(), comment = String(g(c.comment)).trim();
                const parts = [['Conforme', num(g(c.cf))], ['À retoucher', num(g(c.rt))], ['À cafuter', num(g(c.cafut))]].filter(p => p[1] > 0);
                if (!parts.length) {skipped++; continue}
                for (const [etat, qty] of parts) rows.push([ref, des, qty, etat, 0, metadata.date.slice(0, 10), timeStr(), comment]);
            }
            rows.skipped = skipped;
            return rows;
        }
        async function importOperationalFiles(kind, fileList, options = {}) {
            const files = Array.from(fileList || []);
            if (!files.length) return;
            if (!window.XLSX) return alert('La bibliothèque Excel n’est pas disponible. Vérifiez votre connexion Internet puis réessayez.');
            const isStock = kind === 'stock';
            const loc = isStock ? (options.locId ? logiLoc(options.locId) : null) : null;
            if (isStock && !loc) return alert('Emplacement de destination introuvable.');
            if (isStock && !logiActiveStock(loc.id)) return alert('Ouvrez un box de « ' + loc.name + ' » avant d’importer. Les références se rangent dans un box.');
            const expectedLabel = isStock
                ? 'Stock logistique (tableau Rebut à 9 colonnes, ou stock Référence + Quantité)'
                : kind === 'triret' ? 'Tri / Retouche (8 colonnes)' : 'Rebut (9 colonnes)';
            const candidates = [], readErrors = [];
            for (const file of files) {
                try {
                    const wb = XLSX.read(await readAsArrayBuffer(file), {type: 'array'});
                    const metadata = importFileMetadata(file.name);
                    for (const sheetName of wb.SheetNames) {
                        const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {header: 1, defval: ''});
                        const detection = kind === 'stock' ? detectLogiSheet(sheetName, data) : detectOperationalSheet(sheetName, data, kind);
                        if (!detection) continue;
                        const rows = kind === 'stock' && detection.layout !== 'stock' ? buildLogiRowsFromOperational(data, detection, metadata) : buildImportedRows(data, detection, kind, metadata);
                        if (rows.length) candidates.push({fileName: file.name, sheetName, rows, columns: detection.columnCount, nameMatches: detection.nameMatches, layout: detection.layout || '', skipped: rows.skipped || 0});
                    }
                } catch (error) {
                    readErrors.push(`${file.name} : ${error.message || 'fichier illisible'}`);
                }
            }
            const totalRows = candidates.reduce((sum, item) => sum + item.rows.length, 0);
            if (!candidates.length) {
                return alert(`Aucune feuille reconnue pour ${expectedLabel}.\n\nLa détection vérifie le nom de la feuille, le nombre de colonnes et les en-têtes obligatoires.\n\n${readErrors.join('\n')}`);
            }
            const details = candidates.map(item => `• ${item.fileName}  →  ${item.sheetName}${item.layout === 'rebut' ? ' [format Rebut]' : ''} (${item.columns} colonnes, ${item.rows.length} ligne(s)${item.skipped ? ', ' + item.skipped + ' ligne(s) sans quantité ignorée(s)' : ''})`).join('\n');
            const warning = readErrors.length ? `\n\nFichiers ignorés :\n${readErrors.join('\n')}` : '';
            const targetName = isStock ? (logiAddress(logiFindBox(logiContext.boxId)) || loc.name) : T[kind].n;
            const flat = [];
            candidates.forEach(item => item.rows.forEach(row => flat.push({item, row})));
            const previewColumns = isStock
                ? ['Fichier', 'Réf.', 'Désignation', 'Qté', 'État', 'Seuil', 'Date', 'Heure']
                : T[kind].h;
            const choice = await showImportPreview({
                title: isStock ? `Aperçu — Import vers ${targetName}` : `Aperçu — ${targetName}`,
                subtitle: `${files.length} fichier(s) · ${candidates.length} feuille(s) · ${totalRows} ligne(s) détectée(s)${readErrors.length ? ' · ' + readErrors.length + ' fichier(s) ignoré(s)' : ''}`,
                columns: previewColumns,
                items: flat.map(({item, row}) => ({
                    cells: isStock
                        ? [item.fileName, row[0], row[1], row[2], row[3], row[4], row[5], row[6]].map(v => String(v ?? ''))
                        : T[kind].h.map((_, j) => String(row[j] ?? '')),
                    tag: item.fileName
                }))
            });
            if (!choice) return;
            const chosen = flat.filter((_, i) => choice.selected[i]);
            if (!chosen.length) return alert('Aucune ligne sélectionnée pour l’import.');
            if (isStock) {
                const stock = logiRows(loc.id);
                for (const {row} of chosen) {
                    const found = stock.find(r => String(r[0]).trim().toUpperCase() === row[0] && (LOGI_ETATS.includes(r[3]) ? r[3] : 'Conforme') === row[3]);
                    if (found && !rowIsEditable('logi', loc.id, found)) {
                        return alert('L’import modifierait une ligne validée et verrouillée. Demandez au manager la permission de modifier les lignes validées.');
                    }
                }
                let added = 0, merged = 0;
                for (const {row} of chosen) {
                    const found = stock.find(r => String(r[0]).trim().toUpperCase() === row[0] && (LOGI_ETATS.includes(r[3]) ? r[3] : 'Conforme') === row[3]);
                    if (found) {
                        found[2] = num(found[2]) + num(row[2]);
                        if (!String(found[1]).trim()) found[1] = row[1];
                        if (num(row[4]) > 0) found[4] = num(row[4]);
                        if (!String(found[5]).trim()) found[5] = row[5];
                        if (!String(found[6]).trim()) found[6] = row[6];
                        merged++;
                    } else { stock.push(row); added++; }
                }
                save();
                const where = logiAddress(logiFindBox(logiContext.boxId)) || loc.name;
                auditLog('Import Excel logistique', `${where} · ${added} ajoutée(s), ${merged} cumulée(s)`);
                logiView[loc.id] = 'box'; tab = 'logi:' + loc.id;
                render();
                return alert(`Import terminé dans « ${where} » : ${added} nouvelle(s) référence(s), ${merged} quantité(s) cumulée(s).\n${candidates.length} feuille(s) reconnue(s) dans ${files.length} fichier(s).`);
            }
            for (const {row} of chosen) S[kind].push(row);
            auditLog('Import Excel', `${T[kind].n} · ${chosen.length} ligne(s)`);
            save();
            if (tab !== kind) tab = kind;
            render();
            alert(`${chosen.length} ligne(s) ajoutée(s) à ${T[kind].n}.\n${candidates.length} feuille(s) reconnue(s) dans ${files.length} fichier(s).`);
        }
        /* ---- Navigation clavier dans les tableaux (flèches) ---- */
        document.addEventListener('keydown', e => {
            const el = e.target, sl = el.tagName === 'SELECT'; if (!(el.tagName === 'INPUT' || sl) || !el.closest('td')) return;
            const k = e.key, td = el.closest('td'), tr = td.parentElement, i = [...tr.children].indexOf(td), q = x => x && x.querySelector('input,select'); let nx = null;
            if (!sl && (k === 'ArrowUp' || k === 'ArrowDown' || k === 'Enter')) {const r = k === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling; nx = r && q(r.children[i])}
            else if (k === 'ArrowLeft' && (sl || el.selectionStart === 0)) nx = q(td.previousElementSibling);
            else if (k === 'ArrowRight' && (sl || el.selectionEnd === el.value.length)) nx = q(td.nextElementSibling);
            if (nx) {e.preventDefault(); nx.focus(); nx.select && nx.select()}
        });
        /* ---- Sélection de lignes (supprimer / vider) ---- */
        const SEL = {}, sl = t => SEL[t] || (SEL[t] = {on: false, rows: new Set()}), kk = t => t === 'ref' ? 'datas' : t; let refShown = [];
        const idxs = t => t === 'ref' ? refShown : SH[t] ? tableEntries(t).map(x => x.i) : S[kk(t)].map((_, i) => i);
        const selTh = t => {const s = sl(t), a = idxs(t); return s.on ? `<th><input type="checkbox" onchange="selAll('${t}',this.checked)" title="Tout sélectionner"${a.length && a.every(i => s.rows.has(i)) ? ' checked' : ''}></th>` : ''};
        const selTd = (t, i) => sl(t).on ? `<td class="ro"><input type="checkbox" data-st="${t}" data-si="${i}"${sl(t).rows.has(i) ? ' checked' : ''}></td>` : '';
        const selBar = t => {const s = sl(t), canDelete = canDeleteRows(t); return `<button onclick="selToggle('${t}')">${s.on ? '✕ Quitter la sélection' : '☑ Sélectionner'}</button>` + (s.on ? `${canDelete ? `<button class="x" onclick="selDel('${t}')">🗑 Supprimer</button><button class="x" onclick="selClear('${t}')">⌫ Vider</button>` : '<span class="note">Suppression réservée aux utilisateurs autorisés</span>'}<span class="note"><b id="sc">${s.rows.size}</b> ligne(s) sélectionnée(s)</span>` : '')};
        const selToggle = t => {const s = sl(t); s.on = !s.on; s.rows.clear(); render()};
        const selAll = (t, on) => {const s = sl(t); s.rows.clear(); if (on) idxs(t).forEach(i => s.rows.add(i)); render()};
        async function selDel(t) {
            const scope = t === 'triret' || t === 'faux' ? 'session' : t === 'ref' ? 'shared' : 'shared';
            const section = t === 'ref' ? 'datas' : t;
            const selectedRows = [...sl(t).rows].map(index => S[kk(t)][index]);
            if (selectedRows.some(row => !rowIsEditable(section, scope, row))) return alert('La sélection contient une ou plusieurs lignes validées et verrouillées. Demandez au manager la permission de modifier les lignes validées.');
            if (t !== 'triret' && !await authorizeServerPermission('deleteRows', 'La suppression de lignes dans ce tableau n’est pas autorisée pour cette session. Demandez au manager d’activer la permission correspondante.')) {
                if (!SERVER_AUTH_MODE) auditLog('Suppression groupée refusée', (T[section] ? T[section].n : section) + ' · permission absente');
                return;
            }
            const s = sl(t), n = s.rows.size; if (!n) return alert('Aucune ligne sélectionnée.'); if (!await uiConfirm(`Supprimer définitivement ${n} ligne(s) ?`, {title: 'Supprimer la sélection', danger: true, okLabel: 'Supprimer'})) return;
            S[kk(t)] = S[kk(t)].filter((_, i) => !s.rows.has(i)); auditLog('Lignes supprimées', `${T[t] ? T[t].n : t} · ${n} ligne(s)`); s.rows.clear(); save(); render()
        }
        async function selClear(t) {
            const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
            const section = t === 'ref' ? 'datas' : t;
            const selectedRows = [...sl(t).rows].map(index => S[kk(t)][index]);
            if (selectedRows.some(row => !rowIsEditable(section, scope, row))) return alert('La sélection contient une ou plusieurs lignes validées et verrouillées. Demandez au manager la permission de modifier les lignes validées.');
            if (t !== 'triret' && !await authorizeServerPermission('deleteRows', 'Le vidage de lignes dans ce tableau n’est pas autorisé pour cette session. Demandez au manager d’activer la permission correspondante.')) {
                if (!SERVER_AUTH_MODE) auditLog('Vidage refusé', (T[section] ? T[section].n : section) + ' · permission absente');
                return;
            }
            const s = sl(t), n = s.rows.size; if (!n) return alert('Aucune ligne sélectionnée.'); if (!await uiConfirm(`Vider le contenu de ${n} ligne(s) ? Les lignes sont conservées.`, {title: 'Vider la sélection', danger: true, okLabel: 'Vider'})) return;
            S[kk(t)] = S[kk(t)].map((r, i) => s.rows.has(i) ? r.map(() => '') : r); auditLog('Lignes vidées', `${T[t] ? T[t].n : t} · ${n} ligne(s)`); s.rows.clear(); save(); render()
        }