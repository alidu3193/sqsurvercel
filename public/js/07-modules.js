        /* ================================================================
           LOGISTIQUE : dépôts, boxes, yard, nouvel arrivage
           Un seul jeu de fonctions (le modèle box). Le stock plat historique
           est migré une seule fois vers un box HISTORIQUE.
           ================================================================ */
        let logiContext = {locationId: null, containerId: null, boxId: null};
        let logiTransferSources = [];
        let logiEditAction = null;
        function logiId(prefix) {
            const rnd = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2));
            return prefix + rnd;
        }
        function normalizeLogiRow(r) {
            let row = Array.isArray(r) ? r.slice() : [];
            if (row.length === 7) row = [row[0], row[1], row[2], 'Conforme', num(row[5]), row[3], row[4], row[6]];
            while (row.length < LOGI_COLS.length) row.push('');
            if (!LOGI_ETATS.includes(row[3])) row[3] = 'Conforme';
            return row;
        }
        function initLogiBoxModel() {
            if (S.logi && !Array.isArray(S.logi.caisses)) S.logi.caisses = [];
            if (!S.logi || typeof S.logi !== 'object') S.logi = {};
            if (!Array.isArray(S.logi.locations) || !S.logi.locations.length) {
                S.logi.locations = [{id:'depot1', name:'DZLINK 5'}, {id:'depot2', name:'DZLINK 4'}, {id:'yard', name:'Yard'}, {id:'usine', name:'Usine'}];
            }
            if (!S.logi.stock || typeof S.logi.stock !== 'object') S.logi.stock = {};
            if (!S.logi.boxes || typeof S.logi.boxes !== 'object' || Array.isArray(S.logi.boxes)) S.logi.boxes = {};
            for (const id of ['usine', 'depot1', 'depot2']) {
                if (!Array.isArray(S.logi.boxes[id])) S.logi.boxes[id] = [];
                if (!Array.isArray(S.logi.stock[id])) S.logi.stock[id] = [];
            }
            if (!Array.isArray(S.logi.containers)) S.logi.containers = [];
            if (!Array.isArray(S.logi.transfers)) S.logi.transfers = [];
            if (!Array.isArray(S.logi.arrivals)) S.logi.arrivals = [];
            if (!Array.isArray(S.logi.stock.yard)) S.logi.stock.yard = [];
            if (!S.logi.legacyStockMigrated) {
                for (const id of ['usine', 'depot1', 'depot2']) {
                    const rows = S.logi.stock[id];
                    if (rows.length) {
                        let historic = S.logi.boxes[id].find(b => b && b.id === id + '_historique');
                        if (!historic) {
                            historic = {id: id + '_historique', number: 'HISTORIQUE', zone: 'À définir', lot: 'À définir', stock: [], legacy: true};
                            S.logi.boxes[id].unshift(historic);
                        }
                        historic.stock.push(...rows.map(normalizeLogiRow));
                    }
                    S.logi.stock[id] = [];
                }
                if (S.logi.stock.yard.length) {
                    let container = S.logi.containers.find(c => c && c.id === 'yard_historique');
                    if (!container) {
                        container = {id: 'yard_historique', tc: 'HISTORIQUE', seal: '', color: '', comment: 'Reprise du stock yard', boxes: []};
                        S.logi.containers.unshift(container);
                    }
                    if (!Array.isArray(container.boxes)) container.boxes = [];
                    let box = container.boxes.find(b => b && b.id === 'yard_historique_box');
                    if (!box) {
                        box = {id: 'yard_historique_box', number: 'HISTORIQUE', zone: '', lot: '', stock: [], legacy: true};
                        container.boxes.unshift(box);
                    }
                    box.stock.push(...S.logi.stock.yard.map(normalizeLogiRow));
                    S.logi.stock.yard = [];
                }
                S.logi.legacyStockMigrated = true;
            }
            for (const id of ['usine', 'depot1', 'depot2', 'yard']) {
                if (!Array.isArray(S.logi.stock[id])) S.logi.stock[id] = [];
            }
            for (const id of ['usine', 'depot1', 'depot2']) {
                S.logi.boxes[id].forEach((b, i) => {
                    if (!b || typeof b !== 'object') return;
                    if (!b.id) b.id = id + '_box_' + (i + 1);
                    if (!Array.isArray(b.stock)) b.stock = [];
                    b.stock = b.stock.map(normalizeLogiRow);
                });
                S.logi.boxes[id] = S.logi.boxes[id].filter(b => b && typeof b === 'object');
            }
            S.logi.containers.forEach((c, i) => {
                if (!c || typeof c !== 'object') return;
                if (!c.id) c.id = 'yard_tc_' + (i + 1);
                if (!Array.isArray(c.boxes)) c.boxes = [];
                c.boxes.forEach((b, j) => {
                    if (!b || typeof b !== 'object') return;
                    if (!b.id) b.id = c.id + '_box_' + (j + 1);
                    if (!Array.isArray(b.stock)) b.stock = [];
                    b.stock = b.stock.map(normalizeLogiRow);
                });
                c.boxes = c.boxes.filter(b => b && typeof b === 'object');
            });
            S.logi.containers = S.logi.containers.filter(c => c && typeof c === 'object');
            S.logi.arrivals.forEach(a => { if (a) a.stock = (a.stock || []).map(normalizeLogiRow); });
            S.logi.arrivals = S.logi.arrivals.filter(a => a && a.id && a.destination);
        }
        function logiAllRows(locId) {
            const rows = [...(Array.isArray(S.logi.stock?.[locId]) ? S.logi.stock[locId] : [])];
            if (locId === 'yard') {
                for (const c of S.logi.containers || []) for (const b of c.boxes || []) rows.push(...(b.stock || []));
            } else {
                for (const b of S.logi.boxes?.[locId] || []) rows.push(...(b.stock || []));
            }
            return rows;
        }
        function logiValidationOffset(locId, boxId) {
            let offset = (S.logi.stock?.[locId] || []).length;
            const walk = list => {
                for (const b of list || []) {
                    if (b.id === boxId) return offset;
                    offset += (b.stock || []).length;
                }
                return null;
            };
            if (locId === 'yard') {
                for (const c of S.logi.containers || []) {
                    const found = walk(c.boxes);
                    if (found !== null) return found;
                }
            } else {
                const found = walk(S.logi.boxes?.[locId]);
                if (found !== null) return found;
            }
            return offset;
        }
        function logiLoc(id) { return (S.logi.locations || []).find(l => l.id === id) || null; }
        function logiIcon(id) { return id === 'caisse' ? '🚗' : id === 'usine' ? '🏭' : id === 'yard' ? '🚢' : '🏬'; }
        function syncLogiNav() { if (NAV_GROUPS.logi) NAV_GROUPS.logi.tabs = (S.logi.locations || []).map(l => ['logi:' + l.id, l.name]).concat(canCaisse() ? [['logi:caisse', 'Caisse']] : []); }
        function logiBoxList(locId, containerId) {
            if (locId === 'yard') {
                const c = (S.logi.containers || []).find(x => x.id === containerId);
                return c && Array.isArray(c.boxes) ? c.boxes : [];
            }
            if (['usine', 'depot1', 'depot2'].includes(locId)) {
                if (!Array.isArray(S.logi.boxes[locId])) S.logi.boxes[locId] = [];
                return S.logi.boxes[locId];
            }
            return [];
        }
        function logiFindBox(boxId) {
            if (!boxId) return null;
            for (const locId of ['usine', 'depot1', 'depot2']) {
                const b = (S.logi.boxes?.[locId] || []).find(x => x.id === boxId);
                if (b) return {box: b, locationId: locId, container: null};
            }
            for (const c of S.logi.containers || []) {
                const b = (c.boxes || []).find(x => x.id === boxId);
                if (b) return {box: b, locationId: 'yard', container: c};
            }
            return null;
        }
        function logiActiveStock(locId) {
            if (!logiContext || logiContext.locationId !== locId || !logiContext.boxId) return null;
            const found = logiFindBox(logiContext.boxId);
            if (!found || found.locationId !== locId || !Array.isArray(found.box.stock)) return null;
            return found.box.stock;
        }
        function logiRows(id) {
            const active = logiActiveStock(id);
            return active || [];
        }
        function logiFind(id, ref) {
            const q = String(ref || '').trim().toUpperCase();
            if (!q) return null;
            const active = logiActiveStock(id);
            const pool = active || logiAllRows(id);
            return pool.find(r => String(r[0]).trim().toUpperCase() === q) || null;
        }
        function logiAddress(found) {
            if (!found || !found.box) return '';
            if (found.locationId === 'yard') return `Yard · TC ${found.container?.tc || ''} · Box ${found.box.number}`;
            return `${logiLoc(found.locationId)?.name || found.locationId} · Zone ${found.box.zone || ''} · Lot ${found.box.lot || ''} · Box ${found.box.number}`;
        }
        function logiSameAddress(a, b, locId) {
            const numEq = String(a.number || '').trim().toLowerCase() === String(b.number || '').trim().toLowerCase();
            if (!numEq) return false;
            if (locId === 'yard') return true;
            return String(a.zone || '').trim().toLowerCase() === String(b.zone || '').trim().toLowerCase()
                && String(a.lot || '').trim().toLowerCase() === String(b.lot || '').trim().toLowerCase();
        }
        function ensureLogiDialogs() {
            if (!$('#logiEditDlg')) document.body.insertAdjacentHTML('beforeend', `<dialog id="logiEditDlg"><h3 class="logi-dialog-title" id="logiEditTitle">Ajouter</h3><form id="logiEditForm"><div class="logi-form-grid" id="logiEditFields"></div><div class="logi-dialog-actions"><button type="button" onclick="$('#logiEditDlg').close()">Annuler</button><button type="submit">Enregistrer</button></div></form></dialog>`);
            if (!$('#logiTransferDlg')) document.body.insertAdjacentHTML('beforeend', `<dialog id="logiTransferDlg"></dialog>`);
        }
        function logiOpenForm(title, fields, onSave) {
            ensureLogiDialogs();
            logiEditAction = onSave;
            $('#logiEditTitle').textContent = title;
            $('#logiEditFields').innerHTML = fields;
            const form = $('#logiEditForm');
            form.onsubmit = e => {
                e.preventDefault();
                if (typeof logiEditAction === 'function' && logiEditAction(new FormData(form)) !== false) {
                    $('#logiEditDlg').close();
                    save();
                    render();
                }
            };
            $('#logiEditDlg').showModal();
        }
        function logiAddBox(locId, containerId) {
            containerId = containerId || null;
            if (locId === 'yard' && !containerId) return alert('Ouvrez un conteneur avant d’ajouter un box.');
            const boxes = logiBoxList(locId, containerId);
            if (locId === 'yard' && !(S.logi.containers || []).some(c => c.id === containerId)) return alert('Conteneur introuvable.');
            const fields = `<label>Numéro du box<input name="number" required maxlength="40" placeholder="45"></label>${locId === 'yard' ? '' : `<label>Zone<input name="zone" required maxlength="30" placeholder="B"></label><label>Lot<input name="lot" required maxlength="30" placeholder="5"></label>`}`;
            logiOpenForm('Créer un box', fields, fd => {
                const number = String(fd.get('number') || '').trim();
                const zone = locId === 'yard' ? '' : String(fd.get('zone') || '').trim();
                const lot = locId === 'yard' ? '' : String(fd.get('lot') || '').trim();
                if (!number || (locId !== 'yard' && (!zone || !lot))) return false;
                const draft = {number, zone, lot};
                if (boxes.some(b => logiSameAddress(b, draft, locId))) { alert('Cette adresse de box existe déjà ici.'); return false; }
                boxes.push({id: logiId('box_'), number, zone, lot, stock: []});
                const locName = logiLoc(locId)?.name || locId;
                auditLog('Box créé', `${locName} · Box ${number}${locId === 'yard' ? ' · TC ' + ((S.logi.containers.find(c => c.id === containerId) || {}).tc || '') : ' · Zone ' + zone + ' · Lot ' + lot}`);
                return true;
            });
        }
        function logiAddContainer() {
            const fields = `<label>Numéro du TC<input name="tc" required maxlength="60" placeholder="TCNU1234567"></label><label>Numéro du sceau (facultatif)<input name="seal" maxlength="60"></label><label>Couleur (facultatif)<input name="color" maxlength="40" placeholder="Bleu"></label><label class="wide">Commentaire<textarea name="comment" rows="2"></textarea></label>`;
            logiOpenForm('Ajouter un conteneur', fields, fd => {
                const tc = String(fd.get('tc') || '').trim();
                if (!tc) return false;
                if ((S.logi.containers || []).some(c => String(c.tc).trim().toLowerCase() === tc.toLowerCase())) { alert('Ce numéro de TC existe déjà dans le Yard.'); return false; }
                S.logi.containers.push({id: logiId('tc_'), tc, seal: String(fd.get('seal') || '').trim(), color: String(fd.get('color') || '').trim(), comment: String(fd.get('comment') || '').trim(), boxes: []});
                auditLog('Conteneur ajouté', `Yard · TC ${tc}`);
                return true;
            });
        }
        function logiEditContainer(containerId) {
            const c = (S.logi.containers || []).find(x => x.id === containerId);
            if (!c) return;
            const fields = `<label>Numéro du TC<input name="tc" required value="${esc(c.tc)}"></label><label>Numéro du sceau<input name="seal" value="${esc(c.seal || '')}"></label><label>Couleur<input name="color" value="${esc(c.color || '')}"></label><label class="wide">Commentaire<textarea name="comment" rows="2">${esc(c.comment || '')}</textarea></label>`;
            logiOpenForm('Modifier le conteneur', fields, fd => {
                const tc = String(fd.get('tc') || '').trim();
                if (!tc) return false;
                if ((S.logi.containers || []).some(x => x.id !== c.id && String(x.tc).trim().toLowerCase() === tc.toLowerCase())) { alert('Ce numéro de TC existe déjà dans le Yard.'); return false; }
                c.tc = tc; c.seal = String(fd.get('seal') || '').trim(); c.color = String(fd.get('color') || '').trim(); c.comment = String(fd.get('comment') || '').trim();
                auditLog('Conteneur modifié', `Yard · TC ${c.tc}`);
                return true;
            });
        }
        function logiEditBox(boxId) {
            const found = logiFindBox(boxId);
            if (!found) return;
            const b = found.box, locId = found.locationId;
            const fields = `<label>Numéro du box<input name="number" required value="${esc(b.number)}"></label>${locId === 'yard' ? '' : `<label>Zone<input name="zone" required value="${esc(b.zone || '')}"></label><label>Lot<input name="lot" required value="${esc(b.lot || '')}"></label>`}`;
            logiOpenForm('Modifier le box', fields, fd => {
                const number = String(fd.get('number') || '').trim();
                const zone = locId === 'yard' ? '' : String(fd.get('zone') || '').trim();
                const lot = locId === 'yard' ? '' : String(fd.get('lot') || '').trim();
                if (!number || (locId !== 'yard' && (!zone || !lot))) return false;
                const others = logiBoxList(locId, found.container?.id || null).filter(x => x.id !== boxId);
                if (others.some(x => logiSameAddress(x, {number, zone, lot}, locId))) { alert('Cette adresse de box existe déjà ici.'); return false; }
                b.number = number;
                if (locId !== 'yard') { b.zone = zone; b.lot = lot; }
                auditLog('Box modifié', logiAddress(found));
                return true;
            });
        }
        async function logiDeleteBox(boxId) {
            if (!canPermission('deleteLogiBox')) return alert('La suppression des boxes n’est pas autorisée pour cette session.');
            const found = logiFindBox(boxId);
            if (!found) return alert('Box introuvable.');
            if ((found.box.stock || []).length) return alert('Suppression impossible : ce box contient encore du stock. Transférez ou videz son contenu avant de le supprimer.');
            const address = logiAddress(found);
            if (!confirm(`Confirmer la suppression du box vide ?\\n\\n${address}\\n\\nCette action est définitive.`)) return;
            if (!(await authorizeServerPermission('deleteLogiBox', 'Suppression de box non autorisée.'))) return;
            if (found.locationId === 'yard') {
                const container = (S.logi.containers || []).find(item => item.id === found.container?.id);
                if (!container) return alert('Conteneur introuvable. Aucun changement effectué.');
                container.boxes = (container.boxes || []).filter(item => item.id !== boxId);
            } else {
                S.logi.boxes[found.locationId] = (S.logi.boxes[found.locationId] || []).filter(item => item.id !== boxId);
            }
            if (logiContext && logiContext.boxId === boxId) {
                logiContext = {locationId: found.locationId, containerId: found.container?.id || null, boxId: null};
                if (found.locationId === 'yard') logiView.yard = 'container';
                else logiView[found.locationId] = 'plan';
            }
            auditLog('Box vide supprimé', address);
            await save();
            if (SERVER_AUTH_MODE && SERVER_SAVE_BLOCKED) {
                try { await loadServerData(); } catch (e) {}
                render();
                return alert('La suppression n’a pas été enregistrée sur le serveur. Les données ont été rechargées.');
            }
            render();
        }
        function logiOpenBox(locId, boxId, containerId) {
            const found = logiFindBox(boxId);
            if (!found || found.locationId !== locId) return alert('Ce box n’appartient pas à l’emplacement affiché.');
            logiContext = {locationId: locId, containerId: containerId || found.container?.id || null, boxId};
            tab = 'logi:' + locId;
            logiView[locId] = 'box';
            render();
        }
        function logiBackToPlan() {
            const id = logiContext.locationId;
            logiContext = {locationId: id, containerId: logiContext.containerId, boxId: null};
            logiView[id] = 'plan';
            render();
        }
        function logiOpenContainer(containerId) {
            if (!(S.logi.containers || []).some(c => c.id === containerId)) return alert('Conteneur introuvable.');
            logiContext = {locationId: 'yard', containerId, boxId: null};
            logiView.yard = 'container';
            tab = 'logi:yard';
            render();
        }
        function logiFilterStr(v) {
            if (typeof v === 'string') return v;
            if (v == null || typeof v === 'object') return '';
            return String(v);
        }
        function logiReadFilterInputs() {
            const qEl = document.getElementById('logiFilterQInput');
            const aEl = document.getElementById('logiFilterAddrInput');
            window.logiFilterQ = logiFilterStr(qEl && typeof qEl.value === 'string' ? qEl.value : '').trim();
            window.logiFilterAddr = logiFilterStr(aEl && typeof aEl.value === 'string' ? aEl.value : '').trim();
        }
        function logiMatchesFilter(found, q, addr) {
            const b = found.box, c = found.container;
            const content = (b.stock || []).map(r => `${r[0] || ''} ${r[1] || ''}`).join(' ');
            const address = found.locationId === 'yard'
                ? `yard ${c?.tc || ''} ${b.number}`
                : `${logiLoc(found.locationId)?.name || ''} ${b.zone || ''} ${b.lot || ''} ${b.number}`;
            const nq = String(q || '').trim().toLocaleLowerCase('fr');
            const na = String(addr || '').trim().toLocaleLowerCase('fr');
            return (!nq || content.toLocaleLowerCase('fr').includes(nq)) && (!na || address.toLocaleLowerCase('fr').includes(na));
        }
        function logiAllBoxes(locId) {
            if (locId === 'yard') return (S.logi.containers || []).flatMap(c => (c.boxes || []).map(b => ({box: b, container: c, locationId: 'yard'})));
            return (S.logi.boxes?.[locId] || []).map(box => ({box, container: null, locationId: locId}));
        }
        function logiBoxPlan(locId, containerId) {
            containerId = containerId || null;
            const boxes = logiBoxList(locId, containerId);
            const q = logiFilterStr(window.logiFilterQ).trim(), addr = logiFilterStr(window.logiFilterAddr).trim();
            window.logiFilterQ = q; window.logiFilterAddr = addr;
            const container = locId === 'yard' ? (S.logi.containers || []).find(c => c.id === containerId) : null;
            const filtered = boxes.filter(b => logiMatchesFilter({box: b, container, locationId: locId}, q, addr));
            const canTransfer = canPermission('transferStock');
            const canExport = canPermission('exportData');
            const cards = filtered.map(b => {
                const qty = (b.stock || []).reduce((n, r) => n + num(r[2]), 0);
                const cid = containerId || '';
                return `<div class="logi-box-card" role="group"><label class="logi-select-box"><input type="checkbox" class="logi-multi-check" value="${esc(b.id)}" aria-label="Sélectionner box ${esc(b.number)}"> Sélection</label><span class="box-count">${(b.stock || []).length} réf.</span><span class="box-icon" role="button" tabindex="0" onclick="logiOpenBox('${locId}','${b.id}','${cid}')">📦</span><strong role="button" tabindex="0" onclick="logiOpenBox('${locId}','${b.id}','${cid}')">Box ${esc(b.number)}</strong><small>${locId === 'yard' ? 'Sans zone ni lot' : `Zone ${esc(b.zone)} · Lot ${esc(b.lot)}`}<br>${qty.toLocaleString('fr-FR')} unité(s)</small><div class="logi-card-actions"><button type="button" onclick="logiOpenBox('${locId}','${b.id}','${cid}')">Ouvrir</button><button type="button" onclick="logiEditBox('${b.id}')">Modifier</button>${canPermission('deleteLogiBox') ? `<button type="button" onclick="logiDeleteBox('${b.id}')">Supprimer</button>` : ''}</div></div>`;
            }).join('');
            const label = locId === 'yard' ? 'Conteneur' : 'Dépôt';
            return `<div class="logi-plan-head"><div><span class="m-eyebrow">PLAN · ${label.toUpperCase()}</span><h2 style="margin:3px 0">${locId === 'yard' ? 'Boxes du conteneur' : 'Plan du dépôt'}</h2><p class="note">Sélectionnez un box pour consulter et gérer son contenu.</p></div><button type="button" onclick="logiAddBox('${locId}','${containerId || ''}')">＋ Ajouter un box</button></div><div class="logi-filter-bar card"><label>Référence ou désignation<input id="logiFilterQInput" value="${esc(q)}" placeholder="Rechercher une référence / désignation" autocomplete="off"></label><label>Adresse<input id="logiFilterAddrInput" value="${esc(addr)}" placeholder="Zone, lot, box ou TC" autocomplete="off"></label><button type="button" onclick="logiApplyFilters('${locId}','${containerId || ''}')">Filtrer</button><button type="button" onclick="window.logiFilterQ='';window.logiFilterAddr='';render()">Effacer</button>${canExport ? `<button type="button" onclick="logiExportInventory('${locId}','${containerId || ''}')">Exporter état des lieux Excel</button>` : ''}${canTransfer ? `<button type="button" onclick="logiTransferSelected('${locId}','${containerId || ''}')">Transférer sélection</button>` : ''}</div><div class="logi-plan-grid">${cards}</div>${filtered.length ? '' : `<div class="logi-empty-plan">${boxes.length ? 'Aucun box ne correspond aux filtres.' : 'Aucun box enregistré. Créez le premier emplacement pour commencer.'}</div>`}`;
        }
        function logiArrivalPanel(locId) {
            const arrivals = (S.logi.arrivals || []).filter(a => a.destination === locId);
            if (!arrivals.length) return '';
            const cards = arrivals.map(a => {
                const qty = (a.stock || []).reduce((n, r) => n + num(r[2]), 0);
                return `<div class="logi-box-card logi-arrival-card"><span class="box-count">${(a.stock || []).length} réf.</span><span class="box-icon">📥</span><strong>Nouvel Arrivage · Box ${esc(a.sourceNumber || '—')}</strong><small>Origine : ${esc(a.originAddress || a.origin || 'Non renseignée')}<br>${qty.toLocaleString('fr-FR')} unité(s)</small><div class="logi-card-actions"><button type="button" onclick="logiAssignArrival('${a.id}')">Attribuer une adresse</button></div></div>`;
            }).join('');
            return `<section class="logi-arrivals"><div class="logi-arrivals-head"><div><span class="m-eyebrow">RÉCEPTION LOGISTIQUE</span><h3>📥 Nouvel Arrivage</h3><p class="note">${arrivals.length} box en attente d’adressage. Leur contenu est conservé.</p></div><span class="logi-arrival-count">${arrivals.length}</span></div><div class="logi-plan-grid">${cards}</div></section>`;
        }
        async function logiAssignArrival(arrivalId) {
            if (!canPermission('transferStock')) return alert('La réception logistique n’est pas autorisée pour cette session.');
            if (!(await authorizeServerPermission('transferStock', 'Réception non autorisée.'))) return;
            const a = (S.logi.arrivals || []).find(x => x.id === arrivalId);
            if (!a) return alert('Arrivage introuvable.');
            const locId = a.destination;
            let number = '', zone = '', lot = '', container = null;
            if (locId === 'yard') {
                const containers = S.logi.containers || [];
                if (!containers.length) return alert('Créez d’abord un conteneur dans le Yard.');
                const tc = prompt(`Choisissez le numéro du conteneur de réception :\n${containers.map(c => c.tc).join('\n')}`, containers[0].tc);
                if (tc === null) return;
                container = containers.find(c => String(c.tc).trim().toLowerCase() === String(tc).trim().toLowerCase());
                if (!container) return alert('Conteneur introuvable. Saisissez exactement un numéro de TC existant.');
                const typed = prompt('Attribuez un numéro de box dans TC ' + container.tc + ' :', String(a.sourceNumber || ''));
                if (typed === null) return;
                number = typed.trim();
                if (!number) return alert('Le numéro du box est obligatoire.');
                if ((container.boxes || []).some(b => logiSameAddress(b, {number}, 'yard'))) return alert('Ce numéro existe déjà dans ce conteneur.');
            } else {
                const typed = prompt('Nouveau numéro du box :', String(a.sourceNumber || ''));
                if (typed === null) return;
                number = typed.trim();
                if (!number) return alert('Le numéro du box est obligatoire.');
                const typedZone = prompt('Zone de destination :', '');
                if (typedZone === null) return;
                zone = typedZone.trim();
                if (!zone) return alert('La zone est obligatoire.');
                const typedLot = prompt('Lot de destination :', '');
                if (typedLot === null) return;
                lot = typedLot.trim();
                if (!lot) return alert('Le lot est obligatoire.');
                if (logiBoxList(locId).some(b => logiSameAddress(b, {number, zone, lot}, locId))) return alert('Cette adresse est déjà occupée. Aucun déplacement effectué.');
            }
            const newBox = {id: logiId('box_'), number, zone: locId === 'yard' ? '' : zone, lot: locId === 'yard' ? '' : lot, stock: (a.stock || []).map(r => normalizeLogiRow(r))};
            if (locId === 'yard') container.boxes.push(newBox);
            else logiBoxList(locId).push(newBox);
            S.logi.arrivals = S.logi.arrivals.filter(x => x.id !== arrivalId);
            const qty = newBox.stock.reduce((n, r) => n + num(r[2]), 0);
            const destLabel = locId === 'yard' ? `Yard · TC ${container.tc} · Box ${number}` : `${logiLoc(locId)?.name || locId} · Zone ${zone} · Lot ${lot} · Box ${number}`;
            S.logi.transfers.unshift({date: today(), time: timeStr(), type: 'arrival-assigned', from: a.origin || locId, to: locId, fromBox: a.id, toBox: newBox.id, qty, rows: newBox.stock.length, refs: [...new Set(newBox.stock.map(r => String(r[0] || '').trim().toUpperCase()).filter(Boolean))], note: 'Adressage effectué à la réception'});
            auditLog('Box réceptionné et adressé', `${a.originAddress || a.origin || 'Origine inconnue'} → ${destLabel}`);
            save();
            if (SERVER_AUTH_MODE) {
                await SERVER_SAVE_QUEUE;
                if (SERVER_SAVE_BLOCKED) { try { await loadServerData(); } catch (e) {} render(); return alert('La réception n’a pas été enregistrée sur le serveur. Les données ont été rechargées.'); }
            }
            logiContext = {locationId: locId, containerId: container?.id || null, boxId: newBox.id};
            logiView[locId] = 'box';
            tab = 'logi:' + locId;
            render();
        }
        function logiDepotPlan(locId) {
            const loc = logiLoc(locId);
            if (!loc) return '<div class="logi-empty-plan">Emplacement introuvable.</div>';
            const boxes = logiBoxList(locId);
            const count = boxes.reduce((n, b) => n + (b.stock || []).length, 0);
            const qty = boxes.reduce((n, b) => n + (b.stock || []).reduce((a, r) => a + num(r[2]), 0), 0);
            const waiting = (S.logi.arrivals || []).filter(a => a.destination === locId).length;
            return `<div class="card" style="margin-bottom:12px"><div class="logi-hero"><div><span class="m-eyebrow">LOGISTIQUE · DÉPÔT</span><h2 style="margin:2px 0 4px">${logiIcon(locId)} ${esc(loc.name)}</h2><div class="note">${boxes.length} box · ${count} référence(s) · ${qty.toLocaleString('fr-FR')} unité(s)${waiting ? ' · ' + waiting + ' arrivage(s)' : ''}</div></div></div></div>${logiArrivalPanel(locId)}${logiBoxPlan(locId)}`;
        }
        function logiYardPlan() {
            const all = S.logi.containers || [];
            const q = logiFilterStr(window.logiFilterQ).trim().toLocaleLowerCase('fr');
            const a = logiFilterStr(window.logiFilterAddr).trim().toLocaleLowerCase('fr');
            window.logiFilterQ = logiFilterStr(window.logiFilterQ).trim();
            window.logiFilterAddr = logiFilterStr(window.logiFilterAddr).trim();
            const cs = all.filter(c => {
                const content = (c.boxes || []).some(b => (b.stock || []).some(r => `${r[0] || ''} ${r[1] || ''}`.toLocaleLowerCase('fr').includes(q)));
                const address = `yard ${c.tc || ''} ${(c.boxes || []).map(b => b.number).join(' ')}`.toLocaleLowerCase('fr');
                return (!q || content || String(c.tc || '').toLocaleLowerCase('fr').includes(q)) && (!a || address.includes(a));
            });
            const cards = cs.map(c => `<div class="logi-box-card" role="button" tabindex="0" onclick="logiOpenContainer('${c.id}')"><span class="box-count">${(c.boxes || []).length} box</span><span class="box-icon">🚢</span><strong>TC ${esc(c.tc)}</strong><small>${esc(c.color || 'Couleur non renseignée')}<br>${c.seal ? 'Sceau : ' + esc(c.seal) : 'Sans numéro de sceau'}${c.comment ? '<br>' + esc(c.comment) : ''}</small><div class="logi-card-actions"><button type="button" onclick="event.stopPropagation();logiOpenContainer('${c.id}')">Ouvrir</button><button type="button" onclick="event.stopPropagation();logiEditContainer('${c.id}')">Modifier</button></div></div>`).join('');
            const canExport = canPermission('exportData');
            return `<div class="card" style="margin-bottom:12px"><div class="logi-hero"><div><span class="m-eyebrow">LOGISTIQUE · ZONE EXTÉRIEURE</span><h2 style="margin:2px 0 4px">🚢 Yard</h2><div class="note">${all.length} conteneur(s) enregistré(s)</div></div><div class="logi-tools"><button type="button" onclick="logiAddContainer()">＋ Ajouter un conteneur</button>${canExport ? `<button type="button" onclick="logiExportInventory('yard')">⬇ Exporter Excel</button>` : ''}</div></div></div>${logiArrivalPanel('yard')}<div class="logi-filter-bar card"><label>Référence, désignation ou TC<input id="logiFilterQInput" value="${esc(logiFilterStr(window.logiFilterQ).trim())}" placeholder="Rechercher" autocomplete="off"></label><label>Adresse / TC<input id="logiFilterAddrInput" value="${esc(logiFilterStr(window.logiFilterAddr).trim())}" placeholder="TC ou numéro de box" autocomplete="off"></label><button type="button" onclick="logiApplyFilters('yard')">Filtrer</button><button type="button" onclick="window.logiFilterQ='';window.logiFilterAddr='';render()">Effacer</button></div><div class="logi-plan-grid">${cards}</div>${cs.length ? '' : '<div class="logi-empty-plan">Aucun conteneur dans le Yard. Ajoutez un conteneur pour afficher son plan de boxes.</div>'}`;
        }
        function logiNavigate(locId, event) {
            if (event) { event.preventDefault(); event.stopPropagation(); }
            const id = String(locId || '');
            if (id !== 'caisse' && (!S.logi || !Array.isArray(S.logi.locations) || !S.logi.locations.some(item => item.id === id))) {
                console.error('Navigation logistique refusée : emplacement inconnu.', id);
                return;
            }
            const nextTab = 'logi:' + id;
            if (id === 'caisse' && !canCaisse()) return alert('Votre session ne possède pas la permission Accès Caisses.');
            if (!canTab(nextTab)) return alert('Votre session ne possède pas l’autorisation d’accéder à la Logistique.');
            logiContext = {locationId: id, containerId: null, boxId: null};
            logiView[id] = 'plan';
            tab = nextTab;
            expandedGroups.logi = true;
            Object.values(SEL).forEach(selection => { selection.on = false; selection.rows.clear(); });
            if (window.matchMedia('(max-width:760px)').matches) setSidebarCollapsed(true);
            render();
        }
        window.addEventListener('click', function handleLogiLocationClick(event) {
            const target = event.target;
            if (target && target.closest && target.closest('#logiEditDlg, #logiTransferDlg, #scannerDlg, #transferDlg')) return;
            const button = target && target.closest ? target.closest('button[data-tab^="logi:"]') : null;
            if (!button) return;
            const locationId = (button.getAttribute('data-tab') || '').slice(5);
            if (!locationId) return;
            event.preventDefault();
            event.stopPropagation();
            if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
            logiNavigate(locationId, null);
        }, true);
        function logiStockDesktop(loc) {
            const rows = logiRows(loc.id);
            const offset = logiValidationOffset(loc.id, logiContext.boxId);
            const body = rows.length ? rows.map((r, i) => {
                const st = logiStatus(r);
                return `<tr>${LOGI_COLS.map((_, j) => `<td>${cellLogi(loc.id, r, i, j)}</td>`).join('')}<td class="ro"><span class="logi-badge ${st.cls}" data-lb="${loc.id}:${i}">${st.label}</span></td><td>${rowValidationButton('logi', loc.id, offset + i, r)}${canDeleteRows('logi') && rowIsEditable('logi', loc.id, r) ? `<button class="x" onclick="delLogiRow('${loc.id}',${i})">✕</button>` : ''}</td></tr>`;
            }).join('') : `<tr><td colspan="${LOGI_COLS.length + 2}" class="note" style="text-align:center;padding:18px">Aucune référence dans ce box. Ajoutez une ligne, scannez un code ou importez un fichier Excel.</td></tr>`;
            return `<div class="bar card"><span class="note">Contenu du box — modifications enregistrées automatiquement.</span></div><div class="wrap card logi-table-wrap"><table class="logi-table"><colgroup>${LOGI_COLS.map((_, j) => `<col class="${j === 2 || j === 4 ? 'qty-col' : j === 0 || j === 1 || j === 7 ? 'wide-col' : ''}">`).join('')}<col><col></colgroup><thead><tr>${LOGI_COLS.map((h, j) => `<th class="${j === 2 || j === 4 ? 'qty-col' : ''}">${h}</th>`).join('')}<th>Alerte stock</th><th></th></tr></thead><tbody>${body}</tbody></table></div>`;
        }
        function logiStockMobile(loc) {
            const rows = logiRows(loc.id);
            const offset = logiValidationOffset(loc.id, logiContext.boxId);
            const cards = rows.length ? rows.map((r, i) => {
                const st = logiStatus(r);
                const fields = LOGI_COLS.map((h, j) => `<div class="m-field ${j === 0 || j === 1 || j === 7 ? 'wide' : ''}"><label>${h}</label>${cellLogi(loc.id, r, i, j)}</div>`).join('');
                return `<article class="m-record"><div class="m-record-head"><div class="m-record-title"><span>${r[0] ? esc(r[0]) : 'Nouvelle référence'}</span> <span class="logi-badge ${st.cls}" data-lb="${loc.id}:${i}">${st.label}</span></div>${rowValidationButton('logi', loc.id, offset + i, r)}${canDeleteRows('logi') && rowIsEditable('logi', loc.id, r) ? `<button class="x m-record-delete" onclick="delLogiRow('${loc.id}',${i})">Supprimer</button>` : ''}</div><div class="m-fields">${fields}</div></article>`;
            }).join('') : `<div class="m-empty">Aucune référence dans ce box. Ajoutez une ligne, scannez ou importez un fichier Excel.</div>`;
            return `<div class="m-toolbar"><div class="note">Contenu du box — enregistrement automatique.</div></div><div class="m-record-list">${cards}</div>`;
        }
        function logiBoxContent(locId, boxId) {
            const found = logiFindBox(boxId);
            if (!found || found.locationId !== locId) return '<div class="logi-empty-plan">Ce box n’appartient pas à cet emplacement. Revenez au plan et sélectionnez un box valide.</div>';
            const b = found.box;
            logiContext = {locationId: locId, containerId: found.container?.id || null, boxId};
            const rows = b.stock || [];
            const total = rows.reduce((n, r) => n + num(r[2]), 0);
            const loc = logiLoc(locId);
            const back = locId === 'yard'
                ? `<button type="button" onclick="logiView.yard='container';logiContext.boxId=null;render()">← Conteneur TC ${esc(found.container?.tc || '')}</button>`
                : `<button type="button" onclick="logiBackToPlan()">← Plan ${esc(loc?.name || '')}</button>`;
            const head = `<div class="card" style="margin-bottom:10px"><div class="logi-crumb">${back}<span>›</span><b>Box ${esc(b.number)}</b></div><div class="logi-hero"><div><span class="m-eyebrow">FICHE EMPLACEMENT</span><h2 style="margin:2px 0 4px">📦 Box ${esc(b.number)}</h2><div class="logi-address">${locId === 'yard' ? `<span>Yard</span><span>TC ${esc(found.container?.tc || '')}</span>` : `<span>${esc(loc?.name || '')}</span><span>Zone ${esc(b.zone || '')}</span><span>Lot ${esc(b.lot || '')}</span>`}</div><div class="note">${rows.length} référence(s) · ${total.toLocaleString('fr-FR')} unité(s)</div></div></div><div class="logi-tools"><button type="button" onclick="addLogiRow('${locId}')">＋ Ajouter une référence</button><button type="button" onclick="logiPickImport('${locId}')">📥 Importer Excel</button><button type="button" onclick="openScanner('logi:${locId}')">▦ Scanner</button>${canPermission('exportData') ? `<button type="button" onclick="expLogi('${locId}')">⬇ Exporter Excel</button>` : ''}<button type="button" onclick="logiOpenPrintDialog('${boxId}')">🖨 Impression</button>${canPermission('transferStock') ? `<button type="button" onclick="logiTransferSelected('${locId}',null,'${boxId}')">⇄ Transférer</button>` : ''}<button type="button" onclick="logiEditBox('${boxId}')">Modifier l’adresse</button>${canPermission('deleteLogiBox') ? `<button type="button" onclick="logiDeleteBox('${boxId}')">Supprimer le box</button>` : ''}</div></div>`;
            return head + (window.matchMedia('(max-width:760px)').matches ? logiStockMobile(loc || {id: locId, name: locId}) : logiStockDesktop(loc || {id: locId, name: locId}));
        }

        // MODULE CAISSE : independent from existing stock, boxes and transfers.
        const CAISSE_PARTS = [['pavillon','Pavillon'],['voletAr','Volet AR'],['porteAvd','Porte AVD'],['porteAvg','Porte AVG'],['capot','Capot'],['basCaisse','Bas de caisse'],['montant','Montant'],['aileAvg','Aile AVG'],['aileAvd','Aile AVD'],['aileArd','Aile ARD'],['aileArg','Aile ARG'],['porteCoulissanteG','Porte coulissante G'],['porteCoulissanteD','Porte coulissante D']];
        const CAISSE_TYPES = ['VU','L1','L2','F1H','F500'];
        const CAISSE_ETATS = ['Conforme', 'À cafuter', 'À retoucher'];
        let caisseDashboard = false, caisseSelection = new Set(), caisseEditing = null;
        function canCaisse() { return !!ME && (ME.role === 'master' || ((ME.pages || []).includes('logi') && !!(ME.permissions && ME.permissions.caisseAccess === true))); }
        function caisseRows() { if (!S.logi) S.logi={}; if (!Array.isArray(S.logi.caisses)) S.logi.caisses=[]; return S.logi.caisses; }
        function caisseNav() { return `<nav class="logi-locations" aria-label="Emplacements logistiques">${(S.logi.locations||[]).map(l=>`<button type="button" data-tab="logi:${l.id}">${logiIcon(l.id)} ${esc(l.name)}</button>`).join('')}<button type="button" class="on" aria-current="page">🚗 Caisse</button></nav>`; }
        function caisseStatus(c) { const vals=CAISSE_PARTS.map(([k])=>c.parts?.[k]); return vals.includes('NOK') ? 'NOK' : vals.every(v=>v==='OK') ? 'OK' : 'Incomplet'; }
        function caisseRender() {
            if (!canCaisse()) return '<div class="card">Accès non autorisé.</div>';
            const rows=caisseRows(); caisseSelection=new Set([...caisseSelection].filter(id=>rows.some(c=>c.id===id)));
            const buttons=`<div class="tb-bar"><div class="tb-group"><button type="button" class="tb-primary" onclick="caisseOpen()">＋ Ajouter caisse</button><button type="button" onclick="caisseDashboard=!caisseDashboard;render()">${caisseDashboard?'Liste des caisses':'📊 Dashboard'}</button>${canPermission('exportData') ? '<button type="button" onclick="caisseExport()">⬇ Exporter Excel</button>' : ''}<button type="button" onclick="document.getElementById('caisseImport').click()">⬆ Importer Excel</button><input type="file" id="caisseImport" accept=".xlsx,.xls" hidden onchange="caisseImport(event)"><button type="button" onclick="caissePrintSelected()">🖨 Imprimer fiche véhicule</button><button type="button" onclick="caisseSelectAll()">☑ Sélectionner tout</button><button type="button" class="x" onclick="caisseDeleteSelected()">Supprimer sélection (${caisseSelection.size})</button></div></div>`;
            if(caisseDashboard) {
                const group=(fn)=>{const o={};rows.forEach(c=>{const k=fn(c)||'Non renseigné';o[k]=(o[k]||0)+1});return Object.entries(o).sort((a,b)=>b[1]-a[1])};
                const table=(title,items)=>`<div class="card"><h3>${title}</h3><table class="tb"><thead><tr><th>Catégorie</th><th>Nombre</th><th>%</th></tr></thead><tbody>${items.map(([k,n])=>`<tr><td class="ro">${esc(k)}</td><td class="ro">${n}</td><td class="ro">${rows.length?(n*100/rows.length).toFixed(1):'0'} %</td></tr>`).join('')}</tbody></table></div>`;
                const faults=CAISSE_PARTS.map(([k,label])=>[label,rows.filter(c=>c.parts?.[k]==='NOK').length]).sort((a,b)=>b[1]-a[1]);
                return `<div class="tb-head"><h2>Dashboard Caisses</h2></div>${buttons}<div class="kpis"><div class="kpi">${rows.length}<small>Total caisses</small></div><div class="kpi">${rows.filter(c=>caisseStatus(c)==='OK').length}<small>Caisses 100 % OK</small></div><div class="kpi">${rows.filter(c=>caisseStatus(c)==='NOK').length}<small>Caisses avec au moins un NOK</small></div><div class="kpi">${rows.reduce((n,c)=>n+CAISSE_PARTS.filter(([k])=>c.parts?.[k]==='NOK').length,0)}<small>Défauts NOK cumulés</small></div></div><div class="caisse-analytics">${table('Par couleur',group(c=>c.couleur))}${table('Par type',group(c=>c.type))}${table('Par état',group(c=>c.etat))}${table('Statut global',group(c=>caisseStatus(c)))}${table('NOK par élément',faults)}</div>`;
            }
            return `<div class="tb-head"><h2>Caisses</h2><span class="tb-count">${rows.length} caisse(s)</span></div>${buttons}<div class="caisse-list">${rows.map(c=>`<article class="card caisse-card"><div class="caisse-card-head"><label><input type="checkbox" ${caisseSelection.has(c.id)?'checked':''} onchange="caisseToggle('${c.id}',this.checked)"> <b>${esc(c.reference)}</b></label><span class="logi-badge ${caisseStatus(c)==='OK'?'badge-ok':caisseStatus(c)==='NOK'?'badge-out':'badge-low'}">${caisseStatus(c)}</span></div><div class="note">${esc(c.type)} · ${esc(c.couleur)} · État : ${esc(c.etat||'Non renseigné')}</div><div class="caisse-parts">${CAISSE_PARTS.map(([k,l])=>`<span>${l} : <b>${esc(c.parts?.[k]||'—')}</b></span>`).join('')}</div><div class="logi-tools"><button type="button" onclick="caisseOpen('${c.id}')">Modifier / fiche</button><button type="button" onclick="caissePrint('${c.id}')">Imprimer fiche</button><button type="button" class="x" onclick="caisseDelete('${c.id}')">Supprimer</button></div></article>`).join('')||'<div class="card note">Aucune caisse enregistrée.</div>'}</div>`;
        }
        function caisseToggle(id,on){if(on)caisseSelection.add(id);else caisseSelection.delete(id);render()}
        function caisseSelectAll(){const rows=caisseRows();caisseSelection=caisseSelection.size===rows.length?new Set():new Set(rows.map(c=>c.id));render()}
        function caisseOpen(id) {
            if(!canCaisse())return;
            const c=id?caisseRows().find(x=>x.id===id):null;if(id&&!c)return alert('Caisse introuvable');
            caisseEditing=id||null;
            let dlg=document.getElementById('caisseDlg');if(!dlg){document.body.insertAdjacentHTML('beforeend',`<dialog id="caisseDlg" class="caisse-dialog"><h3 id="caisseTitle">Fiche caisse</h3><form id="caisseForm"><p class="note" style="margin:12px 16px 0">Tous les champs marqués * sont obligatoires. La caisse ne peut pas être enregistrée tant qu’un champ est vide.</p><div class="caisse-form-fields" id="caisseFields"></div><div class="caisse-form-actions"><button type="button" onclick="document.getElementById('caisseDlg').close()">Annuler</button><button type="submit" class="tb-primary">Enregistrer</button></div></form></dialog>`);dlg=document.getElementById('caisseDlg');document.getElementById('caisseForm').addEventListener('submit',caisseSave)}
            document.getElementById('caisseTitle').textContent=c?'Modifier la caisse':'Ajouter une caisse';
            document.getElementById('caisseFields').innerHTML=`<label>Référence *<input name="reference" maxlength="100" required value="${esc(c?.reference||'')}"></label><label>Couleur *<input name="couleur" maxlength="80" required value="${esc(c?.couleur||'')}"></label><label>Type de caisse *<select name="type" required><option value="">Choisir</option>${CAISSE_TYPES.map(t=>`<option value="${t}" ${c?.type===t?'selected':''}>${t}</option>`).join('')}</select></label><label>État *<select name="etat" required><option value="">Choisir</option>${CAISSE_ETATS.map(v=>`<option value="${v}" ${c?.etat===v?'selected':''}>${v}</option>`).join('')}</select></label>${CAISSE_PARTS.map(([k,l])=>`<label>${l} *<select name="${k}" required><option value="">Choisir</option><option value="OK" ${c?.parts?.[k]==='OK'?'selected':''}>OK</option><option value="NOK" ${c?.parts?.[k]==='NOK'?'selected':''}>NOK</option></select></label>`).join('')}`;
            dlg.showModal();
        }
        function caisseSave(e){e.preventDefault();if(!canCaisse())return;const form=e.currentTarget;for(const input of form.querySelectorAll('input[required],select[required]')){if(!String(input.value||'').trim()){input.setCustomValidity('Ce champ est obligatoire.');input.reportValidity();input.addEventListener('input',()=>input.setCustomValidity(''),{once:true});input.addEventListener('change',()=>input.setCustomValidity(''),{once:true});return;}input.setCustomValidity('');}const fd=new FormData(form),reference=String(fd.get('reference')||'').trim(),couleur=String(fd.get('couleur')||'').trim(),type=String(fd.get('type')||''),etat=String(fd.get('etat')||'');if(!reference||!couleur||!CAISSE_TYPES.includes(type)||!CAISSE_ETATS.includes(etat))return alert('Référence, couleur ou type invalide.');const parts={};for(const [k] of CAISSE_PARTS){parts[k]=fd.get(k);if(!['OK','NOK'].includes(parts[k]))return alert('Veuillez renseigner tous les contrôles.')}const rows=caisseRows(),current=rows.find(c=>c.id===caisseEditing);const record={id:current?.id||crypto.randomUUID(),reference,couleur,type,etat,parts,createdAt:current?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};if(current)Object.assign(current,record);else rows.push(record);document.getElementById('caisseDlg').close();save();render()}
        function caisseDelete(id){if(!canCaisse()||!confirm('Supprimer cette caisse ?'))return;S.logi.caisses=caisseRows().filter(c=>c.id!==id);caisseSelection.delete(id);save();render()}
        function caisseDeleteSelected(){if(!canCaisse()||!caisseSelection.size)return;if(!confirm(`Supprimer ${caisseSelection.size} caisse(s) ?`))return;S.logi.caisses=caisseRows().filter(c=>!caisseSelection.has(c.id));caisseSelection.clear();save();render()}
        function caisseFlat(c){return {'ID':c.id,'Référence':c.reference,'Couleur':c.couleur,'Type de caisse':c.type,'État':c.etat||'',...Object.fromEntries(CAISSE_PARTS.map(([k,l])=>[l,c.parts?.[k]||'']))}}
        function caisseExport(){if(!canCaisse() || !canPermission('exportData'))return;if(!window.XLSX)return alert('Bibliothèque Excel indisponible');const ws=XLSX.utils.json_to_sheet(caisseRows().map(caisseFlat),{header:['ID','Référence','Couleur','Type de caisse','État',...CAISSE_PARTS.map(x=>x[1])]});const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CAISSES');XLSX.writeFile(wb,'Caisses.xlsx')}
        async function caisseImport(e){if(!canCaisse())return;const file=e.target.files?.[0];e.target.value='';if(!file)return;if(!window.XLSX)return alert('Bibliothèque Excel indisponible');try{const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});const data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});const staged=[];for(let i=0;i<data.length;i++){const r=data[i],reference=String(r['Référence']||'').trim(),couleur=String(r['Couleur']||'').trim(),type=String(r['Type de caisse']||'').trim().toUpperCase(),etat=String(r['État']||'').trim();const parts={};for(const [k,l] of CAISSE_PARTS)parts[k]=String(r[l]||'').trim().toUpperCase();if(!reference||!couleur||!CAISSE_TYPES.includes(type)||!CAISSE_ETATS.includes(etat)||Object.values(parts).some(v=>!['OK','NOK'].includes(v)))throw Error(`Ligne ${i+2} invalide. Import annulé intégralement.`);staged.push({id:String(r.ID||'').trim()||crypto.randomUUID(),reference,couleur,type,etat,parts,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()})}if(!staged.length)return alert('Fichier vide');if(new Set(staged.map(x=>x.id)).size!==staged.length)throw Error('Identifiants dupliqués dans le fichier');if(!confirm(`Importer ${staged.length} caisses ? Les ID existants seront mis à jour.`))return;const rows=caisseRows();for(const c of staged){const old=rows.find(x=>x.id===c.id);if(old)Object.assign(old,{...c,createdAt:old.createdAt});else rows.push(c)}save();render();alert(`${staged.length} caisses importées`)}catch(err){alert('Import impossible : '+err.message)}}
        function caissePrint(id){if(!canCaisse())return;const c=caisseRows().find(x=>x.id===id);if(!c)return;const w=window.open('','_blank');if(!w)return alert('Autorisez les fenêtres contextuelles');const safe=v=>esc(String(v||''));w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche caisse</title><style>body{font:14px Arial;margin:30px;color:#111}h1{font-size:22px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:9px;text-align:left}th{background:#eee}@media print{button{display:none}}</style>
</head><body><h1>Fiche véhicule / Caisse</h1><p><b>Référence :</b> ${safe(c.reference)}<br><b>Couleur :</b> ${safe(c.couleur)}<br><b>Type :</b> ${safe(c.type)}<br><b>État :</b> ${safe(c.etat||'Non renseigné')}<br><b>Statut :</b> ${caisseStatus(c)}</p><table><tr><th>Élément</th><th>État</th></tr>${CAISSE_PARTS.map(([k,l])=>`<tr><td>${l}</td><td>${safe(c.parts?.[k])}</td></tr>`).join('')}</table><p>Édité le ${new Date().toLocaleString('fr-FR')}</p><script>window.onload=function(){window.print()}<\/script></body></html>`);w.document.close()}
        function caissePrintSelected(){if(!canCaisse())return;const ids=[...caisseSelection];if(ids.length===1)return caissePrint(ids[0]);if(!ids.length)return alert('Sélectionnez une caisse pour imprimer sa fiche.');alert('Sélectionnez une seule caisse pour imprimer sa fiche.')}

        function logiRender(locId, mobile) {
            if (locId === 'caisse') { if (!canCaisse()) { tab='triret'; render(); return; } $('main').innerHTML = caisseNav() + caisseRender(); return; }
            const loc = logiLoc(locId);
            if (!loc) { tab = 'triret'; render(); return; }
            if (!logiView[locId] || logiView[locId] === 'stock' || logiView[locId] === 'dash') logiView[locId] = 'plan';
            if (logiContext.locationId !== locId) logiContext = {locationId: locId, containerId: null, boxId: null};
            if (logiView[locId] !== 'box' && logiView[locId] !== 'container') logiContext.boxId = null;
            const locationNav = `<nav class="logi-locations" aria-label="Emplacements logistiques">${S.logi.locations.map(item => `<button type="button" data-tab="logi:${item.id}" class="${item.id === locId ? 'on' : ''}"${item.id === locId ? ' aria-current="page"' : ''}>${logiIcon(item.id)} ${esc(item.name)}</button>`).join('')}${canCaisse() ? '<button type="button" data-tab="logi:caisse">🚗 Caisse</button>' : ''}</nav>`;
            let html = '';
            if (locId === 'yard') {
                if (logiView.yard === 'container' && logiContext.containerId) {
                    const c = (S.logi.containers || []).find(x => x.id === logiContext.containerId);
                    if (!c) { logiView.yard = 'plan'; logiContext.containerId = null; html = logiYardPlan(); }
                    else html = `<div class="card" style="margin-bottom:12px"><div class="logi-crumb"><button type="button" onclick="logiView.yard='plan';logiContext.containerId=null;logiContext.boxId=null;render()">← Yard</button><span>›</span><b>TC ${esc(c.tc)}</b></div><h2 style="margin:0">🚢 Conteneur ${esc(c.tc)}</h2><div class="note">${c.seal ? 'Sceau : ' + esc(c.seal) + ' · ' : ''}${c.color ? esc(c.color) + ' · ' : ''}${esc(c.comment || '')}</div><div class="logi-tools"><button type="button" onclick="logiEditContainer('${c.id}')">Modifier le conteneur</button></div></div>${logiBoxPlan('yard', c.id)}`;
                } else if (logiContext.boxId && logiView.yard === 'box') html = logiBoxContent('yard', logiContext.boxId);
                else html = logiYardPlan();
            } else if (logiContext.boxId && logiView[locId] === 'box') html = logiBoxContent(locId, logiContext.boxId);
            else html = logiDepotPlan(locId);
            $('main').innerHTML = locationNav + html;
        }
        function addLogiRow(locId) {
            const stock = logiActiveStock(locId);
            if (!stock) return alert('Ouvrez d’abord un box pour ajouter une référence.');
            const row = Array(LOGI_COLS.length).fill('');
            row[2] = 0; row[3] = 'Conforme'; row[5] = today(); row[6] = timeStr();
            stock.unshift(row);
            logiView[locId] = 'box';
            save();
            tab = 'logi:' + locId;
            render();
        }
        function logiApplyFilters(locId, containerId) {
            logiReadFilterInputs();
            if (locId) logiContext.locationId = locId;
            if (containerId) logiContext.containerId = containerId;
            render();
        }
        function logiExportInventoryNow(locId, containerId) {
            if (!window.XLSX) return alert('La bibliothèque Excel est indisponible.');
            const items = locId === 'yard' && containerId
                ? logiAllBoxes('yard').filter(f => f.container && f.container.id === containerId)
                : logiAllBoxes(locId);
            const placeName = locId === 'yard' ? 'Yard' : (logiLoc(locId)?.name || locId);
            const detail = [['Emplacement', 'Conteneur TC', 'Box', 'Zone', 'Lot', 'Référence', 'Désignation', 'Quantité', 'État', 'Commentaire']];
            for (const f of items) for (const r of f.box.stock || []) detail.push([placeName, f.container?.tc || '', f.box.number, f.box.zone || '', f.box.lot || '', r[0] || '', r[1] || '', num(r[2]), r[3] || '', r[7] || '']);
            const places = [['Emplacement', 'TC', 'Box', 'Zone', 'Lot', 'Nombre de références', 'Quantité totale']];
            for (const f of items) places.push([placeName, f.container?.tc || '', f.box.number, f.box.zone || '', f.box.lot || '', (f.box.stock || []).length, (f.box.stock || []).reduce((n, r) => n + num(r[2]), 0)]);
            for (const a of (S.logi.arrivals || []).filter(x => x.destination === locId)) {
                places.push(['Nouvel Arrivage', a.originContainer || '', a.sourceNumber || '', '', '', (a.stock || []).length, (a.stock || []).reduce((n, r) => n + num(r[2]), 0)]);
                for (const r of a.stock || []) detail.push(['Nouvel Arrivage', a.originContainer || '', a.sourceNumber || '', '', '', r[0] || '', r[1] || '', num(r[2]), r[3] || '', `Origine : ${a.originAddress || a.origin || ''}`]);
            }
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(places), 'Emplacements');
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detail), 'Stock détaillé');
            auditLog('Export inventaire logistique', placeName);
            XLSX.writeFile(wb, `Inventaire_${locId}_${today().split('/').reverse().join('-')}.xlsx`);
        }
        async function logiExportInventory(locId, containerId) {
            containerId = containerId || null;
            if (!canPermission('exportData')) return alert('Permission d’exportation absente.');
            if (SERVER_AUTH_MODE && !(await authorizeServerPermission('exportData', 'Export non autorisé.'))) return;
            return logiExportInventoryNow(locId, containerId);
        }
        function logiTransferSelected(locId, containerId, singleBoxId) {
            if (!canPermission('transferStock')) return alert('Permission de transfert absente.');
            const ids = singleBoxId ? [singleBoxId] : [...document.querySelectorAll('.logi-multi-check:checked')].map(x => x.value);
            if (!ids.length) return alert('Sélectionnez au moins un box à transférer.');
            logiTransferSources = [...new Set(ids)];
            logiTransferManualDialog();
        }
        function logiTransferManualDialog() {
            ensureLogiDialogs();
            const dlgEl = document.getElementById('logiTransferDlg');
            const sources = logiTransferSources.map(id => logiFindBox(id)).filter(Boolean);
            if (!sources.length) return alert('Aucun box source valide.');
            const options = (S.logi.locations || []).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
            dlgEl.innerHTML = `<h3 class="logi-dialog-title">Transférer ${sources.length} box(es)</h3><div class="logi-form-grid"><label class="wide">Destination<select id="logiTargetKind">${options}</select></label><label class="wide">Commentaire<input id="logiTransferComment" placeholder="Facultatif"></label></div><p class="note" style="padding:0 14px">${sources.map(x => esc(logiAddress(x))).join('<br>')}<br>Les boxes partent dans « Nouvel Arrivage » de la destination. Le réceptionnaire leur donnera ensuite une adresse. Le contenu intégral est conservé.</p><div class="logi-dialog-actions"><button type="button" onclick="this.closest('dialog').close()">Annuler</button><button type="button" onclick="logiCommitManualTransfer()">Transférer</button></div>`;
            if (typeof dlgEl.showModal === 'function' && !dlgEl.open) dlgEl.showModal();
        }
        async function logiCommitManualTransfer() {
            if (!canPermission('transferStock')) return alert('Permission de transfert absente.');
            if (!(await authorizeServerPermission('transferStock', 'Transfert non autorisé.'))) return;
            const kindEl = document.getElementById('logiTargetKind');
            if (!kindEl) return alert('Fenêtre de transfert indisponible.');
            const kind = kindEl.value;
            if (!logiLoc(kind)) return alert('Destination inconnue.');
            const sources = logiTransferSources.map(id => logiFindBox(id));
            if (sources.some(x => !x)) return alert('Un box source est introuvable. Aucun transfert effectué.');
            if (sources.some(x => !(x.box.stock || []).length)) return alert('Un des boxes sélectionnés est vide. Aucun transfert effectué.');
            if (sources.some(x => x.box.stock.some(r => !rowIsEditable('logi', x.locationId, r)))) return alert('Un box contient des lignes verrouillées. Transfert annulé.');
            const comment = document.getElementById('logiTransferComment')?.value || '';
            const arrivals = sources.map(src => ({
                id: logiId('arrival_'),
                destination: kind,
                sourceNumber: String(src.box.number || ''),
                origin: src.locationId,
                originAddress: logiAddress(src),
                originContainer: src.container?.tc || null,
                receivedAt: new Date().toISOString(),
                stock: src.box.stock.map(r => normalizeLogiRow(r))
            }));
            for (let i = 0; i < sources.length; i++) {
                const src = sources[i], arrival = arrivals[i];
                src.box.stock = [];
                if (src.locationId === 'yard') {
                    const oldContainer = (S.logi.containers || []).find(c => c.id === src.container?.id);
                    if (oldContainer) oldContainer.boxes = (oldContainer.boxes || []).filter(b => b.id !== src.box.id);
                } else {
                    S.logi.boxes[src.locationId] = (S.logi.boxes[src.locationId] || []).filter(b => b.id !== src.box.id);
                }
                S.logi.arrivals.push(arrival);
                const moved = arrival.stock;
                S.logi.transfers.unshift({date: today(), time: timeStr(), type: 'arrival', from: src.locationId, to: kind, fromBox: src.box.id, toArrival: arrival.id, qty: moved.reduce((n, r) => n + num(r[2]), 0), rows: moved.length, refs: [...new Set(moved.map(r => String(r[0] || '').trim().toUpperCase()).filter(Boolean))], note: comment});
                auditLog('Transfert de box vers Nouvel Arrivage', `${arrival.originAddress} → ${logiLoc(kind)?.name || kind} · Nouvel Arrivage`);
            }
            if (logiContext && logiTransferSources.includes(logiContext.boxId)) logiContext.boxId = null;
            logiTransferSources = [];
            save();
            if (SERVER_AUTH_MODE) {
                await SERVER_SAVE_QUEUE;
                if (SERVER_SAVE_BLOCKED) { try { await loadServerData(); } catch (e) {} render(); return alert('Le transfert n’a pas été enregistré. Les données serveur ont été rechargées.'); }
            }
            const dlg = document.getElementById('logiTransferDlg');
            if (dlg && dlg.open) dlg.close();
            logiContext = {locationId: kind, containerId: null, boxId: null};
            logiView[kind] = 'plan';
            tab = 'logi:' + kind;
            render();
            alert(`${arrivals.length} box(es) transféré(s) vers Nouvel Arrivage. Le réceptionnaire pourra les adresser à leur arrivée.`);
        }
        function logiOpenPrintDialog(boxId) {
            const found = logiFindBox(boxId);
            if (!found) return alert('Box introuvable.');
            let dlg = $('#logiPrintDlg');
            if (!dlg) {
                document.body.insertAdjacentHTML('beforeend', `<dialog id="logiPrintDlg" aria-labelledby="logiPrintTitle" style="width:min(380px,92vw);border:0;border-radius:16px;padding:18px;color:inherit;background:var(--card,#fff)"><h3 id="logiPrintTitle" style="margin:0 0 4px">Impression</h3><div class="note" id="logiPrintSub" style="margin-bottom:12px"></div><div style="display:flex;flex-direction:column;gap:8px"><button type="button" id="logiPrintList">📄 Imprimer liste du box</button><button type="button" id="logiPrintCancel">Annuler</button></div></dialog>`);
                dlg = $('#logiPrintDlg');
                $('#logiPrintCancel').onclick = () => dlg.close();
            }
            $('#logiPrintSub').textContent = `Box ${found.box.number} · ${(found.box.stock || []).length} référence(s)`;
            $('#logiPrintList').onclick = () => { dlg.close(); printLogiBoxList(boxId); };
            dlg.showModal();
        }
        function printLogiBoxList(boxId) {
            const found = logiFindBox(boxId);
            if (!found) return alert('Box introuvable.');
            const b = found.box, rows = b.stock || [];
            const total = rows.reduce((n, r) => n + num(r[2]), 0);
            const now = new Date().toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'});
            const w = window.open('', '_blank', 'width=800,height=700');
            if (!w) return alert('Autorisez les fenêtres contextuelles pour imprimer.');
            const body = rows.length
                ? rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="q">${num(r[2]).toLocaleString('fr-FR')}</td><td>${esc(r[3] || '')}</td></tr>`).join('')
                : '<tr><td colspan="4">Box vide</td></tr>';
            w.document.open();
            w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Liste Box ${esc(b.number)}</title><style>@page{margin:10mm}body{font:12px Arial,sans-serif;color:#000;margin:0}h1{font-size:16px;margin:0 0 2px}p{margin:0 0 8px;font-size:11px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #999;padding:3px 4px;text-align:left;vertical-align:top}th{border-bottom:2px solid #000}.q{text-align:right;white-space:nowrap}tfoot td{border-top:2px solid #000;border-bottom:0;font-weight:700}</style>
</head><body><h1>Box ${esc(b.number)}</h1><p>${esc(logiAddress(found))} · ${now}</p><table><thead><tr><th>Référence</th><th>Désignation</th><th class="q">Qté</th><th>État</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="2">${rows.length} référence(s)</td><td class="q">${total.toLocaleString('fr-FR')}</td><td></td></tr></tfoot></table><script>window.onload=function(){setTimeout(function(){window.print()},100)}<\/script></body></html>`);
            w.document.close();
        }
        (function addLogiPrintStyles(){const st=document.createElement('style');st.textContent='.logi-arrivals{border:1px solid var(--line,#ddd);border-radius:14px;padding:14px;margin:12px 0;background:var(--card,rgba(255,255,255,.7))}.logi-arrivals-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}.logi-arrivals-head h3{margin:3px 0}.logi-arrival-count{border-radius:99px;padding:6px 10px;background:rgba(245,158,11,.16);font-weight:700}.logi-arrival-card{border-color:#d99b36}.logi-filter-bar{display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin:10px 0;padding:12px}.logi-filter-bar label{display:flex;flex:1 1 220px;flex-direction:column;gap:5px;font-size:12px}.logi-filter-bar input{min-width:0;width:100%;padding:9px;border:1px solid var(--line,#ccc);border-radius:9px}.logi-select-box{display:flex;align-items:center;gap:5px;font-size:11px;margin-bottom:6px}.logi-select-box input{width:16px;height:16px}.logi-tools{display:flex;gap:8px;flex-wrap:wrap}#logiEditDlg,#logiTransferDlg{width:min(680px,94vw);max-width:680px;border:0;border-radius:16px;padding:0;color:inherit;background:var(--card,#fff)}#logiEditDlg .logi-form-grid,#logiTransferDlg .logi-form-grid{padding:12px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#logiEditDlg label,#logiTransferDlg label{display:flex;flex-direction:column;gap:5px}#logiEditDlg input,#logiEditDlg select,#logiEditDlg textarea,#logiTransferDlg input,#logiTransferDlg select{width:100%;padding:10px;border:1px solid var(--line,#ccc);border-radius:9px;background:transparent;color:inherit;font:inherit}@media(max-width:650px){.logi-filter-bar{align-items:stretch}.logi-filter-bar>*{width:100%}#logiEditDlg .logi-form-grid,#logiTransferDlg .logi-form-grid{grid-template-columns:1fr}}';document.head.appendChild(st);})();

        init();
    