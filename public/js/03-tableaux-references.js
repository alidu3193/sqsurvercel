        /* ---- Contrôle des quantités (ControlerLigne) : C = E + G ---- */
        function ctrl(r, mut) {
            let [c, e, g] = [r[2], r[4], r[6]].map(v => String(v ?? '').trim());
            if (!c && !e && !g) return 0; if (!c || !e || !g) return 1;
            if ([c, e, g].some(v => isNaN(v))) return 3;
            let C = +c, E = +e, G = +g; if (C < 0 || E < 0 || G < 0) return 3;
            if (C == 0) {C = E + G; mut && (r[2] = C)}
            if (E == 0) {E = C - G; if (E < 0) return 3; mut && (r[4] = E)}
            if (G == 0) {G = C - E; if (G < 0) return 3; mut && (r[6] = G)}
            return Math.abs(C - E - G) > 1e-6 ? 2 : 0
        }
        /* ---- Recherche référentiel (Workbook_SheetChange + UserForm1) ---- */
        async function search(t, i, j, v) {
            const q = v.toLowerCase(), seen = new Set(), out = [];
            const refs = await refApiSearch(q, j ? 'designation' : 'reference');
            for (const d of refs) {
                const a = String(d[0]).toLowerCase(), b = String(d[1]).toLowerCase();
                if (j ? b.includes(q) : a.endsWith(q)) {const k = a + '|' + b; if (!seen.has(k)) {seen.add(k); out.push(d); if (out.length >= 300) break} }
            }
            if (!out.length) return;
            const ul = $('#dlg ul'); ul.innerHTML = out.map((d, k) => `<li data-k="${k}"><b>${esc(d[0])}</b> — ${esc(d[1])} <small>${esc(d[2])}</small></li>`).join('');
            ul.onclick = e => {const li = e.target.closest('li'); if (!li) return; const d = out[li.dataset.k]; S[t][i][0] = d[0]; S[t][i][1] = d[1]; if (T[t].dt !== undefined && !(T[t].dtKeep && S[t][i][T[t].dt])) S[t][i][T[t].dt] = nowStr(); save(); $('#dlg').close(); refreshRow(t, i)};
            $('#dlg').showModal()
        }
        function refreshRow(t, i) {
            const cells = document.querySelectorAll(`[data-t="${t}"][data-i="${i}"]`);
            cells.forEach(el => {
                const j = +el.dataset.j; el.value = S[t][i][j] ?? ''; if (T[t].ctl && [2, 4, 6].includes(j)) {const L = ctrl(S[t][i], 0), parent = el.parentElement; parent.classList.remove('l1','l2','l3'); if (L) parent.classList.add('l' + L)}
            });
            // Une modification autorisée change la signature de la ligne : actualiser immédiatement son bouton.
            if (cells.length) {
                const row = cells[0].closest('tr');
                const button = row && row.querySelector('button.row-validation');
                if (button) {
                    const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
                    const validated = rowIsValidated(t, scope, S[t][i]);
                    button.classList.toggle('is-validated', validated);
                    button.textContent = validated ? '✅ Validée' : '✅ Valider';
                    button.disabled = validated && !canEditValidated();
                    if (button.disabled) button.title = 'Ligne verrouillée'; else button.removeAttribute('title');
                }
            }
        }
        /* ---- Tables éditables ---- */
        function tbl(t) {
            const c = T[t], rows = S[t];
            return `<div class="bar"><button onclick="addRow('${t}')">＋ Ligne</button><button onclick="proper('${t}')">🔤 Nom propre (toutes les colonnes)</button>${t === 'triret' ? `<button onclick="genSyn()">▶ Générer synthèse</button><button onclick="$('#fTriImport').click()">⬆ Importer Excel (Tri / Ret)</button><button onclick="expTri()">⬇ Exporter Tri / Ret (.xlsx)</button>` : ''}
 ${t === 'rebut' ? `<button onclick="$('#fRebutImport').click()">⬆ Importer Excel (Rebut)</button>${canExportShared() ? `<button onclick="expRebut()">⬇ Exporter Rebut (.xlsx)</button>` : ''}` : ''}${t === 'mois' && canExportShared() ? `<button onclick="expMois()">⬇ Exporter Synthèse mensuelle (.xlsx)</button>` : ''}${selBar(t)}<button class="x" onclick="resetTab('${t}')">↺ Réinitialiser</button><span class="note">${rows.length} lignes. Import multiple : sélectionnez un ou plusieurs classeurs ; les feuilles sont reconnues par leur nom, leurs en-têtes et leur nombre de colonnes.</span></div>
 <div class="wrap card"><table><tr>${selTh(t)}${c.h.map(h => `<th>${h}</th>`).join('')}<th></th></tr>${rows.map((r, i) => {
                const L = c.ctl ? ctrl(r, 0) : 0;
                const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
                return `<tr>${selTd(t, i)}${c.h.map((_, j) => `<td class="${[columnClass(j), c.ctl && [2, 4, 6].includes(j) && L ? 'l' + L : ''].filter(Boolean).join(' ')}">${cell(t, r, i, j)}${shiftBadgeCell(t, j, r)}</td>`).join('')}<td>${t === 'triret' ? '' : rowValidationButton(t, scope, i, r)}${canDeleteRows(t) && rowIsEditable(t, scope, r) ? `<button class="x" onclick="delRow('${t}',${i})">✕</button>` : ''}</td></tr>`
            }).join('')}</table></div>`
        }
        /* ---- Tableau PC structuré (Tri/Ret, Rebut, Synthèse mensuelle) ---- */
        const dateOnly = value => {
            const raw = String(value ?? '').trim();
            const match = raw.match(/^(\d{1,2}\/\d{1,2}\/\d{4})/);
            return match ? match[1].split('/').reverse().map(x => x.padStart(2, '0')).join('-') : raw.slice(0, 10);
        };
        /* ---- Équipes (shifts) : déduites de l'heure de la colonne Date ---- */
        const SHIFTS = [
            {k: 'matin', label: 'Matin', hours: '06–14', css: 'sh-m'},
            {k: 'apres', label: 'Après-midi', hours: '14–22', css: 'sh-a'},
            {k: 'nuit', label: 'Nuit', hours: '22–06', css: 'sh-n'},
            {k: 'vsd', label: 'Shift VSD', hours: 'jeu & ven 22–10', css: 'sh-v'}
        ];
        const SHIFT_BY_KEY = Object.fromEntries(SHIFTS.map((x, n) => [x.k, {...x, order: n}]));
        const SHIFT_TABLES = ['triret', 'rebut', 'mois'];
        const SHIFT_DATE_COL = {triret: 8, rebut: 10, mois: 8};
        const SH = Object.fromEntries(SHIFT_TABLES.map(t => [t, {shift: 'all', date: '', sort: false}]));
        const shiftOf = value => {
            const m = String(value ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[\sT]+(\d{1,2}):(\d{2}))?/);
            if (!m || m[4] === undefined) return null;
            const d = +m[1], mo = +m[2], y = +m[3], h = +m[4], mi = +m[5];
            if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
            const day = Date.UTC(y, mo - 1, d), prev = day - 864e5, wd = t => new Date(t).getUTCDay();
            if (new Date(day).getUTCDate() !== d) return null;
            const weekendStart = t => wd(t) === 4 || wd(t) === 5; /* jeudi ou vendredi */
            let key, start = day;
            if (h >= 22) key = weekendStart(day) ? 'vsd' : 'nuit';
            else if (h < 6) {start = prev; key = weekendStart(prev) ? 'vsd' : 'nuit'}
            else if (h < 10 && weekendStart(prev)) {start = prev; key = 'vsd'}
            else key = h < 14 ? 'matin' : 'apres';
            const p2 = n => String(n).padStart(2, '0');
            return {key, startDate: new Date(start).toISOString().slice(0, 10), stamp: `${y}-${p2(mo)}-${p2(d)} ${p2(h)}:${p2(mi)}`};
        };
        const shiftBadge = value => {
            const sh = shiftOf(value); if (!sh) return '';
            const x = SHIFT_BY_KEY[sh.key];
            return `<span class="sh-badge ${x.css}" title="${esc(x.label)} (${x.hours})">${esc(x.label)}</span>`;
        };
        const shiftBadgeCell = (t, j, r) => SH[t] && j === SHIFT_DATE_COL[t] ? shiftBadge(r[j]) : '';
        const rowMatchesFilters = (t, r) => {
            const st = SH[t], dateVal = t === 'mois' ? FM.date : st.date, col = SHIFT_DATE_COL[t];
            if (st.shift === 'all') return !dateVal || dateOnly(r[col]) === dateVal;
            const sh = shiftOf(r[col]);
            return !!sh && sh.key === st.shift && (!dateVal || sh.startDate === dateVal);
        };
        const tableEntries = t => {
            let entries = S[t].map((r, i) => ({r, i}));
            if (!SH[t]) return entries;
            entries = entries.filter(x => rowMatchesFilters(t, x.r));
            const col = SHIFT_DATE_COL[t];
            const newestFirst = (a, b) => {
                const da = dateOnly(a.r[col]), db = dateOnly(b.r[col]);
                const byDate = db.localeCompare(da, 'fr');
                if (byDate) return byDate;
                const sa = shiftOf(a.r[col]), sb = shiftOf(b.r[col]);
                const byTime = sa && sb ? sb.stamp.localeCompare(sa.stamp) : 0;
                return byTime || b.i - a.i;
            };
            // Ordre par défaut : du plus récent au plus ancien. Le filtre équipe
            // conserve cet ordre chronologique à l'intérieur de chaque équipe.
            if (!SH[t].sort) return entries.sort(newestFirst);
            return entries.map(x => ({x, s: shiftOf(x.r[col])})).sort((a, b) => {
                const ka = a.s ? SHIFT_BY_KEY[a.s.key].order : 9, kb = b.s ? SHIFT_BY_KEY[b.s.key].order : 9;
                return ka - kb || newestFirst(a.x, b.x);
            }).map(o => o.x);
        };
        const TABLE_PANEL_STATE = {filters: {}, actions: {}};
        const setTablePanelState = (kind, t, open) => { if (TABLE_PANEL_STATE[kind]) TABLE_PANEL_STATE[kind][t] = !!open; };
        const rowFilterMarkup = t => {
            if (!SH[t]) return '';
            const st = SH[t], dateVal = t === 'mois' ? FM.date : st.date;
            const dateAttr = t === 'mois' ? 'data-month-date id="monthlyDateFilter"' : `data-shift-date="${t}" id="rowDate-${t}"`;
            const chips = [['all', 'Toutes les équipes', '']].concat(SHIFTS.map(x => [x.k, x.label, x.hours]))
                .map(([k, label, hours]) => `<button type="button" class="sh-chip${st.shift === k ? ' on' : ''}" onclick="setShift('${t}','${k}')">${esc(label)}${hours ? `<small>${esc(hours)}</small>` : ''}</button>`).join('');
            const hint = st.shift === 'all' ? '' : '<div class="note">Avec une équipe choisie, la date correspond au jour de début de l’équipe (la nuit du 10/12 se termine le 11/12 à 06:00).</div>';
            const shiftLabel = st.shift === 'all' ? 'Toutes les équipes' : (SHIFTS.find(x => x.k === st.shift)?.label || 'Équipe sélectionnée');
            const dateLabel = dateVal ? dateVal.split('-').reverse().join('/') : 'Toutes les dates';
            const summary = `${dateLabel} · ${shiftLabel}${st.sort ? ' · Tri par équipe' : ''}`;
            return `<details class="tb-panel tb-filter-panel" ${TABLE_PANEL_STATE.filters[t] ? 'open' : ''} ontoggle="setTablePanelState('filters','${t}',this.open)"><summary><span class="tb-panel-title">Filtres</span><span class="tb-panel-summary">${esc(summary)}</span></summary><div class="row-filter"><div class="sh-row"><label for="${t === 'mois' ? 'monthlyDateFilter' : 'rowDate-' + t}">Date</label><input type="date" ${dateAttr} value="${esc(dateVal || '')}"><button type="button" class="tb-btn" onclick="clearRowDate('${t}')">Effacer</button><label class="sh-sort"><input type="checkbox" data-shift-sort="${t}"${st.sort ? ' checked' : ''}> Trier par équipe</label></div><div class="sh-row">${chips}</div>${hint}</div></details>`;
        };
        const clearRowDate = t => {if (t === 'mois') FM.date = ''; else SH[t].date = ''; sl(t).rows.clear(); render()};
        const setShift = (t, k) => {SH[t].shift = k; sl(t).rows.clear(); render()};
        const deskLimit = {};
        function deskMore(t) {deskLimit[t] = (deskLimit[t] || 100) + 100; render()}
        function tblDesktop(t) {
            const c = T[t], allRows = S[t];
            const entries = tableEntries(t);
            const rows = entries.map(x => x.r);
            const imp = t === 'triret' ? ['fTriImport', 'expTri()', 'Tri / Ret'] : t === 'rebut' ? ['fRebutImport', 'expRebut()', 'Rebut'] : t === 'mois' ? ['fMoisImport', 'expMois()', 'Synthèse mensuelle'] : null;
            const exportDataAllowed = t !== 'rebut' && t !== 'mois' || canExportShared();
            const ioBtns = imp ? `<div class="tb-group tb-io"><button class="tb-btn tb-import" onclick="$('#${imp[0]}').click()">⬆ Importer Excel</button>${exportDataAllowed ? `<button class="tb-btn tb-export" onclick="${imp[1]}">⬇ Exporter .xlsx</button>` : ''}</div>` : '';
            const scan = (t === 'triret' || t === 'rebut') ? `<button class="tb-btn" onclick="openScanner('${t}')">📷 Scanner</button>` : '';
            const synBtn = t === 'triret' ? `<button class="tb-btn" onclick="genSyn()">▶ Générer synthèse</button>` : '';
            const note = '';
            const quantityColumns = new Set(c.q || []);
            const columnClass = j => quantityColumns.has(j) ? 'qty-col' : j === 0 ? 'ref-col' : j === 1 ? 'desc-col' : '';
            const head = `<th class="idx">#</th>` + c.h.map((h, j) => `<th class="${columnClass(j)}">${h}</th>`).join('');
            const limit = deskLimit[t] || 100;
            const more = rows.length > limit ? `<button class="tb-btn m-more" onclick="deskMore('${t}')">Afficher 100 de plus (${rows.length - limit} restantes)</button>` : '';
            const body = rows.length ? rows.slice(0, limit).map((r, visibleIndex) => {
                const i = entries[visibleIndex].i;
                const L = c.ctl ? ctrl(r, 0) : 0;
                const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
                return `<tr>${selTd(t, i)}<td class="idx">${i + 1}</td>${c.h.map((_, j) => `<td class="${[columnClass(j), c.ctl && [2, 4, 6].includes(j) && L ? 'l' + L : ''].filter(Boolean).join(' ')}">${cell(t, r, i, j)}${shiftBadgeCell(t, j, r)}</td>`).join('')}<td class="act">${t === 'triret' ? '' : rowValidationButton(t, scope, i, r)}${canDeleteRows(t) && rowIsEditable(t, scope, r) ? `<button class="x" title="Supprimer la ligne" onclick="delRow('${t}',${i})">✕</button>` : ''}</td></tr>`
            }).join('') : `<tr><td class="empty" colspan="${c.h.length + 3}">Aucune ligne. Cliquez sur « ＋ Ligne » ou importez un classeur Excel.</td></tr>`;
            return `<div class="tb-head"><div><h2>${esc(c.n)}</h2><span class="tb-count">${rows.length} ligne(s) affichée(s)${rows.length !== allRows.length ? ` / ${allRows.length}` : ''}</span></div>${note ? `<div class="tb-note">${note}</div>` : ''}</div>
${rowFilterMarkup(t)}
<div class="tb-actions-row"><button class="tb-btn tb-primary tb-add-main" onclick="addRow('${t}')">＋ Ligne</button><details class="tb-panel tb-actions-panel" ${TABLE_PANEL_STATE.actions[t] ? 'open' : ''} ontoggle="setTablePanelState('actions','${t}',this.open)"><summary><span class="tb-panel-title">Autres actions</span><span class="tb-panel-summary">${[scan ? 'Scanner' : '', synBtn ? 'Générer synthèse' : '', imp ? 'Importer / Exporter' : '', 'Sélectionner', 'Réinitialiser'].filter(Boolean).join(' · ')}</span></summary><div class="tb-bar">
  <div class="tb-group">${scan}${synBtn}<button class="tb-btn" onclick="proper('${t}')">🔤 Nom propre</button></div>
  ${ioBtns}
  <div class="tb-group tb-sel">${selBar(t)}<button class="tb-btn tb-danger x" onclick="resetTab('${t}')">↺ Réinitialiser</button></div>
</div>${imp ? `<div class="tb-hint">Import multiple : sélectionnez un ou plusieurs classeurs ; les feuilles sont reconnues par leur nom, leurs en-têtes et leur nombre de colonnes.</div>` : ''}</details></div>
<div class="wrap card tb-card"><table class="tb"><thead><tr>${selTh(t)}${head}<th class="act"></th></tr></thead><tbody>${body}</tbody></table>${more}</div>`
        }
        const addRow = t => {const r = Array(T[t].h.length).fill(''); if (T[t].dt !== undefined) r[T[t].dt] = nowStr(); S[t].push(r); auditLog('Ligne ajoutée', `${T[t].n} · ligne ${S[t].length}`); save(); render()};
        const delRow = async (t, i) => {
            const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
            if (!rowIsEditable(t, scope, S[t][i])) return alert('Cette ligne est validée et verrouillée. Demandez au manager la permission de modifier les lignes validées.');
            if (t !== 'triret' && !await authorizeServerPermission('deleteRows', 'La suppression de lignes dans ce tableau n’est pas autorisée pour cette session. Demandez au manager d’activer la action « Supprimer des lignes ».')) {
                if (!SERVER_AUTH_MODE) auditLog('Suppression refusée', T[t] ? T[t].n + ' · ligne ' + (i + 1) : t);
                return;
            }
            const row = S[t][i];
            S[t].splice(i, 1); auditLog('Ligne supprimée', `${T[t].n} · ${row && row[0] ? row[0] : 'ligne ' + (i + 1)}`); save(); render()
        };
        const proper = t => {
            const c = T[t]; S[t].forEach(r => {
                const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
                if (!rowIsEditable(t, scope, r)) return;
                for (let j = 0; j < c.h.length; j++) {
                    if (typeof r[j] !== 'string' || (c.selects && c.selects[j])) continue;
                    r[j] = j === 0 ? r[j].toUpperCase() : r[j].replace(/\p{L}+/gu, w => w[0].toUpperCase() + w.slice(1).toLowerCase())
                }
            }); save(); render()
        };
        const cell = (t, r, i, j) => {
            const c = T[t], a = `data-t="${t}" data-i="${i}" data-j="${j}"`;
            const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
            const disabled = rowIsEditable(t, scope, r) ? '' : ' disabled';
            const opts = c.selects && c.selects[j];
            if (opts) {
                const current = String(r[j] ?? '').trim();
                const match = matchOption(opts, current);
                const legacy = current && !match ? `<option value="${esc(current)}" selected>${esc(current)} (ancienne valeur)</option>` : '';
                return `<select ${a}${disabled}><option value=""></option>${legacy}${opts.map(x => `<option value="${esc(x)}"${match === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
            }
            return `<input spellcheck="true" lang="fr" value="${esc(r[j])}" ${a}${j === c.ro || disabled ? ' readonly' : ''}>`
        };
        /* ---- Références fausses (moteur type VBA CorrectionReferences) ---- */
        /* Portage fidèle du scoring VBA :
           1) Exact après normalisation (A-Z0-9) → CONFORME
           2) Candidats ratio caractères communs ≥ 70 %
           3) Score 0-100 : 35 % ratio + 30 % sous-chaîne consécutive + 20 % LCS + 15 % (1−Levenshtein)
              +5 si ≥ 7 car. consécutifs, + bonus fréquence inventaire
           4) HAUTE (score ≥ 80 et marge ≥ 5) → auto ; MOYENNE (≥ 65) / FAIBLE → proposition
        */
        const REF_CORR = {
            SEUIL_RATIO: 0.7,
            SEUIL_CONSECUTIF: 7,
            SCORE_HAUTE: 80,
            SCORE_MOYENNE: 65,
            MARGE_MIN: 5,
            AUTO_HAUTE: true,
            NB_TOP: 3
        };
        function refNormaliser(v) {
            const s = String(v ?? '').toUpperCase();
            let r = '';
            for (let i = 0; i < s.length; i++) {
                const c = s.charCodeAt(i);
                if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90)) r += s[i];
            }
            return r;
        }
        function refIdxCar(c) {
            if (c >= 48 && c <= 57) return c - 48;
            if (c >= 65 && c <= 90) return c - 55;
            return -1;
        }
        function refCharCounts(s) {
            const cs = new Array(36).fill(0);
            for (let i = 0; i < s.length; i++) {
                const k = refIdxCar(s.charCodeAt(i));
                if (k >= 0) cs[k]++;
            }
            return cs;
        }
        function refPlusLongueSousChaine(a, b) {
            const la = a.length, lb = b.length;
            let best = 0, p = new Array(lb + 1).fill(0), c = new Array(lb + 1).fill(0);
            for (let i = 1; i <= la; i++) {
                for (let j = 1; j <= lb; j++) {
                    if (a[i - 1] === b[j - 1]) {
                        c[j] = p[j - 1] + 1;
                        if (c[j] > best) best = c[j];
                    } else c[j] = 0;
                }
                const tmp = p; p = c; c = tmp;
                c.fill(0);
            }
            return best;
        }
        function refPlusLongueSousSequence(a, b) {
            const la = a.length, lb = b.length;
            let p = new Array(lb + 1).fill(0), c = new Array(lb + 1).fill(0);
            for (let i = 1; i <= la; i++) {
                c[0] = 0;
                for (let j = 1; j <= lb; j++) {
                    if (a[i - 1] === b[j - 1]) c[j] = p[j - 1] + 1;
                    else c[j] = p[j] >= c[j - 1] ? p[j] : c[j - 1];
                }
                const tmp = p; p = c; c = tmp;
            }
            return p[lb];
        }
        function refLevenshtein(a, b) {
            const la = a.length, lb = b.length;
            let p = new Array(lb + 1), c = new Array(lb + 1);
            for (let j = 0; j <= lb; j++) p[j] = j;
            for (let i = 1; i <= la; i++) {
                c[0] = i;
                for (let j = 1; j <= lb; j++) {
                    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                    let m = p[j] + 1;
                    if (c[j - 1] + 1 < m) m = c[j - 1] + 1;
                    if (p[j - 1] + cost < m) m = p[j - 1] + cost;
                    c[j] = m;
                }
                const tmp = p; p = c; c = tmp;
            }
            return p[lb];
        }
        function refJaroWinkler(s1, s2) {
            if (s1 === s2) return 1;
            const len1 = s1.length, len2 = s2.length;
            if (!len1 || !len2) return 0;
            const matchDist = Math.max(0, Math.floor(Math.max(len1, len2) / 2) - 1);
            const m1 = new Array(len1).fill(false), m2 = new Array(len2).fill(false);
            let matches = 0, transpositions = 0;
            for (let i = 0; i < len1; i++) {
                const start = Math.max(0, i - matchDist), end = Math.min(i + matchDist + 1, len2);
                for (let j = start; j < end; j++) {
                    if (m2[j] || s1[i] !== s2[j]) continue;
                    m1[i] = m2[j] = true; matches++; break;
                }
            }
            if (!matches) return 0;
            let k = 0;
            for (let i = 0; i < len1; i++) {
                if (!m1[i]) continue;
                while (!m2[k]) k++;
                if (s1[i] !== s2[k]) transpositions++;
                k++;
            }
            const jaro = (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;
            let prefix = 0;
            const maxP = Math.min(4, len1, len2);
            while (prefix < maxP && s1[prefix] === s2[prefix]) prefix++;
            return jaro + prefix * 0.1 * (1 - jaro);
        }
        function refDigitRuns(s) {
            const runs = [];
            let cur = '';
            for (let i = 0; i < s.length; i++) {
                const ch = s[i];
                if (ch >= '0' && ch <= '9') cur += ch;
                else { if (cur.length >= 2) runs.push(cur); cur = ''; }
            }
            if (cur.length >= 2) runs.push(cur);
            return runs;
        }
        function refEvaluer(s, refKey, refOrig, refDes, refCnt, refFreq) {
            const nRef = refKey.length;
            const ls = s.length;
            const cs = refCharCounts(s);
            const dist = [];
            for (let k = 0; k < 36; k++) if (cs[k] > 0) dist.push(k);

            let best = 0;
            const rat = new Array(nRef).fill(0);
            for (let i = 0; i < nRef; i++) {
                const lr = refKey[i].length;
                const mx = Math.max(lr, ls), mn = Math.min(lr, ls);
                if (mn / mx >= REF_CORR.SEUIL_RATIO - 1e-9) {
                    let inter = 0;
                    for (const k of dist) {
                        const c2 = refCnt[i][k];
                        inter += cs[k] < c2 ? cs[k] : c2;
                    }
                    rat[i] = inter / mx;
                    if (rat[i] > best) best = rat[i];
                }
            }
            if (best < REF_CORR.SEUIL_RATIO - 1e-9) {
                return { statut: 'SANS_MATCH' };
            }

            const cI = [];
            for (let i = 0; i < nRef; i++) {
                if (rat[i] >= REF_CORR.SEUIL_RATIO - 1e-9 && rat[i] >= best - 0.15) cI.push(i);
            }

            const topS = [-1, -1, -1], topI = [0, 0, 0], topC = [0, 0, 0];
            for (const i of cI) {
                const t = refKey[i];
                const lr = t.length;
                const mxl = Math.max(lr, ls);
                const subs = refPlusLongueSousChaine(s, t);
                const lcs = refPlusLongueSousSequence(s, t);
                const lev = refLevenshtein(s, t);
                const jw = refJaroWinkler(s, t);
                // Score avancé (base VBA + Jaro-Winkler + runs numériques)
                // 25% ratio car. · 22% sous-chaîne consécutive · 15% LCS · 12% Levenshtein · 18% Jaro-Winkler · 8% préfixe
                let prefix = 0;
                const limP = Math.min(s.length, t.length);
                while (prefix < limP && s[prefix] === t[prefix]) prefix++;
                const prefixRatio = limP ? prefix / Math.max(s.length, t.length) : 0;
                let sc = 100 * (
                    0.25 * rat[i] +
                    0.22 * (subs / mxl) +
                    0.15 * (lcs / mxl) +
                    0.12 * (1 - lev / mxl) +
                    0.18 * jw +
                    0.08 * prefixRatio
                );
                if (subs >= REF_CORR.SEUIL_CONSECUTIF) sc += 5;
                if (subs >= 10) sc += 2;
                // Bonus si une séquence numérique significative est partagée (ex. 12345 dans les deux)
                const runsS = refDigitRuns(s), runsT = new Set(refDigitRuns(t));
                for (const run of runsS) {
                    if (runsT.has(run) && run.length >= 3) { sc += Math.min(4, run.length - 1); break; }
                }
                // Pénalité écart de longueur fort
                const lenDiff = Math.abs(s.length - t.length) / Math.max(s.length, t.length);
                if (lenDiff > 0.35) sc -= 6 * (lenDiff - 0.35);
                const freq = refFreq[i] || 0;
                sc += freq > 50 ? 1.5 : freq / 40;
                if (sc > 100) sc = 100;
                if (sc < 0) sc = 0;

                if (sc > topS[2]) {
                    let p = 2;
                    while (p > 0 && sc > topS[p - 1]) {
                        topS[p] = topS[p - 1]; topI[p] = topI[p - 1]; topC[p] = topC[p - 1];
                        p--;
                    }
                    topS[p] = sc; topI[p] = i; topC[p] = subs;
                }
            }

            const marge = topS[1] < 0 ? 100 : topS[0] - topS[1];
            let niv;
            if (topS[0] >= REF_CORR.SCORE_HAUTE && marge >= REF_CORR.MARGE_MIN) niv = 'HAUTE';
            else if (topS[0] >= REF_CORR.SCORE_MOYENNE) niv = 'MOYENNE';
            else niv = 'FAIBLE';

            const parts = [];
            for (let j = 0; j < 3; j++) {
                if (topS[j] >= 0) parts.push(`${refOrig[topI[j]]} (${Math.round(topS[j])} pts, ${topC[j]} consec.)`);
            }
            const topTxt = parts.join('  |  ') + (marge < 100 ? `  [marge ${marge.toFixed(1)}]` : '');

            const cands = [];
            for (let j = 0; j < 3; j++) {
                if (topS[j] >= 0) {
                    cands.push({
                        ref: refOrig[topI[j]],
                        des: refDes[topI[j]] ?? '',
                        score: Math.round(topS[j] * 10) / 10,
                        consec: topC[j]
                    });
                }
            }
            return {
                statut: 'OK',
                prop: refOrig[topI[0]],
                score: Math.round(topS[0] * 10) / 10,
                niv,
                top: topTxt,
                des: refDes[topI[0]] ?? '',
                cands
            };
        }

        function applyFauxCandidate(rowIndex, candIndex) {
            const r = S.faux[rowIndex];
            if (!r || !Array.isArray(r[4]) || !r[4][candIndex]) return;
            const c = r[4][candIndex];
            r[1] = c.ref;
            r[2] = c.des;
            r[3] = `${c.score} · CHOIX`;
            save();
            render();
        }
        async function fix() {
            const t0 = performance.now();
            const allRefs = await refApiList(0, 50000);
            if (!allRefs || !allRefs.length) {
                return alert('Référentiel DATAS vide. Importez d’abord la feuille DATAS.');
            }

            // Chargement référentiel (clés normalisées uniques)
            const dRef = new Map();
            const refKey = [], refOrig = [], refDes = [], refCnt = [], refFreq = [];
            for (const d of allRefs) {
                const k = refNormaliser(d[0]);
                if (!k || dRef.has(k)) continue;
                const n = refKey.length;
                dRef.set(k, n);
                refKey.push(k);
                refOrig.push(d[0]);
                refDes.push(d[1] ?? '');
                refCnt.push(refCharCounts(k));
                refFreq.push(0);
            }
            if (!refKey.length) return alert('Référentiel illisible.');

            // Fréquence dans l’inventaire à corriger (départage)
            for (const r of S.faux) {
                const k = refNormaliser(r[0]);
                if (k && dRef.has(k)) refFreq[dRef.get(k)]++;
            }

            const cache = new Map();
            const stats = {};
            let n = 0;
            for (const r of S.faux) {
                n++;
                const raw = r[0];
                const k = refNormaliser(raw);
                if (!k) {
                    r[1] = ''; r[2] = ''; r[3] = 'VIDE'; r[4] = [];
                    stats.VIDE = (stats.VIDE || 0) + 1;
                    continue;
                }
                if (dRef.has(k)) {
                    const idx = dRef.get(k);
                    r[1] = refOrig[idx];
                    r[2] = refDes[idx];
                    r[4] = [];
                    if (String(raw) === String(refOrig[idx])) {
                        r[3] = '100 · CONFORME';
                        stats.CONFORME = (stats.CONFORME || 0) + 1;
                    } else {
                        r[3] = '100 · CONFORME_NORMALISE';
                        stats.CONFORME_NORMALISE = (stats.CONFORME_NORMALISE || 0) + 1;
                    }
                    continue;
                }
                let ev = cache.get(k);
                if (!ev) {
                    ev = refEvaluer(k, refKey, refOrig, refDes, refCnt, refFreq);
                    cache.set(k, ev);
                }
                if (ev.statut === 'SANS_MATCH') {
                    r[1] = 'Aucune correspondance fiable';
                    r[2] = '';
                    r[3] = 'SANS_MATCH';
                    r[4] = [];
                    stats.SANS_MATCH = (stats.SANS_MATCH || 0) + 1;
                } else {
                    r[1] = ev.prop;
                    r[2] = ev.des;
                    r[3] = `${ev.score} · ${ev.niv}`;
                    r[4] = ev.cands || [];
                    if (REF_CORR.AUTO_HAUTE && ev.niv === 'HAUTE') {
                        stats.CORRIGEE_AUTO = (stats.CORRIGEE_AUTO || 0) + 1;
                    } else {
                        stats.A_VALIDER = (stats.A_VALIDER || 0) + 1;
                    }
                }
            }

            S.seuil = S.seuil || 6;
            save();
            render();
            const sec = ((performance.now() - t0) / 1000).toFixed(1);
            const lines = Object.keys(stats).map(k => `${k} : ${stats[k]}`);
            alert(`Terminé en ${sec} s sur ${n} ligne(s).\n\n${lines.join('\n')}\n\nHAUTE → corrigée automatiquement.\nMOYENNE / FAIBLE → choisissez parmi les candidats proposés (liste déroulante).`);
        }