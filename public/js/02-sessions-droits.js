        /* ---- Sessions (ID + passcode) ---- */
        const AUTH_KEY = KEY + '-auth', SESS_KEY = KEY + '-sess';
        const SERVER_AUTH_MODE = !(
            ['localhost', '127.0.0.1', '::1'].includes(location.hostname)
            && new URLSearchParams(location.search).get('local-auth') === '1'
        );
        const PAGES = [['triret', 'Tri / Retouche'], ['rebut', 'Rebut'], ['faux', 'Correcteur de Références'], ['logi', 'Logistique'], ['dashm', 'Dashboard mensuel'], ['mois', 'Synthèse mensuelle'], ['ref', 'Référentiel DATAS']];
        const OP_PAGES = ['triret', 'rebut', 'faux'];
        const SHA_K = [], SHA_H = [];
        (function () {let n = 2, c = 0; while (c < 64) {let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) {p = false; break} if (p) {if (c < 8) SHA_H[c] = Math.floor((Math.sqrt(n) % 1) * 4294967296); SHA_K[c] = Math.floor((Math.cbrt(n) % 1) * 4294967296); c++} n++}})();
        function sha256(str) {
            const b = Array.from(new TextEncoder().encode(str)), l = b.length * 8;
            b.push(0x80); while (b.length % 64 !== 56) b.push(0);
            for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
            let h = SHA_H.slice(); const w = new Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
            for (let o = 0; o < b.length; o += 64) {
                for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
                for (let i = 16; i < 64; i++) {const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0}
                let [a, bb, c, d, e, f, g, hh] = h;
                for (let i = 0; i < 64; i++) {
                    const S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + SHA_K[i] + w[i]) | 0, S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0;
                    hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
                }
                h = [h[0] + a | 0, h[1] + bb | 0, h[2] + c | 0, h[3] + d | 0, h[4] + e | 0, h[5] + f | 0, h[6] + g | 0, h[7] + hh | 0];
            }
            return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
        }
        const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(8))).map(x => x.toString(16).padStart(2, '0')).join('');
        const hashPw = (id, pw, salt) => sha256(salt + '|' + String(id).toLowerCase() + '|' + pw);
        const authSave = A => {if (SERVER_AUTH_MODE) return; try {localStorage.setItem(AUTH_KEY, JSON.stringify(A))} catch { } };
        function authLoad() {
            let A = null; try {A = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null')} catch { }
            if (!A || !Array.isArray(A.accounts)) A = {accounts: []};
            return A;
        }
        let AUTH = SERVER_AUTH_MODE ? {accounts: []} : authLoad(), ME = null, loginFails = 0, lockUntil = 0, lastCreated = null;
        let SERVER_SETUP_REQUIRED = false, SERVER_AUDIT = [], SERVER_AUDIT_HAS_MORE = false, SERVER_AUDIT_LOADING = false, SERVER_AUDIT_QUEUE = Promise.resolve(), SERVER_AUTH_ERROR = '', SERVER_DATA_READY = false;
        async function serverApi(path, {method = 'GET', body} = {}) {
            const options = {method, credentials: 'same-origin', cache: 'no-store', headers: {}};
            if (body !== undefined) {
                options.headers['content-type'] = 'application/json';
                options.body = JSON.stringify(body);
            }
            const response = await fetch(path, options);
            let result;
            try {result = await response.json()} catch (error) {
                throw Object.assign(new Error('Réponse serveur invalide.'), {status: response.status});
            }
            if (!response.ok) throw Object.assign(new Error(result.error || 'Requête refusée par le serveur.'), {status: response.status});
            return result;
        }
        function rowIsValidated(section, scope, row) {
            const signature = JSON.stringify(row);
            return (S.rowLocks || []).some(lock => lock.section === section && lock.scope === scope && JSON.stringify(lock.row) === signature);
        }
        const canEditValidated = () => canPermission('editValidatedRows');
        const rowIsEditable = (section, scope, row) => !rowIsValidated(section, scope, row) || canEditValidated();
        function rowValidationButton(section, scope, index, row) {
            const validated = rowIsValidated(section, scope, row);
            const locked = validated && !canEditValidated();
            return `<button type="button" class="row-validation${validated ? ' is-validated' : ''}"${locked ? ' disabled title="Ligne verrouillée"' : ''} onclick="setRowValidation('${section}','${scope}',${index})">${validated ? '✅ Validée' : '✅ Valider'}</button>`;
        }
        async function setRowValidation(section, scope, index) {
            const rows = section === 'logi' ? logiAllRows(scope) : S[section];
            const row = rows && rows[index];
            if (!row) return;
            const validated = !rowIsValidated(section, section === 'triret' || section === 'faux' ? 'session' : section === 'logi' ? scope : 'shared', row);
            if (!validated && !canEditValidated()) return alert('La modification des lignes validées n’est pas autorisée pour cette session.');
            if (SERVER_AUTH_MODE) {
                try {
                    await save();
                    if (SERVER_SAVE_BLOCKED) {
                        await loadServerData().catch(() => {});
                        render();
                        return alert('La validation n’a pas été enregistrée car une modification précédente n’a pas pu être sauvegardée. La page a été rechargée.');
                    }
                    await serverApi('/api/data/row-validation', {
                        method: 'POST',
                        body: {section, scope: section === 'triret' || section === 'faux' ? 'session' : section === 'logi' ? scope : 'shared', index, row: [...row], validated}
                    });
                    await loadServerData();
                    render();
                } catch (error) {
                    console.error('Validation de ligne impossible.', error);
                    alert(error.message || 'Impossible de modifier la validation de cette ligne.');
                }
                return;
            }
            const lockScope = section === 'triret' || section === 'faux' ? 'session' : section === 'logi' ? scope : 'shared';
            const signature = JSON.stringify(row);
            S.rowLocks = (S.rowLocks || []).filter(lock => !(lock.section === section && lock.scope === lockScope && JSON.stringify(lock.row) === signature));
            if (validated) S.rowLocks.push({section, scope: lockScope, row: [...row]});
            save();
            render();
        }
        function serverStatePayload() {
            const shared = {}, personal = {};
            const hasPage = page => isMaster() || (ME.pages || []).includes(page);
            if (hasPage('triret')) personal.triret = S.triret;
            if (hasPage('faux')) personal.faux = S.faux;
            if (hasPage('rebut')) shared.rebut = S.rebut.map(row => {
                let id = SERVER_ROW_IDS.get(row);
                if (!id) {id = crypto.randomUUID(); SERVER_ROW_IDS.set(row, id)}
                return {id, row};
            });
            if (hasPage('mois')) shared.mois = S.mois;
            if (hasPage('logi')) shared.logi = S.logi;
            return {shared, private: personal};
        }
        async function queueServerSave() {
            if (!SERVER_DATA_READY || !ME || SERVER_SAVE_BLOCKED) return;
            try {
                const nextState = serverStatePayload();
                const result = await serverApi('/api/data', {
                    method: 'PUT',
                    body: {revision: SERVER_DATA_REVISION, state: nextState}
                });
                SERVER_DATA_REVISION = result.revision;
            } catch (error) {
                SERVER_SAVE_BLOCKED = true;
                console.error('Sauvegarde serveur impossible.', error);
                alert(error.status === 409
                    ? 'Les données ont été modifiées dans une autre session. Rechargez la page avant de continuer; vos dernières modifications ne sont pas enregistrées.'
                    : `La sauvegarde serveur a échoué. Vos dernières modifications ne sont pas enregistrées.\n${error.message || ''}`);
            }
        }
        async function loadServerData(current = null) {
            const result = current || await serverApi('/api/data');
            SERVER_DATA_READY = false;
            S.triret = []; S.rebut = []; S.faux = []; S.mois = []; S.datas = []; S.rowLocks = [];
            S.logi = {
                locations: [{id: 'depot1', name: 'DZLINK 5'}, {id: 'depot2', name: 'DZLINK 4'}, {id: 'yard', name: 'Yard'}, {id: 'usine', name: 'Usine'}],
                stock: {usine: [], depot1: [], depot2: [], yard: []},
                boxes: {usine: [], depot1: [], depot2: []},
                containers: [],
                transfers: [],
                arrivals: []
            };
            const shared = result.state && result.state.shared || {};
            if (Array.isArray(shared.datas)) S.datas = shared.datas;
            const personal = result.state && result.state.private || {};
            if (Array.isArray(result.state && result.state.rowLocks)) S.rowLocks = result.state.rowLocks;
            if (Array.isArray(personal.triret)) S.triret = personal.triret;
            if (Array.isArray(personal.faux)) S.faux = personal.faux;
            if (Array.isArray(shared.rebut)) {
                S.rebut = shared.rebut.map(item => {
                    const row = item.row;
                    SERVER_ROW_IDS.set(row, item.id);
                    return row;
                });
            }
            if (Array.isArray(shared.mois)) S.mois = shared.mois;
            if (shared.logi && typeof shared.logi === 'object') S.logi = shared.logi;
            initLogiBoxModel();
            syncLogiNav();
            SERVER_DATA_REVISION = result.revision;
            SERVER_SAVE_BLOCKED = false;
            SERVER_DATA_READY = true;
        }
        async function syncServerData() {
            if (!SERVER_AUTH_MODE || !ME || !SERVER_DATA_READY || SERVER_SAVE_BLOCKED
                || SERVER_SAVE_PENDING || SERVER_SYNC_BUSY || document.hidden) return;
            const active = document.activeElement;
            if (active && active.matches('input, select, textarea, [contenteditable="true"]')) return;
            if (document.querySelector('dialog[open]') || Object.values(SEL).some(selection => selection.on)) return;
            SERVER_SYNC_BUSY = true;
            try {
                const current = await serverApi('/api/data/revision');
                if (current.revision === SERVER_DATA_REVISION) return;
                const focused = document.activeElement;
                if (SERVER_SAVE_PENDING || (focused && focused.matches('input, select, textarea, [contenteditable="true"]'))
                    || document.querySelector('dialog[open]')) return;
                await loadServerData();
                Object.values(SEL).forEach(selection => {selection.on = false; selection.rows.clear()});
                render();
            } catch (error) {
                console.error('Synchronisation des données partagées impossible.', error);
            } finally {
                SERVER_SYNC_BUSY = false;
            }
        }
        setInterval(syncServerData, 10000);
        async function refreshServerAdminData() {
            if (!SERVER_AUTH_MODE || !isManager()) return;
            const tasks = [serverApi('/api/audit?limit=300&offset=0')];
            const canViewAllOperators = isMaster() || canPermission('viewAllOperators');
            if (canViewAllOperators) tasks.unshift(serverApi('/api/users'));
            else AUTH = {accounts: []};
            const results = await Promise.all(tasks);
            if (canViewAllOperators) AUTH = {accounts: results.shift().users};
            const events = results[0];
            SERVER_AUDIT = events.events;
            SERVER_AUDIT_HAS_MORE = events.hasMore;
        }
        async function loadMoreAudit() {
            if (!SERVER_AUTH_MODE || !isManager() || SERVER_AUDIT_LOADING || !SERVER_AUDIT_HAS_MORE) return;
            SERVER_AUDIT_LOADING = true;
            render();
            try {
                const last = SERVER_AUDIT[SERVER_AUDIT.length - 1];
                if (!last || !last.id) throw new Error('Impossible de déterminer le curseur du journal.');
                const cursor = new URLSearchParams({limit: '300', beforeAt: last.at, beforeId: last.id});
                const events = await serverApi(`/api/audit?${cursor}`);
                SERVER_AUDIT.push(...events.events);
                SERVER_AUDIT_HAS_MORE = events.hasMore;
            } catch (error) {
                console.error('Chargement du journal serveur impossible.', error);
                alert(error.message);
            } finally {
                SERVER_AUDIT_LOADING = false;
                render();
            }
        }
        async function refreshAuditView() {
            if (!SERVER_AUTH_MODE || !isManager()) return;
            try {
                await SERVER_AUDIT_QUEUE;
                const events = await serverApi('/api/audit?limit=300');
                SERVER_AUDIT = events.events;
                SERVER_AUDIT_HAS_MORE = events.hasMore;
                render();
            } catch (error) {
                console.error('Actualisation du journal serveur impossible.', error);
                alert(error.message);
            }
        }
        const AUDIT_KEY = KEY + '-audit';
        function auditEntries() {
            if (SERVER_AUTH_MODE) return SERVER_AUDIT;
            try {
                const entries = JSON.parse(localStorage.getItem(AUDIT_KEY) || '[]');
                return Array.isArray(entries) ? entries : [];
            } catch (error) {
                console.error('Lecture du journal impossible.', error);
                return [];
            }
        }
        function auditActionLabel(action) {
            const labels = {
                'session.operator_created': 'Opérateur créé',
                'session.manager_created': 'Manager créé',
                'session.deleted': 'Session supprimée',
                'session.disabled': 'Session désactivée',
                'session.enabled': 'Session réactivée',
                'session.role_promoted': 'Promotion au rang Manager',
                'session.role_demoted': 'Rétrogradation au rang Opérateur',
                'session.passcode_reset': 'Passcode réinitialisé',
                'session.name_changed': 'Nom de session modifié',
                'session.updated': 'Session mise à jour',
                'permission.granted': 'Permission attribuée',
                'permission.revoked': 'Permission retirée',
                'page_permission.granted': 'Accès à une page accordé',
                'page_permission.revoked': 'Accès à une page retiré'
            };
            return labels[action] || action;
        }
        function auditLog(action, detail = '', actor = ME ? ME.id : 'non connecté') {
            const section = String(tab || 'app').split(':')[0].toLowerCase();
            if (section === 'triret') return;
            const entry = {id: crypto.randomUUID(), at: new Date().toISOString(), actor, action, detail: String(detail).slice(0, 240)};
            if (SERVER_AUTH_MODE) {
                if (!ME) return;
                SERVER_AUDIT_QUEUE = SERVER_AUDIT_QUEUE
                    .then(() => serverApi('/api/audit/event', {method: 'POST', body: {action, detail: entry.detail, section}}))
                    .then(result => {
                        if (isManager() && result.event && !SERVER_AUDIT.some(item => item.id === result.event.id)) {
                            SERVER_AUDIT.unshift(result.event);
                        }
                    })
                    .catch(error => {
                        console.error('Écriture de l’événement serveur impossible.', error);
                        alert('Impossible d’enregistrer cet événement dans le journal serveur. Réessayez.');
                    });
                return;
            }
            const entries = auditEntries();
            entries.unshift(entry);
            try {
                localStorage.setItem(AUDIT_KEY, JSON.stringify(entries.slice(0, 1000)));
            } catch (error) {
                console.error('Écriture du journal impossible.', error);
                alert('Impossible d’enregistrer cet événement dans le journal local. Vérifiez l’espace de stockage du navigateur.');
            }
        }
        const canPermission = key => !!ME && (ME.role === 'master' || (ME.role === 'manager' && !ME.permissions) || !!(ME.permissions && ME.permissions[key] === true));
        const canDeleteRows = section => section === 'triret' || canPermission('deleteRows');
        const canExportShared = () => canPermission('exportData');
        const findAcc = id => AUTH.accounts.find(a => a.id.toLowerCase() === String(id || '').toLowerCase());
        async function authorizeServerPermission(key, denialMessage) {
            if (!SERVER_AUTH_MODE) return canPermission(key);
            try {
                await serverApi('/api/authorize', {method: 'POST', body: {permission: key}});
                return true;
            } catch (error) {
                console.error('Vérification de permission refusée.', error);
                if (error.status === 401) {ME = null; render(); return false}
                alert(error.status === 403 ? denialMessage : 'La vérification de permission serveur est indisponible.');
                return false;
            }
        }
        if (!SERVER_AUTH_MODE) try {localStorage.removeItem(SESS_KEY); const a = findAcc(sessionStorage.getItem(SESS_KEY)); if (a && a.active !== false) ME = a} catch { }
        const isManagerRole = role => role === 'manager' || role === 'master';
        const isManager = () => !!ME && isManagerRole(ME.role);
        const isMaster = () => !!ME && ME.role === 'master';
        const canTab = t => {
            if (!ME) return false; if (isMaster()) return true; if (t === 'sess') return isManager();
            return (ME.pages || []).includes(String(t).indexOf('logi:') === 0 ? 'logi' : t);
        };
        // Point d'entrée partagé avec le menu React : conserve les contrôles d'accès existants.
        window.openSessionsFromUserMenu = () => {
            if (!canTab('sess')) return;
            tab = 'sess';
            render();
        };
        function firstTab() {
            for (const k of ['triret', 'rebut', 'faux', 'logi', 'mois', 'dashm', 'ref']) {
                if (k === 'logi') {const t = (NAV_GROUPS.logi.tabs || [])[0]; if (t && canTab(t[0])) return t[0]} else if (canTab(k)) return k;
            }
            return 'triret';
        }
        function showLogin() {
            document.body.classList.add('locked'); delete document.body.dataset.role;
            const master = SERVER_AUTH_MODE ? null : AUTH.accounts.find(a => isManagerRole(a.role));
            const setup = SERVER_AUTH_MODE ? SERVER_SETUP_REQUIRED : !master;
            const changeDefault = !SERVER_AUTH_MODE && !!master && master.def === true;
            $('#lgIntro').textContent = setup
                ? 'Créez le compte manager initial avec un passcode unique.'
                : changeDefault
                    ? 'Le passcode manager initial doit être remplacé avant de continuer.'
                    : 'Connectez-vous avec votre ID et votre passcode.';
            $('#lgIdLabel').hidden = changeDefault;
            $('#lgPwLabel').hidden = setup;
            $('#lgNewPwLabel').hidden = !setup && !changeDefault;
            $('#lgConfirmLabel').hidden = !setup && !changeDefault;
            $('#lgId').value = setup ? 'manager' : ''; $('#lgPw').value = ''; $('#lgNewPw').value = ''; $('#lgConfirmPw').value = '';
            $('#lgBtn').textContent = setup ? 'Créer le compte manager' : changeDefault ? 'Remplacer le passcode' : 'Se connecter';
            $('#lgBtn').onclick = setup ? setupInitialManager : changeDefault ? changeManagerPasscode : doLogin;
            $('#lgMsg').textContent = SERVER_AUTH_ERROR;
            setTimeout(() => {try {$(setup ? '#lgId' : changeDefault ? '#lgPw' : '#lgId').focus()} catch { }}, 50);
        }
        async function setupInitialManager() {
            const id = $('#lgId').value.trim();
            const pw = $('#lgNewPw').value;
            if (!SERVER_AUTH_MODE && AUTH.accounts.some(a => isManagerRole(a.role))) return showLogin();
            if (!/^[A-Za-z0-9._-]{3,20}$/.test(id)) return $('#lgMsg').textContent = 'ID invalide : 3 à 20 caractères (lettres, chiffres, point, tiret, souligné), sans espace.';
            if (findAcc(id)) return $('#lgMsg').textContent = 'Cet ID existe déjà.';
            if (pw.length < 12) return $('#lgMsg').textContent = 'Choisissez un passcode d’au moins 12 caractères.';
            if (pw !== $('#lgConfirmPw').value) return $('#lgMsg').textContent = 'Les deux passcodes ne correspondent pas.';
            if (SERVER_AUTH_MODE) {
                try {
                    const result = await serverApi('/api/auth/bootstrap', {
                        method: 'POST',
                        body: {login: id, name: 'Responsable', password: pw}
                    });
                    ME = result.user; SERVER_SETUP_REQUIRED = false; SERVER_AUTH_ERROR = '';
                    AUTH = {accounts: []};
                    await loadServerData();
                    if (isManager()) await refreshServerAdminData();
                    tab = 'triret'; render();
                } catch (error) {
                    console.error('Création du compte manager impossible.', error);
                    ME = null; SERVER_DATA_READY = false;
                    $('#lgMsg').textContent = error.message;
                }
                return;
            }
            const salt = newSalt();
            const manager = {id, name: 'Responsable', role: 'manager', salt, hash: hashPw(id, pw, salt), pages: PAGES.map(p => p[0]), active: true, def: false, created: Date.now()};
            AUTH.accounts.push(manager); authSave(AUTH); ME = manager;
            try {sessionStorage.setItem(SESS_KEY, manager.id)} catch (error) {console.error('Stockage de session impossible.', error); return $('#lgMsg').textContent = 'Impossible d’ouvrir la session dans ce navigateur.'}
            auditLog('Compte manager initialisé', 'Passcode unique choisi lors de la première configuration.');
            tab = 'triret'; render();
        }
        function openRecoveryDialog() {
            $('#recoveryPin').value = ''; $('#recoveryMsg').textContent = '';
            $('#recoverySubmit').disabled = false; $('#recoveryDlg').showModal();
            $('#recoveryPin').focus();
        }
        async function resetLocalAccess() {
            if (!SERVER_AUTH_MODE) {
                $('#recoveryMsg').textContent = 'La récupération est disponible uniquement pour les comptes Cloudflare. Aucun compte local n’a été modifié.';
                return;
            }
            const pin = $('#recoveryPin').value;
            if (!/^\d{6}$/.test(pin)) return $('#recoveryMsg').textContent = 'Saisissez un code PIN à 6 chiffres.';
            const submit = $('#recoverySubmit'); submit.disabled = true;
            try {
                const response = await fetch('/api/recovery/verify', {
                    method: 'POST',
                    headers: {'content-type': 'application/json'},
                    cache: 'no-store',
                    body: JSON.stringify({pin})
                });
                if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
                    return $('#recoveryMsg').textContent = 'Service de vérification indisponible. Aucun compte n’a été modifié.';
                }
                let result;
                try {result = await response.json()} catch (error) {
                    console.error('Réponse de récupération invalide.', error);
                    return $('#recoveryMsg').textContent = 'Réponse du serveur invalide. Aucun compte n’a été modifié.';
                }
                if (!response.ok || result.ok !== true) {
                    const messages = {
                        400: 'Requête de récupération invalide.',
                        401: 'Code PIN incorrect.',
                        403: 'La récupération doit être lancée depuis le site autorisé.',
                        429: 'Trop de tentatives. Réessayez dans 15 minutes.',
                        503: 'La récupération PIN n’est pas encore configurée côté Cloudflare.'
                    };
                    return $('#recoveryMsg').textContent = messages[response.status] || 'Vérification refusée par le serveur.';
                }
                AUTH = {accounts: []};
                try {localStorage.removeItem(SESS_KEY); sessionStorage.removeItem(SESS_KEY)} catch (error) {console.error('Nettoyage de session impossible.', error)}
                ME = null; lastCreated = null;
                if (SERVER_AUTH_MODE) {SERVER_SETUP_REQUIRED = true; SERVER_AUDIT = []}
                $('#recoveryDlg').close(); showLogin();
            } catch (error) {
                console.error('Vérification PIN indisponible.', error);
                $('#recoveryMsg').textContent = 'Serveur de vérification indisponible. Aucun compte n’a été modifié.';
            } finally {
                submit.disabled = false; $('#recoveryPin').value = '';
            }
        }
        function changeManagerPasscode() {
            const manager = AUTH.accounts.find(a => isManagerRole(a.role));
            if (!manager || manager.hash !== hashPw(manager.id, $('#lgPw').value, manager.salt)) return $('#lgMsg').textContent = 'Passcode actuel incorrect.';
            const pw = $('#lgNewPw').value;
            if (pw.length < 12) return $('#lgMsg').textContent = 'Choisissez un passcode d’au moins 12 caractères.';
            if (pw !== $('#lgConfirmPw').value) return $('#lgMsg').textContent = 'Les deux passcodes ne correspondent pas.';
            manager.salt = newSalt(); manager.hash = hashPw(manager.id, pw, manager.salt); manager.def = false; authSave(AUTH);
            ME = manager;
            try {sessionStorage.setItem(SESS_KEY, manager.id)} catch (error) {console.error('Stockage de session impossible.', error); return $('#lgMsg').textContent = 'Impossible d’ouvrir la session dans ce navigateur.'}
            auditLog('Passcode manager initial remplacé');
            tab = 'triret'; render();
        }
        function updateGreeting() {
            const hour = new Date().getHours();
            const salutation = hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour';
            const name = ME && typeof ME.name === 'string' ? ME.name.trim() : '';
            const greeting = $('#greeting');
            if (greeting) greeting.textContent = salutation + (name ? ' ' + name : '');
        }
        function applySession() {
            document.body.classList.remove('locked'); document.body.dataset.role = ME.role;
            updateGreeting();
            $('#who').textContent = ME.role === 'master' ? 'Responsable Générale' : isManager() ? (ME.name || ME.id) + ' · Manager' : (ME.name || ME.id);
            document.querySelectorAll('.master-only').forEach(button => {button.hidden = SERVER_AUTH_MODE && !SERVER_DATA_READY});
        }
        async function doLogin() {
            const msg = t => {$('#lgMsg').textContent = t}, now = Date.now();
            if (SERVER_AUTH_MODE) {
                const id = $('#lgId').value.trim(), password = $('#lgPw').value;
                try {
                    const result = await serverApi('/api/auth/login', {method: 'POST', body: {login: id, password}});
                    ME = result.user; SERVER_SETUP_REQUIRED = false; SERVER_AUTH_ERROR = ''; AUTH = {accounts: []};
                    await loadServerData();
                    if (isManager()) await refreshServerAdminData();
                    msg(''); $('#lgId').value = ''; $('#lgPw').value = '';
                    tab = 'triret'; if (!canTab(tab)) tab = firstTab();
                    if (document.activeElement) document.activeElement.blur();
                    render();
                } catch (error) {
                    console.error('Connexion serveur refusée.', error);
                    ME = null; SERVER_DATA_READY = false;
                    msg(error.status === 429 ? 'Trop de tentatives. Réessayez dans 15 minutes.' : error.status === 401 ? 'ID ou passcode incorrect.' : error.message);
                }
                return;
            }
            if (now < lockUntil) return msg('Trop d’essais. Réessayez dans ' + Math.ceil((lockUntil - now) / 1000) + ' s.');
            const id = $('#lgId').value.trim(), pw = $('#lgPw').value, a = findAcc(id);
            if (!a || a.hash !== hashPw(a.id, pw, a.salt)) {auditLog('Connexion refusée', 'ID : ' + (id || '(vide)'), id || 'inconnu'); if (++loginFails >= 5) {lockUntil = now + 30000; loginFails = 0} return msg('ID ou passcode incorrect.')}
            if (a.active === false) {auditLog('Connexion refusée', 'Session désactivée', a.id); return msg('Cette session est désactivée. Contactez le responsable.')}
            ME = a; loginFails = 0; msg(''); $('#lgId').value = '';
            try {sessionStorage.setItem(SESS_KEY, a.id)} catch (error) {console.error('Stockage de session impossible.', error); return msg('Impossible d’ouvrir la session dans ce navigateur.')}
            auditLog('Connexion réussie');
            tab = 'triret'; if (!canTab(tab)) tab = firstTab();
            if (document.activeElement) document.activeElement.blur();
            render();
        }
        async function logout() {
            if (SERVER_AUTH_MODE && ME) {
                try {
                    await serverApi('/api/auth/logout', {method: 'POST'});
                } catch (error) {
                    console.error('Déconnexion serveur non confirmée.', error);
                    return alert('La déconnexion serveur n’a pas été confirmée. Réessayez avant de quitter cet appareil.');
                }
            }
            if (ME && !SERVER_AUTH_MODE) auditLog('Déconnexion');
            try {sessionStorage.removeItem(SESS_KEY)} catch (error) {console.error('Fermeture de session impossible.', error)}
            if (SERVER_AUTH_MODE) {
                SERVER_DATA_READY = false;
                S.triret = []; S.rebut = []; S.faux = []; S.mois = []; S.datas = []; S.rowLocks = [];
                S.logi = {locations: [{id: 'depot1', name: 'DZLINK 5'}, {id: 'depot2', name: 'DZLINK 4'}, {id: 'yard', name: 'Yard'}, {id: 'usine', name: 'Usine'}], stock: {usine: [], depot1: [], depot2: [], yard: []}, boxes: {usine: [], depot1: [], depot2: []}, containers: [], transfers: [], arrivals: []};
            }
            ME = null; lastCreated = null; Object.values(SEL).forEach(s => {s.on = false; s.rows.clear()}); render();
        }
        document.addEventListener('keydown', e => {if (e.key === 'Enter' && e.target && ['lgId', 'lgPw', 'lgNewPw', 'lgConfirmPw'].includes(e.target.id)) $('#lgBtn').click(); else if (e.key === 'Enter' && e.target && e.target.id === 'recoveryPin') $('#recoverySubmit').click()});
        /* ---- Gestionnaire de sessions (manager) ---- */
        const ssCopy = async txt => {try {await navigator.clipboard.writeText(txt); alert('Copié.')} catch {uiPrompt('Copiez ce texte :', txt, {label: 'Texte à copier'})}};
        const ssGen = () => {const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#', u = crypto.getRandomValues(new Uint8Array(SERVER_AUTH_MODE ? 20 : 6)); return Array.from(u).map(x => c[x % c.length]).join('')};
        /* ---- Modèle de droits : pages regroupées par domaine + actions autorisées ---- */
        const SS_PAGE_GROUPS = [
            ['Production', ['triret', 'rebut', 'faux']],
            ['Logistique', ['logi']],
            ['Pilotage', ['dashm', 'mois']],
            ['Données de référence', ['ref']]
        ];
        const SS_ACTIONS = [
            ['deleteRows', '🗑', 'Supprimer des lignes', 'Dans tous les tableaux sauf Tri / Retouche'],
            ['caisseAccess', '🚗', 'Accès Caisses', 'Accéder au module Caisses et gérer ses fiches'],
            ['deleteLogiBox', '📦', 'Supprimer un box', 'Supprimer uniquement un box vide, sans stock'],
            ['exportData', '⬇', 'Exporter en Excel', 'Rebut, Synthèse mensuelle et Logistique'],
            ['editValidatedRows', '✏️', 'Corriger les lignes validées', 'Modifier une ligne déjà validée'],
            ['transferStock', '🔁', 'Transférer du stock', 'Entre emplacements logistiques'],
            ['createOperators', '＋', 'Créer des sessions opérateur', 'Autorise la création de nouveaux comptes opérateur'],
            ['viewAllOperators', '◉', 'Consulter tous les opérateurs', 'Autorise l’affichage de tous les comptes opérateur, même créés par d’autres Managers']
        ];
        const SS_PRESETS = [
            ['atelier', 'Atelier', 'Saisie : Tri / Retouche, Rebut, Correcteur de Références', ['triret', 'rebut', 'faux'], []],
            ['logistique', 'Logistique', 'Page Logistique, transferts de stock et exports', ['logi'], ['transferStock', 'exportData']],
            ['pilotage', 'Pilotage', 'Dashboard mensuel et Synthèse mensuelle', ['dashm', 'mois'], ['exportData']],
            ['etendu', 'Opérateur étendu', 'Toutes les pages et toutes les actions', PAGES.map(p => p[0]), SS_ACTIONS.map(a => a[0])]
        ];
        let ssQuery = '', ssFilter = 'all', ssCreateOpen = false;
        const ssOpen = new Set();
        const ssPageLabel = k => (PAGES.find(p => p[0] === k) || [k, k])[1];
        const ssPermsFull = (src = {}) => Object.fromEntries(SS_ACTIONS.map(a => [a[0], !!(src && src[a[0]] === true)]));
        const ssRank = role => role === 'master' ? 0 : isManagerRole(role) ? 1 : 2;
        function ssRightsHtml(pageAttrs, permAttrs, pages, perms, includeManagerPermissions = false, hideManagerPermissionByDefault = false) {
            const groups = SS_PAGE_GROUPS.map(([title, keys]) => `<div class="ss-grp"><div class="ss-grp-t">${title}</div>${keys.map(k => `<label class="ss-opt"><input type="checkbox" ${pageAttrs(k)} ${pages.includes(k) ? 'checked' : ''}><span>${esc(ssPageLabel(k))}</span></label>`).join('')}</div>`).join('');
            const managerOnlyPermissions = ['createOperators', 'viewAllOperators'];
            const actions = SS_ACTIONS.filter(([k]) => includeManagerPermissions || !managerOnlyPermissions.includes(k)).map(([k, icon, label, hint]) => `<label class="ss-opt"${managerOnlyPermissions.includes(k) && hideManagerPermissionByDefault ? ' data-manager-only style="display:none"' : ''}><input type="checkbox" ${permAttrs(k)} ${perms[k] === true ? 'checked' : ''}><span>${icon} ${label}<small>${hint}</small></span></label>`).join('');
            return `<div class="ss-rt"><div class="ss-rt-h">Pages accessibles</div><div class="ss-grps">${groups}</div><div class="ss-rt-h">Actions autorisées</div><div class="ss-acts">${actions}</div></div>`;
        }
        const ssPresetChips = fn => SS_PRESETS.map(p => `<button type="button" class="ss-chip" title="${esc(p[2])}" onclick="${fn(p[0])}">${p[1]}</button>`).join('');
        function ssFiltered() {
            const q = ssQuery.trim().toLowerCase();
            return AUTH.accounts.filter(a => {
                if (ME && ME.role !== 'master' && a.role !== 'operator') return false;
                if (ssFilter === 'manager' && !isManagerRole(a.role)) return false;
                if (ssFilter === 'operator' && a.role !== 'operator') return false;
                if (ssFilter === 'off' && a.active !== false) return false;
                return !q || String(a.id).toLowerCase().includes(q) || String(a.name || '').toLowerCase().includes(q);
            }).sort((x, y) => ssRank(x.role) - ssRank(y.role) || String(x.id).localeCompare(String(y.id)));
        }
        function ssCardHtml(a) {
            const own = a.id === ME.id;
            const canChange = own || (ME.role === 'master' ? a.role !== 'master' : a.role === 'operator');
            const canMod = !own && (ME.role === 'master' ? a.role !== 'master' : a.role === 'operator');
            const isOp = !isManagerRole(a.role), open = ssOpen.has(a.id);
            const roleLabel = a.role === 'master' ? 'Responsable Générale' : isManagerRole(a.role) ? 'Manager' : 'Opérateur';
            const initial = esc(String(a.name || a.id).trim().charAt(0).toUpperCase());
            let body;
            if (a.role === 'master') {
                body = '<div class="ss-sub">Master : accès complet. Son rôle et ses permissions ne peuvent pas être modifiés depuis cette liste.</div>';
            } else {
                const pages = (a.pages || []).map(k => `<span class="ss-pill">${esc(ssPageLabel(k))}</span>`).join('') || '<span class="ss-pill off">Aucune page</span>';
                const acts = SS_ACTIONS.filter(x => a.permissions && a.permissions[x[0]] === true).map(x => `<span class="ss-pill act">${x[1]} ${x[2]}</span>`).join('');
                body = `<div class="ss-sum">${pages}${acts}</div>` + (open
                    ? `<div class="ss-edit"><div class="ss-rt-h">${a.role === 'manager' ? 'Permissions du Manager (Master uniquement)' : 'Droits de l’opérateur'}</div>${a.role === 'operator' ? `<div class="ss-chips">${ssPresetChips(k => `ssPresetApply('${a.id}','${k}')`)}</div>` : ''}${ssRightsHtml(k => `data-ssp="${a.id}" data-k="${k}"`, k => `data-sperm="${a.id}" data-k="${k}"`, a.pages || [], a.permissions || {}, a.role === 'manager')}</div>`
                    : '');
            }
            return `<div class="ss-card${a.active === false ? ' is-off' : ''}"><div class="ss-top"><div class="ss-id"><span class="ss-avatar">${initial}</span><div><b>${esc(a.id)}</b><span class="ss-badge ${a.role}">${roleLabel}</span>${a.active === false ? '<span class="ss-badge off">Désactivée</span>' : ''}${own ? '<span class="ss-badge">vous</span>' : ''}<div class="ss-sub">${esc(a.name || '')}</div></div></div>
<div class="ss-act">${a.role !== 'master' && (ME.role === 'master' || isOp) ? `<button class="ss-btn" onclick="ssToggleOpen('${a.id}')">${open ? '▴ Masquer les droits' : (a.role === 'manager' ? '⚙ Permissions Manager' : '⚙ Modifier les droits')}</button>` : ''}${ME.role === 'master' && a.role !== 'master' ? `<button class="ss-btn" onclick="ssRoleToggle('${a.id}')">${a.role === 'manager' ? 'Rétrograder en opérateur' : 'Promouvoir en Manager'}</button>` : ''}${canChange ? `<button class="ss-btn" onclick="ssPw('${a.id}')">🔑 Passcode</button>` : ''}${canMod ? `<button class="ss-btn" onclick="ssToggle('${a.id}')">${a.active === false ? '▶ Réactiver' : '⏸ Désactiver'}</button><button class="ss-btn dng" onclick="ssDel('${a.id}')">🗑 Supprimer</button>` : ''}</div></div>${body}</div>`;
        }
        function ssListHtml() {
            const list = ssFiltered();
            return list.length ? list.map(ssCardHtml).join('') : '<div class="ss-empty">Aucune session ne correspond à cette recherche.</div>';
        }
        function ssRefreshList() {const el = $('#ssList'); if (el) el.innerHTML = ssListHtml()}
        function ssSetQuery(v) {ssQuery = v; ssRefreshList()}
        function ssSetFilter(f) {ssFilter = f; render()}
        function ssToggleOpen(id) {ssOpen.has(id) ? ssOpen.delete(id) : ssOpen.add(id); ssRefreshList()}
        function ssToggleCreate() {ssCreateOpen = !ssCreateOpen; render()}
        function ssRoleChange() {
            const mgr = $('#ssRole').value === 'manager';
            $('#ssRights').style.display = '';
            $('#ssMgrHint').style.display = mgr ? '' : 'none';
            document.querySelectorAll('[data-manager-only]').forEach(el => {el.style.display = mgr ? '' : 'none'; if (!mgr) {const input = el.querySelector('input'); if (input) input.checked = false;}});
        }
        function ssPresetNew(key) {
            const p = SS_PRESETS.find(x => x[0] === key); if (!p) return;
            const managerOnlyPermissions = ['createOperators', 'viewAllOperators'];
            document.querySelectorAll('.ss-np').forEach(c => {c.checked = p[3].includes(c.dataset.k)});
            document.querySelectorAll('.ss-nperm').forEach(c => {c.checked = p[4].includes(c.dataset.k) && ($('#ssRole').value === 'manager' || !managerOnlyPermissions.includes(c.dataset.k))});
        }
        async function ssPresetApply(id, key) {
            const a = findAcc(id), p = SS_PRESETS.find(x => x[0] === key); if (!a || !p || (a.role === 'manager' && ME.role !== 'master')) return;
            if (!await uiConfirm('Appliquer le profil « ' + p[1] + ' » à « ' + a.id + ' » ?\nSes pages et actions actuelles seront remplacées.', {title: 'Appliquer un profil', okLabel: 'Appliquer'})) return;
            const pages = [...p[3]], managerOnlyPermissions = ['createOperators', 'viewAllOperators'];
            const permissions = ssPermsFull(Object.fromEntries(p[4].filter(k => a.role === 'manager' || !managerOnlyPermissions.includes(k)).map(k => [k, true])));
            if (SERVER_AUTH_MODE) {
                try {await serverApi('/api/users/' + encodeURIComponent(id), {method: 'PATCH', body: {pages, permissions}}); await refreshServerAdminData(); render()}
                catch (error) {console.error('Application du profil impossible.', error); alert(error.message)}
                return;
            }
            a.pages = pages; a.permissions = permissions; authSave(AUTH); auditLog('Profil de droits appliqué', `${id} · ${p[1]}`); render();
        }
        function sessView() {
            const canViewAllOperators = ME.role === 'master' || canPermission('viewAllOperators');
            const accs = AUTH.accounts;
            const canCreateManager = ME.role === 'master';
            const canCreateOperator = ME.role === 'master' || canPermission('createOperators');
            const audit = auditEntries().map(e => `<tr><td><code>${esc(e.id || '—')}</code></td><td>${esc(new Date(e.at).toLocaleString('fr-FR'))}</td><td>${esc(e.actor)}</td><td>${esc(auditActionLabel(e.action))}</td><td class="ss-audit-detail">${esc(e.detail || '')}</td></tr>`).join('');
            const created = lastCreated ? `<div class="ss-created"><b>✔ Session ${lastCreated.upd ? 'mise à jour' : 'créée'}</b> — à remettre à l’opérateur :<br><br>ID : <code>${esc(lastCreated.id)}</code> &nbsp; Passcode : <code>${esc(lastCreated.pw)}</code><br><span class="ss-sub">Le passcode est haché côté serveur et ne pourra plus être relu.</span><br><br><button class="ss-btn" onclick="ssCopy('ID : ${esc(lastCreated.id)}\\nPasscode : ${esc(lastCreated.pw)}')">📋 Copier</button> <button class="ss-btn pri" onclick="lastCreated=null;render()">OK, c’est remis</button></div>` : '';
            const warn = !SERVER_AUTH_MODE && ME.def ? `<div class="ss-warn">⚠ Le passcode manager est encore celui par défaut. Cliquez sur « 🔑 Passcode » sur la ligne <b>${esc(ME.id)}</b> ci-dessous.</div>` : '';
            const nActive = accs.filter(a => a.active !== false).length, nOff = accs.length - nActive;
            const nMgr = accs.filter(a => isManagerRole(a.role)).length, nOp = accs.length - nMgr;
            const filterItems = ME.role === 'master'
                ? [['all', 'Tous', accs.length], ['operator', 'Opérateurs', nOp], ['manager', 'Managers', nMgr], ['off', 'Désactivées', nOff]]
                : [['all', 'Tous les opérateurs', nOp], ['off', 'Désactivés', nOff]];
            const filters = filterItems.map(([k, l, n]) => `<button type="button" class="ss-chip${ssFilter === k ? ' on' : ''}" onclick="ssSetFilter('${k}')">${l} <span class="ss-n">${n}</span></button>`).join('');
            const createPanel = ssCreateOpen && canCreateOperator ? `<div class="ss-box"><h3>Nouvelle session</h3>
<div class="ss-form">
<label>ID (connexion)<input id="ssId" maxlength="20" autocomplete="off" autocapitalize="off" placeholder="ex : op1"></label>
<label>Nom affiché (facultatif)<input id="ssName" maxlength="30" autocomplete="off" placeholder="ex : Ahmed – ligne 2"></label>
<label>Passcode<span class="ss-pwrow"><input id="ssPw" type="password" autocomplete="new-password" placeholder="${SERVER_AUTH_MODE ? '12 caractères minimum' : '4 caractères minimum'}"><button type="button" class="ss-btn" onclick="$('#ssPw').value=ssGen()">🎲 Générer</button></span></label>
<label>Rôle<select id="ssRole" onchange="ssRoleChange()"><option value="operator">Opérateur</option>${canCreateManager ? '<option value="manager">Manager (permissions configurables)</option>' : ''}</select></label>
</div>
<div id="ssRights"><div class="ss-rt-h" style="margin-top:16px">Profil de départ</div><div class="ss-chips">${ssPresetChips(k => `ssPresetNew('${k}')`)}</div>
${ssRightsHtml(k => `class="ss-np" data-k="${k}"`, k => `class="ss-nperm" data-k="${k}"`, OP_PAGES, {}, true, true)}</div>
<div id="ssMgrHint" class="ss-sub" style="display:none;margin-top:14px">Les permissions cochées seront celles du Manager. Seul le Master pourra ensuite les modifier.</div>
<div class="ss-go"><button class="ss-btn pri" onclick="ssCreate()">＋ Créer la session</button> <button class="ss-btn" onclick="ssToggleCreate()">Annuler</button></div>
<div class="ss-sub" style="margin-top:10px">Un Manager peut administrer les sessions Opérateur et consulter le journal. Ses pages et actions dépendent des permissions accordées par le Master.</div></div>` : '';
            const accountSummary = canViewAllOperators ? `${accs.length} compte(s) · ${nActive} actif(s)${nOff ? ' · ' + nOff + ' désactivé(s)' : ''}` : 'Consultation de la liste des opérateurs désactivée';
            const listSection = canViewAllOperators
                ? `<div class="ss-tools"><input type="search" class="ss-search" placeholder="Rechercher un ID ou un nom…" value="${esc(ssQuery)}" oninput="ssSetQuery(this.value)" autocomplete="off"><div class="ss-chips">${filters}</div></div><div id="ssList">${ssListHtml()}</div>`
                : `<div class="ss-empty" style="margin-top:12px">Le Master n’a pas activé la permission « Consulter tous les opérateurs » pour cette session. Vous pouvez créer des sessions opérateur si la permission de création est activée.</div>`;
            return `<div class="tb-head"><div><h2>Sessions</h2><span class="tb-count">${accountSummary}</span></div><div class="ss-act">${canCreateOperator ? `<button class="ss-btn pri" onclick="ssToggleCreate()">${ssCreateOpen ? '✕ Fermer' : '＋ Nouvelle session'}</button>` : ''}</div></div>${warn}${created}${createPanel}
${listSection}
${SERVER_AUTH_MODE ? '<div class="ss-sub">Comptes, droits et connexions sont gérés par le serveur Cloudflare.</div>' : '<div class="tb-bar" style="margin-top:6px"><div class="tb-group"><span class="ss-sub">Les sessions sont enregistrées sur cet appareil. Pour les copier sur un autre appareil :</span><button class="ss-btn" onclick="ssExport()">⬇ Exporter les sessions</button><button class="ss-btn" onclick="ssPickFile()">⬆ Importer des sessions</button><input id="fSess" type="file" accept=".json" hidden onchange="ssImport(this)"></div></div>'}
<section class="ss-box" style="margin-top:16px"><div class="tb-head"><div><h3>Journal des événements</h3><span class="ss-sub">${SERVER_AUTH_MODE ? 'Journal central serveur' : 'Journal local à cet appareil'} — ${auditEntries().length} événement(s) affiché(s)${SERVER_AUTH_MODE && SERVER_AUDIT_HAS_MORE ? ' · d’autres événements sont disponibles' : ''}.</span></div><div class="ss-act">${SERVER_AUTH_MODE ? '<button class="ss-btn" onclick="refreshAuditView()">↻ Actualiser</button>' : ''}${SERVER_AUTH_MODE && SERVER_AUDIT_HAS_MORE ? `<button class="ss-btn" onclick="loadMoreAudit()"${SERVER_AUDIT_LOADING ? ' disabled' : ''}>${SERVER_AUDIT_LOADING ? 'Chargement…' : 'Charger les événements précédents'}</button>` : ''}<button class="ss-btn" onclick="exportAuditLog()">⬇ Exporter le journal CSV</button></div></div><div class="wrap"><table class="ss-audit"><thead><tr><th>ID événement</th><th>Date et heure</th><th>Auteur (session)</th><th>Événement</th><th>Détails</th></tr></thead><tbody>${audit || '<tr><td colspan="5">Aucun événement enregistré.</td></tr>'}</tbody></table></div></section>`;
        }
        async function ssCreate() {
            const id = $('#ssId').value.trim(), name = $('#ssName').value.trim(), pw = $('#ssPw').value, role = $('#ssRole').value;
            if (role === 'manager' && ME.role !== 'master') return alert('Seul le compte Master peut créer ou promouvoir un Manager.');
            if (!/^[A-Za-z0-9._-]{3,20}$/.test(id)) return alert('ID invalide : 3 à 20 caractères (lettres, chiffres, point, tiret, souligné), sans espace.');
            if (findAcc(id)) return alert('Cet ID existe déjà.');
            const minPasscodeLength = SERVER_AUTH_MODE ? 12 : 4;
            if (pw.length < minPasscodeLength) return alert(`Passcode trop court (${minPasscodeLength} caractères minimum). Vous pouvez utiliser « 🎲 Générer ».`);
            const pages = [...document.querySelectorAll('.ss-np')].filter(c => c.checked).map(c => c.dataset.k);
            if (!pages.length) return alert('Cochez au moins une page pour cette session.');
            if (role === 'operator' && ME.role !== 'master' && !canPermission('createOperators')) return alert('La création de sessions opérateur n’est pas autorisée pour cette session.');
            const permissions = ssPermsFull(Object.fromEntries([...document.querySelectorAll('.ss-nperm')].map(c => [c.dataset.k, c.checked])));
            if (SERVER_AUTH_MODE) {
                try {
                    await serverApi('/api/users', {method: 'POST', body: {login: id, name, password: pw, role, pages, permissions}});
                    await refreshServerAdminData();
                    lastCreated = {id, pw}; ssCreateOpen = false; render();
                } catch (error) {
                    console.error('Création de session serveur impossible.', error);
                    alert(error.message);
                }
                return;
            }
            const salt = newSalt(); AUTH.accounts.push({id, name, role, salt, hash: hashPw(id, pw, salt), pages, permissions, active: true, created: Date.now()});
            authSave(AUTH); auditLog('Session créée', `${id} · rôle ${role}`); lastCreated = {id, pw}; ssCreateOpen = false; render();
        }
        async function ssRoleToggle(id) {
            if (ME.role !== 'master') return alert('Action réservée au Master.');
            const a = findAcc(id); if (!a || a.role === 'master') return;
            const nextRole = a.role === 'manager' ? 'operator' : 'manager';
            const question = nextRole === 'manager'
                ? `Promouvoir « ${a.id} » au rang de Manager ? Ses permissions actuelles seront conservées et pourront être ajustées ensuite.`
                : `Rétrograder « ${a.id} » au rang d’Opérateur ?`;
            if (!await uiConfirm(question, {title: 'Modifier le rôle', okLabel: nextRole === 'manager' ? 'Promouvoir' : 'Rétrograder'})) return;
            if (SERVER_AUTH_MODE) {
                try { await serverApi('/api/users/' + encodeURIComponent(id), {method: 'PATCH', body: {role: nextRole}}); await refreshServerAdminData(); render(); }
                catch (error) { console.error('Modification du rôle impossible.', error); alert(error.message); }
                return;
            }
            a.role = nextRole; if (nextRole === 'operator' && a.permissions) a.permissions.createOperators = false; authSave(AUTH); auditLog(nextRole === 'manager' ? 'Promotion au rang Manager' : 'Rétrogradation au rang Opérateur', a.id); render();
        }
        async function ssPw(id) {
            const a = findAcc(id); if (!a) return;
            const minPasscodeLength = SERVER_AUTH_MODE ? 12 : 4;
            const p = await uiPrompt('Nouveau passcode pour « ' + a.id + ' » (' + minPasscodeLength + ' caractères minimum).\nLaissez vide pour en générer un automatiquement :', '', {label: 'Nouveau passcode', inputType: 'password'});
            if (p === null) return; const pw = p === '' ? ssGen() : p;
            if (pw.length < minPasscodeLength) return alert('Passcode trop court.');
            if (SERVER_AUTH_MODE) {
                try {
                    await serverApi('/api/users/' + encodeURIComponent(id), {method: 'PATCH', body: {password: pw}});
                    await refreshServerAdminData();
                    lastCreated = {id: a.id, pw, upd: true}; render();
                } catch (error) {
                    console.error('Modification du passcode impossible.', error);
                    alert(error.message);
                }
                return;
            }
            a.salt = newSalt(); a.hash = hashPw(a.id, pw, a.salt); a.def = false; authSave(AUTH); auditLog('Passcode modifié', a.id);
            lastCreated = {id: a.id, pw, upd: true}; render();
        }
        async function ssToggle(id) {
            const a = findAcc(id); if (!a) return;
            if (SERVER_AUTH_MODE) {
                try {await serverApi('/api/users/' + encodeURIComponent(id), {method: 'PATCH', body: {active: a.active === false}}); await refreshServerAdminData(); render()}
                catch (error) {console.error('Modification de session impossible.', error); alert(error.message)}
                return;
            }
            a.active = a.active === false; authSave(AUTH); auditLog(a.active ? 'Session réactivée' : 'Session désactivée', a.id); render()
        }
        async function ssDel(id) {
            const a = findAcc(id); if (!a) return; if (!await uiConfirm((SERVER_AUTH_MODE ? 'Désactiver et retirer' : 'Supprimer définitivement') + ' la session « ' + a.id + ' » ?', {title: 'Supprimer la session', danger: true, okLabel: 'Supprimer'})) return;
            if (SERVER_AUTH_MODE) {
                try {await serverApi('/api/users/' + encodeURIComponent(id), {method: 'DELETE'}); await refreshServerAdminData(); render()}
                catch (error) {console.error('Suppression de session impossible.', error); alert(error.message)}
                return;
            }
            AUTH.accounts = AUTH.accounts.filter(x => x !== a); authSave(AUTH); auditLog('Session supprimée', a.id); render();
        }
        async function ssPages(id, k, on) {
            const a = findAcc(id); if (!a || a.role === 'master' || (a.role === 'manager' && ME.role !== 'master')) return;
            if (SERVER_AUTH_MODE) {
                const pages = (a.pages || []).filter(page => page !== k);
                if (on) pages.push(k);
                try {await serverApi('/api/users/' + encodeURIComponent(id), {method: 'PATCH', body: {pages}}); await refreshServerAdminData(); render()}
                catch (error) {console.error('Modification des droits de page impossible.', error); alert(error.message)}
                return;
            }
            a.pages = (a.pages || []).filter(x => x !== k); if (on) a.pages.push(k); authSave(AUTH); auditLog('Droit de page modifié', `${id} · ${k} · ${on ? 'autorisé' : 'retiré'}`); render();
        }
        async function ssPermission(id, key, on) {
            const a = findAcc(id);             if (!a || a.role === 'master' || (a.role === 'manager' && ME.role !== 'master') || !SS_ACTIONS.some(x => x[0] === key)) return;
            if (SERVER_AUTH_MODE) {
                const permissions = {...a.permissions, [key]: !!on};
                try {await serverApi('/api/users/' + encodeURIComponent(id), {method: 'PATCH', body: {permissions}}); await refreshServerAdminData(); render()}
                catch (error) {console.error('Modification de permission impossible.', error); alert(error.message)}
                return;
            }
            if (!a.permissions || typeof a.permissions !== 'object') a.permissions = {};
            a.permissions[key] = !!on;
            authSave(AUTH);
            auditLog('Permission modifiée', `${id} · ${key} · ${on ? 'autorisée' : 'retirée'}`);
            render();
        }
        function ssExport() {
            if (SERVER_AUTH_MODE) return alert('Les comptes serveur ne peuvent pas être exportés depuis le navigateur.');
            const blob = new Blob([JSON.stringify(AUTH, null, 1)], {type: 'application/json'}), a = document.createElement('a');
            auditLog('Export des sessions');
            a.href = URL.createObjectURL(blob); a.download = 'sessions_' + today().split('/').reverse().join('-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        function ssPickFile() {const input = $('#fSess'); if (input) input.click()}
        async function exportAuditLog() {
            if (!isManager()) return alert('Action réservée aux sessions Manager et Master.');
            if (SERVER_AUTH_MODE) {
                try {
                    const response = await fetch('/api/audit/export', {method: 'POST', credentials: 'same-origin', cache: 'no-store'});
                    if (!response.ok) {
                        let result = {};
                        try {result = await response.json()} catch (error) {console.error('Réponse d’export du journal invalide.', error)}
                        throw Object.assign(new Error(result.error || 'Export du journal refusé.'), {status: response.status});
                    }
                    const blob = await response.blob();
                    await refreshServerAdminData();
                    const link = document.createElement('a');
                    link.href = URL.createObjectURL(blob);
                    link.download = 'journal_evenements_' + today().split('/').reverse().join('-') + '.csv';
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
                    render();
                } catch (error) {
                    console.error('Export du journal serveur impossible.', error);
                    return alert(error.message);
                }
                return;
            }
            auditLog('Export du journal CSV');
            const quote = value => {
                let text = String(value ?? '');
                if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
                return '"' + text.replace(/"/g, '""') + '"';
            };
            const csv = [['ID événement', 'Date et heure', 'Auteur (session)', 'Événement', 'Détails'], ...auditEntries().map(e => [e.id || '', e.at, e.actor, auditActionLabel(e.action), e.detail])].map(row => row.map(quote).join(';')).join('\r\n');
            const blob = new Blob(['\ufeff' + csv], {type: 'text/csv;charset=utf-8'}), link = document.createElement('a');
            link.href = URL.createObjectURL(blob); link.download = 'journal_evenements_' + today().split('/').reverse().join('-') + '.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 2000);
        }
        function ssImport(inp) {
            if (SERVER_AUTH_MODE) {inp.value = ''; return alert('Les comptes serveur ne peuvent pas être importés depuis le navigateur.')}
            const f = inp.files[0]; inp.value = ''; if (!f) return;
            const rd = new FileReader(); rd.onload = e => {
                try {
                    const d = JSON.parse(e.target.result); if (!d || !Array.isArray(d.accounts)) throw 0;
                    let n = 0;
                    d.accounts.forEach(a => {
                        if (!a || !/^[A-Za-z0-9._-]{3,20}$/.test(a.id || '') || !a.salt || !/^[0-9a-f]{64}$/.test(a.hash || '') || !isManagerRole(a.role) && a.role !== 'operator') return;
                        const acc = {id: a.id, name: String(a.name || ''), role: a.role, salt: a.salt, hash: a.hash, pages: Array.isArray(a.pages) ? a.pages.filter(p => PAGES.some(q => q[0] === p)) : OP_PAGES, permissions: {deleteRows: !!(a.permissions && a.permissions.deleteRows === true), exportData: !!(a.permissions && a.permissions.exportData === true), editValidatedRows: !!(a.permissions && a.permissions.editValidatedRows === true), transferStock: !!(a.permissions && a.permissions.transferStock === true), createOperators: !!(a.permissions && a.permissions.createOperators === true), viewAllOperators: !!(a.permissions && a.permissions.viewAllOperators === true)}, active: a.active !== false, created: a.created || Date.now()};
                        const cur = findAcc(a.id); if (cur) AUTH.accounts[AUTH.accounts.indexOf(cur)] = acc; else AUTH.accounts.push(acc); n++;
                    });
                    authSave(AUTH); ME = findAcc(ME.id) || ME; auditLog('Import des sessions', `${n} session(s)`); alert(n + ' session(s) importée(s).'); render();
                } catch { alert('Fichier de sessions invalide.') }
            }; rd.readAsText(f);
        }
        async function init() {
            if (SERVER_AUTH_MODE) {
                try {
                    const result = await serverApi('/api/auth/session');
                    SERVER_SETUP_REQUIRED = result.setupRequired === true;
                    if (result.authenticated) {
                        ME = result.user;
                        await loadServerData();
                        if (isManager()) await refreshServerAdminData();
                    }
                } catch (error) {
                    console.error('État de session serveur indisponible.', error);
                    ME = null;
                    SERVER_DATA_READY = false;
                    SERVER_AUTH_ERROR = 'Service d’authentification indisponible. Réessayez lorsque le serveur sera opérationnel.';
                }
            } else {
                try {Object.assign(S, JSON.parse(localStorage.getItem(KEY) || 'null') || {})} catch { }
            }
            if (!Array.isArray(S.rowLocks)) S.rowLocks = [];
            delete S.listing; S.rebut.forEach(r => {while (r.length < 11) r.push('')}); S.triret.forEach(r => {while (r.length < 9) r.push('')});
            if (!S.logi || typeof S.logi !== 'object') S.logi = {locations: [], stock: {}, transfers: []};
            const canonicalLocations = [{id: 'depot1', name: 'DZLINK 5'}, {id: 'depot2', name: 'DZLINK 4'}, {id: 'yard', name: 'Yard'}, {id: 'usine', name: 'Usine'}];
            if (!Array.isArray(S.logi.locations) || !S.logi.locations.length) S.logi.locations = canonicalLocations.map(loc => ({...loc}));
            if (!S.logi.stock || typeof S.logi.stock !== 'object') S.logi.stock = {};
            if (!Array.isArray(S.logi.transfers)) S.logi.transfers = [];
            if (!Array.isArray(S.logi.arrivals)) S.logi.arrivals = []; // zone tampon indépendante des boxes et conteneurs
            const canonicalIds = new Set(canonicalLocations.map(loc => loc.id));
            let regroupedRows = 0;
            Object.keys(S.logi.stock).forEach(id => {
                if (canonicalIds.has(id)) return;
                const rows = Array.isArray(S.logi.stock[id]) ? S.logi.stock[id] : [];
                if (rows.length) {
                    S.logi.stock.usine = (Array.isArray(S.logi.stock.usine) ? S.logi.stock.usine : []).concat(rows);
                    regroupedRows += rows.length;
                }
                delete S.logi.stock[id];
            });
            S.logi.transfers.forEach(transfer => {
                if (!canonicalIds.has(transfer.from)) transfer.from = 'usine';
                if (!canonicalIds.has(transfer.to)) transfer.to = 'usine';
            });
            S.logi.locations = canonicalLocations;
            if (regroupedRows) auditLog('Stocks regroupés', `${regroupedRows} ligne(s) d’emplacements retirés transférées vers Usine`);
            S.logi.locations.forEach(loc => {
                if (!Array.isArray(S.logi.stock[loc.id])) S.logi.stock[loc.id] = [];
                S.logi.stock[loc.id] = S.logi.stock[loc.id].map(r => {
                    let row = Array.isArray(r) ? r.slice() : [];
                    if (row.length === 7) row = [row[0], row[1], row[2], 'Conforme', num(row[5]), row[3], row[4], row[6]];
                    while (row.length < LOGI_COLS.length) row.push('');
                    if (!LOGI_ETATS.includes(row[3])) row[3] = 'Conforme';
                    return row;
                });
            });
            initLogiBoxModel();
            syncLogiNav();
            if (!SERVER_AUTH_MODE || SERVER_DATA_READY) save();
            setSidebarCollapsed(sidebarCollapsed); render(); if (!SERVER_AUTH_MODE && isManager()) alert('Référentiel vide : utilisez « Importer Excel » (feuille DATAS).')
        }