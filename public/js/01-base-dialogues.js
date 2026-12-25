        const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

        /* ---- Fenêtres applicatives : remplacent alert / confirm / prompt du navigateur ---- */
        let uiQueue = Promise.resolve();
        function uiShow(options) {
            const opts = options || {};
            const task = () => new Promise(done => {
                const kind = opts.kind || 'alert';
                const dlg = $('#uiDlg');
                if (!dlg) {
                    console.error('Fenêtre de dialogue applicative indisponible.');
                    done(kind === 'prompt' ? null : kind === 'confirm' ? false : undefined);
                    return;
                }
                dlg.dataset.kind = kind;
                $('#uiTitle').textContent = opts.title || (kind === 'prompt' ? 'Saisie' : kind === 'confirm' ? 'Confirmation' : 'Information');
                $('#uiText').textContent = String(opts.message ?? '');
                const detail = $('#uiDetail');
                if (opts.detail) {detail.hidden = false; detail.textContent = String(opts.detail)} else {detail.hidden = true; detail.textContent = ''}
                const field = $('#uiField'), input = $('#uiInput');
                if (kind === 'prompt') {
                    field.hidden = false;
                    $('#uiFieldLabel').textContent = opts.label || '';
                    input.value = opts.value ?? '';
                    input.placeholder = opts.placeholder || '';
                    input.type = opts.inputType || 'text';
                } else {field.hidden = true; input.value = ''}
                $('#uiOkBtn').textContent = opts.okLabel || (kind === 'prompt' ? 'Valider' : 'OK');
                $('#uiCancelBtn').textContent = opts.cancelLabel || 'Annuler';
                $('#uiOkBtn').className = 'ui-btn ' + (opts.danger ? 'dng' : 'pri');
                let settled = false;
                const finish = value => {
                    if (settled) return;
                    settled = true;
                    dlg.oncancel = null;
                    $('#uiOkBtn').onclick = null;
                    $('#uiCancelBtn').onclick = null;
                    input.onkeydown = null;
                    if (dlg.open) dlg.close();
                    done(value);
                };
                $('#uiOkBtn').onclick = () => finish(kind === 'prompt' ? input.value : true);
                $('#uiCancelBtn').onclick = () => finish(kind === 'prompt' ? null : false);
                dlg.oncancel = event => {event.preventDefault(); finish(kind === 'prompt' ? null : false)};
                input.onkeydown = event => {if (event.key === 'Enter') {event.preventDefault(); $('#uiOkBtn').click()}};
                dlg.showModal();
                setTimeout(() => {try {(kind === 'prompt' ? input : $('#uiOkBtn')).focus()} catch { }}, 30);
            });
            const result = uiQueue.then(task, task);
            uiQueue = result.then(() => undefined, () => undefined);
            return result;
        }
        const uiAlert = (message, options = {}) => uiShow({...options, kind: 'alert', message});
        const uiConfirm = (message, options = {}) => uiShow({...options, kind: 'confirm', message}).then(value => value === true);
        const uiPrompt = (message, value = '', options = {}) => uiShow({...options, kind: 'prompt', message, value, label: options.label || ''}).then(result => result === null ? null : String(result));
        // Tous les appels existants à alert() passent désormais par la fenêtre de l'application.
        window.alert = function (message) {uiAlert(String(message ?? ''))};

        /* ---- Aperçu des imports : choix des lignes avant application ---- */
        let pvState = null;
        function showImportPreview(config) {
            return new Promise(resolve => {
                const dlg = $('#previewDlg');
                const items = (config.items || []).map(item => ({cells: item.cells || [], tag: item.tag || '', on: item.on !== false}));
                if (!items.length) {resolve(null); return}
                if (!dlg || pvState) {
                    console.error('Aperçu d’import indisponible ou déjà ouvert; aucun import ne sera appliqué.');
                    resolve(null);
                    return;
                }
                const modeSel = $('#pvMode'), modeWrap = $('#pvModeWrap');
                if (config.mode && Array.isArray(config.mode.options) && config.mode.options.length) {
                    modeWrap.style.display = '';
                    modeSel.innerHTML = config.mode.options.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
                    modeSel.value = config.mode.value || config.mode.options[0].value;
                } else {modeWrap.style.display = 'none'; modeSel.innerHTML = ''}
                $('#pvTitle').textContent = config.title || 'Aperçu avant import';
                $('#pvSub').textContent = config.subtitle || '';
                const head = ['<th style="width:34px"><input type="checkbox" checked onchange="pvSelectAll(this.checked)" aria-label="Tout sélectionner"></th>'];
                (config.columns || []).forEach(label => head.push(`<th>${esc(label)}</th>`));
                $('#pvHead').innerHTML = `<tr>${head.join('')}</tr>`;
                pvState = {dlg, items, resolve, modeSel};
                dlg.oncancel = event => {event.preventDefault(); pvCancel()};
                pvRender();
                if (!dlg.open) dlg.showModal();
            });
        }
        function pvRender() {
            if (!pvState) return;
            const {items} = pvState;
            $('#pvBody').innerHTML = items.map((item, i) => `<tr class="${item.on ? '' : 'pv-off'}"><td><input type="checkbox" ${item.on ? 'checked' : ''} onchange="pvToggle(${i}, this.checked)" aria-label="Ligne ${i + 1}"></td>${item.cells.map(cell => `<td title="${esc(cell)}">${esc(cell)}</td>`).join('')}</tr>`).join('');
            const count = items.filter(item => item.on).length;
            $('#pvCount').textContent = `${count} / ${items.length} ligne(s) sélectionnée(s)`;
            $('#pvImportBtn').disabled = count === 0;
            $('#pvImportBtn').textContent = count ? `✓ Importer ${count} ligne(s)` : 'Aucune ligne sélectionnée';
        }
        function pvToggle(index, on) {
            if (!pvState || !pvState.items[index]) return;
            pvState.items[index].on = !!on;
            pvRender();
        }
        function pvSelectAll(on) {
            if (!pvState) return;
            pvState.items.forEach(item => {item.on = !!on});
            pvRender();
        }
        function pvClose(result) {
            if (!pvState) return;
            const state = pvState;
            pvState = null;
            state.dlg.oncancel = null;
            if (state.dlg.open) state.dlg.close();
            state.resolve(result);
        }
        function pvCancel() {pvClose(null)}
        function pvConfirm() {
            if (!pvState) return;
            const selected = pvState.items.map(item => item.on);
            if (!selected.some(Boolean)) return;
            const mode = pvState.modeSel && pvState.modeSel.value ? pvState.modeSel.value : null;
            pvClose({selected, mode});
        }

        const KEY = 'synthese-qualite-v1', num = v => {const n = parseFloat(v); return isFinite(n) ? n : 0};
        const SELECT_OPTIONS = {
            // Tri/Ret et Synthèse mensuelle : les quatre opérations autorisées.
            triretOp: ['Tri', 'Retouche', 'Charge', 'Test'],
            // Rebut conserve volontairement son ancienne liste de deux choix.
            rebutOp: ['Tri', 'Retouche'],
            comment: ['Conforme', 'Non conforme', 'Cassé fissuré', 'Rayure', 'Frayure', 'Déformation', 'Mal fixé', 'Coupé détérioré', 'Diversité', 'Manque', 'Écaillage'],
            unite: ['Hc', 'Lsr', 'Mv', 'Btu'],
            group: ['A', 'B', 'C', 'VSD']
        };
        const normOption = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
        const matchOption = (opts, value) => {
            const n = normOption(value);
            if (!n) return '';
            if (opts === SELECT_OPTIONS.triretOp || opts === SELECT_OPTIONS.rebutOp) {
                if (n.startsWith('retouch')) return 'Retouche';
                if (n === 'tri' || n.startsWith('tri ')) return 'Tri';
                if (opts === SELECT_OPTIONS.triretOp) {
                    if (n === 'charge') return 'Charge';
                    if (n === 'test') return 'Test';
                }
            }
            return opts.find(x => normOption(x) === n) || '';
        };
        const T = {
            triret: {n: 'Tri / Retouche', h: ['Références', 'Désignations', 'Pièces entrantes', 'Tri/Ret', 'Ok', 'Retouché', 'Nok', 'Commentaires', 'Date'], q: [2, 4, 5, 6], ctl: 1, dt: 8, selects: {3: SELECT_OPTIONS.triretOp, 7: SELECT_OPTIONS.comment}},
            rebut: {n: 'Rebut', h: ['Références', 'Désignations', 'Pièces entrantes', 'Tri/Ret', 'Unité', 'Conforme', 'À retoucher', 'À cafuter', 'Commentaires', 'Groupe', 'Date'], q: [2, 5, 6, 7], dt: 10, selects: {3: SELECT_OPTIONS.rebutOp, 4: SELECT_OPTIONS.unite, 8: SELECT_OPTIONS.comment, 9: SELECT_OPTIONS.group}},
            mois: {n: 'Synthèse mensuelle', h: ['Références', 'Désignations', 'Pièces entrantes', 'Tri/Ret', 'Ok', 'Retouché', 'Nok', 'Commentaires', 'Date'], q: [2, 4, 5, 6], dt: 8, dtKeep: true, selects: {3: SELECT_OPTIONS.triretOp, 7: SELECT_OPTIONS.comment}}
        };
        let DESIGN = 'ios-glass', THEME_MODES = {evasion: 'light', 'ios-glass': 'dark', horizon: 'light'}, TH = 'dark'; try { const systemMode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; const savedDesign = localStorage.getItem(KEY + '-design'); DESIGN = ['evasion', 'ios-glass', 'horizon'].includes(savedDesign) ? savedDesign : 'ios-glass'; THEME_MODES.evasion = localStorage.getItem(KEY + '-evasion-th') || systemMode; THEME_MODES['ios-glass'] = localStorage.getItem(KEY + '-ios-glass-th') || 'dark'; THEME_MODES.horizon = localStorage.getItem(KEY + '-horizon-th') || 'light'; TH = THEME_MODES[DESIGN] || 'dark'; } catch { }
        class ReferenceCache {
            constructor(max = 100) {this.max = max; this.map = new Map();}
            get(k) {if (!this.map.has(k)) return undefined; const v = this.map.get(k); this.map.delete(k); this.map.set(k, v); return v;}
            set(k, v) {if (this.map.has(k)) this.map.delete(k); else if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value); this.map.set(k, v);}
            invalidate() {this.map.clear();}
        }
        const REF_CACHE = new ReferenceCache(100);
        const REF_SEARCH_TTL = 5 * 60 * 1000, REF_SEARCH_PENDING = new Map();
        function normalizeRefRow(d) {
            if (Array.isArray(d)) return [String(d[0] ?? ''), String(d[1] ?? ''), String(d[2] ?? '')];
            if (d && typeof d === 'object') {
                return [
                    String(d.reference ?? d.ref ?? d.Référence ?? d[0] ?? ''),
                    String(d.designation ?? d.des ?? d.Désignation ?? d[1] ?? ''),
                    String(d.type ?? d.Type ?? d[2] ?? '')
                ];
            }
            return ['', '', ''];
        }
        function localRefSearch(q, field) {
            const needle = String(q || '').toLowerCase();
            if (!needle) return [];
            const out = [], seen = new Set();
            for (const raw of (Array.isArray(S.datas) ? S.datas : [])) {
                const d = normalizeRefRow(raw);
                const a = d[0].toLowerCase(), b = d[1].toLowerCase();
                const ok = field === 'designation' ? b.includes(needle) : (a.includes(needle) || a.endsWith(needle));
                if (!ok) continue;
                const k = a + '|' + b;
                if (seen.has(k)) continue;
                seen.add(k);
                out.push(d);
                if (out.length >= 300) break;
            }
            return out;
        }
        async function refApiSearch(q, field) {
            const key = (field || '') + ':' + q, hit = REF_CACHE.get(key);
            if (hit && Date.now() - hit.t < REF_SEARCH_TTL) return hit.v.map(normalizeRefRow);
            if (REF_SEARCH_PENDING.has(key)) return REF_SEARCH_PENDING.get(key);
            const p = (async () => {
                try {
                    const res = await serverApi(`/api/references/search?q=${encodeURIComponent(q)}${field ? '&field=' + field + '&limit=300' : ''}`);
                    const list = (Array.isArray(res) ? res : (res.references || res.datas || [])).map(normalizeRefRow);
                    if (list.length) {
                        REF_CACHE.set(key, {t: Date.now(), v: list});
                        return list;
                    }
                } catch (error) {
                    console.warn('Recherche référentiel serveur indisponible, repli local.', error);
                }
                const local = localRefSearch(q, field);
                REF_CACHE.set(key, {t: Date.now(), v: local});
                return local;
            })();
            REF_SEARCH_PENDING.set(key, p);
            try {return await p} finally {REF_SEARCH_PENDING.delete(key)}
        }
        async function refApiLookup(reference) {const res = await serverApi(`/api/references/lookup?reference=${encodeURIComponent(reference)}`); return res.matches || [];}
        async function refApiList(offset = 0, limit = 20000) {const res = await serverApi(`/api/references?offset=${offset}&limit=${limit}`); return Array.isArray(res) ? res : (res.references || res.datas || []);}
        async function refApiRestore() {await serverApi('/api/references/restore', {method: 'POST'}); REF_CACHE.invalidate();}
        let S = {listing: [], datas: [], triret: [], rebut: [], faux: [], mois: [], rowLocks: [], seuil: 6, logi: {locations: [{id: 'depot1', name: 'DZLINK 5'}, {id: 'depot2', name: 'DZLINK 4'}, {id: 'yard', name: 'Yard'}, {id: 'usine', name: 'Usine'}], stock: {usine: [], depot1: [], depot2: [], yard: []}, boxes: {usine: [], depot1: [], depot2: []}, containers: [], transfers: [], arrivals: []}}, tab = 'triret', FM = {}, charts = [];
        const SERVER_ROW_IDS = new WeakMap();
        let SERVER_DATA_REVISION = 0, SERVER_SAVE_QUEUE = Promise.resolve(), SERVER_SAVE_BLOCKED = false, SERVER_SAVE_PENDING = 0, SERVER_SYNC_BUSY = false;
        const save = () => {
            if (SERVER_AUTH_MODE) {
                if (!SERVER_DATA_READY || !ME || SERVER_SAVE_BLOCKED) return;
                SERVER_SAVE_PENDING++;
                SERVER_SAVE_QUEUE = SERVER_SAVE_QUEUE.then(queueServerSave).finally(() => {SERVER_SAVE_PENDING--});
                return SERVER_SAVE_QUEUE;
            }
            try {localStorage.setItem(KEY, JSON.stringify(S))} catch (error) {console.error('Sauvegarde locale impossible.', error)}
        };
