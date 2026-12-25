        /* ---- Rendu & événements ---- */
        const NAV_GROUPS = {
            day: {label: 'Tri & Revalorisation', icon: '◷', tabs: [['triret', 'Tri / Retouche']]},
            month: {label: 'Synthèse du mois', icon: '▦', tabs: [['mois', 'Synthèse mensuelle'], ['rebut', 'Rebut'], ['dashm', 'Dashboard mensuel']]},
            logi: {label: 'Logistique', icon: '📦', tabs: []},
            tools: {label: 'Outils', icon: '⚙', tabs: [['faux', 'Correcteur de Références'], ['ref', 'Référentiel DATAS'], ['sess', 'Sessions']]}
        };
        const groupForTab = t => Object.keys(NAV_GROUPS).find(g => NAV_GROUPS[g].tabs.some(x => x[0] === t)) || 'day';
        let sidebarCollapsed = false;
        let expandedGroups = {day: true, month: false, logi: false, tools: false};
        try {sidebarCollapsed = localStorage.getItem(KEY + '-sidebar') === '1'} catch { }
        if (window.matchMedia('(max-width:760px)').matches) sidebarCollapsed = true;
        function setSidebarCollapsed(value) {
            sidebarCollapsed = !!value;
            document.body.classList.toggle('sidebar-collapsed', sidebarCollapsed);
            document.body.classList.toggle('sidebar-open', !sidebarCollapsed && window.matchMedia('(max-width:760px)').matches);
            try {localStorage.setItem(KEY + '-sidebar', sidebarCollapsed ? '1' : '0')} catch { }
            document.querySelectorAll('[data-sidebar-toggle]').forEach(button => {
                button.setAttribute('aria-expanded', String(!sidebarCollapsed));
                button.title = sidebarCollapsed ? 'Développer le menu' : 'Réduire le menu';
            });
        }
        function mobilePageHeading(title, subtitle) {
                    return `<div class="m-page-heading"><span class="m-eyebrow">${esc(NAV_GROUPS[groupForTab(tab)].label)}</span><h2>${esc(title)}</h2><p>${esc(subtitle || '')}</p></div>`;
                }
        
        function mobileSelBar(t) {
                    return `${selBar(t)}${sl(t).on ? `<button onclick="selAll('${t}',true)">Tout sélectionner</button><button onclick="selAll('${t}',false)">Tout désélectionner</button>` : ''}`;
                }
        
        const mobileLimit = {};
        function mobileMore(t) {mobileLimit[t] = (mobileLimit[t] || 25) + 25; render()}
        function tblMobile(t) {
                    const c = T[t], allRows = S[t];
                    const entries = tableEntries(t);
                    const rows = entries.map(x => x.r);
                    const scannerButton = `<button class="mobile-scan-btn" onclick="openScanner('${t}')">📷 Scanner référence / code-barres</button>`;
                    const buttons = `<button onclick="addRow('${t}')">＋ Ajouter une ligne</button><button onclick="proper('${t}')">🔤 Nom propre</button>${t === 'triret' ? `<button onclick="genSyn()">▶ Générer synthèse</button><button onclick="$('#fTriImport').click()">⬆ Importer Excel (Tri / Ret)</button><button onclick="expTri()">⬇ Exporter Tri / Ret (.xlsx)</button>${scannerButton}` : ''}${t === 'rebut' ? `<button onclick="$('#fRebutImport').click()">⬆ Importer Excel (Rebut)</button>${canExportShared() ? `<button onclick="expRebut()">⬇ Exporter Rebut</button>` : ''}${scannerButton}` : ''}${t === 'mois' ? `<button onclick="$('#fMoisImport').click()">⬆ Importer Excel (Synthèse mensuelle)</button>${canExportShared() ? `<button onclick="expMois()">⬇ Exporter Synthèse mensuelle</button>` : ''}` : ''}<div class="m-select-tools">${mobileSelBar(t)}</div><button class="x" onclick="resetTab('${t}')">↺ Réinitialiser</button>`;
                    const limit = mobileLimit[t] || 25;
                    const more = rows.length > limit ? `<button class="m-more" onclick="mobileMore('${t}')">Afficher 25 de plus (${rows.length - limit} restantes)</button>` : '';
                    const items = rows.length ? rows.slice(0, limit).map((r,visibleIndex) => {
                        const i = entries[visibleIndex].i;
                        const L = c.ctl ? ctrl(r,0) : 0;
                        const scope = t === 'triret' || t === 'faux' ? 'session' : 'shared';
                        const fields = c.h.map((h,j) => {
                            const cls = (c.ctl && [2,4,6].includes(j) && L ? `l${L}` : '') + (j === 1 || j === 7 || j === 8 ? ' wide' : '') + (c.q.includes(j) ? ' qty-field' : '');
                            const html = cell(t,r,i,j).replace(/<input /, '<input inputmode="'+(c.q.includes(j)?'decimal':'text')+'" ') + shiftBadgeCell(t,j,r);
                            return `<div class="m-field ${cls}"><label>${esc(h)}</label>${html}</div>`;
                        }).join('');
                        return `<article class="m-record"><div class="m-record-head"><div class="m-record-title">${sl(t).on ? `<input type="checkbox" data-st="${t}" data-si="${i}"${sl(t).rows.has(i)?' checked':''}>` : ''}<span>Ligne ${i+1}</span>${r[0] ? `<span>· ${esc(r[0])}</span>` : ''}</div>${t === 'triret' ? '' : rowValidationButton(t, scope, i, r)}${canDeleteRows(t) && rowIsEditable(t, scope, r) ? `<button class="x m-record-delete" onclick="delRow('${t}',${i})">Supprimer</button>` : ''}</div><div class="m-fields">${fields}</div></article>`;
                    }).join('') : `<div class="m-empty">Aucune ligne pour le moment. Utilise « Ajouter une ligne » pour commencer.</div>`;
                    return `${mobilePageHeading(c.n, `${rows.length} ligne(s) affichée(s)${rows.length !== allRows.length ? ` sur ${allRows.length}` : ''}. Saisis une fin de référence ou une désignation pour ouvrir le référentiel.`)}${rowFilterMarkup(t)}<div class="m-toolbar"><details class="m-actions"><summary>Actions</summary><div class="m-actions-grid">${buttons}</div></details><div class="note">Les modifications sont enregistrées automatiquement sur cet appareil.</div></div><div class="m-record-list">${items}</div>${more}`;
                }
        
        function fauxViewMobile() {
                    const cards = S.faux.length ? S.faux.map((r,i) => {
                        const cands = Array.isArray(r[4]) ? r[4] : [];
                        const candBlock = cands.length
                            ? `<div style="grid-column:1/-1;margin-top:6px"><small>Candidats (choisir)</small><div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">${cands.map((c,ci) => `<button type="button" style="text-align:left;padding:8px 10px;border-radius:10px;border:1px solid var(--br,#ccc);background:${String(r[1])===String(c.ref)?'rgba(63,106,127,.12)':'transparent'}" onclick="applyFauxCandidate(${i},${ci})"><b>${esc(c.ref)}</b> · ${c.score} pts${c.des ? `<br><span class="note">${esc(String(c.des).slice(0,60))}</span>` : ''}</button>`).join('')}</div></div>`
                            : '';
                        return `<article class="m-faux-card"><div class="m-record-head"><div class="m-record-title">${sl('faux').on ? `<input type="checkbox" data-st="faux" data-si="${i}"${sl('faux').rows.has(i)?' checked':''}>` : ''}Référence à corriger #${i+1}</div>${rowValidationButton('faux', 'session', i, r)}${canDeleteRows('faux') && rowIsEditable('faux', 'session', r) ? `<button class="x m-record-delete" onclick="delRow('faux',${i})">Supprimer</button>` : ''}</div><div class="m-field"><label>Référence fausse</label><input value="${esc(r[0])}" data-fx="${i}" inputmode="text"${rowIsEditable('faux', 'session', r) ? '' : ' readonly'}></div><div class="m-faux-results"><div><small>Référence corrigée</small><b>${esc(r[1] || '—')}</b></div><div><small>Score · Niveau</small><b>${esc(r[3] || '—')}</b></div><div style="grid-column:1/-1"><small>Désignation</small><b>${esc(r[2] || '—')}</b></div>${candBlock}</div></article>`;
                    }).join('') : `<div class="m-empty">Aucune référence à corriger.</div>`;
                    return `${mobilePageHeading('Correcteur de Références','Moteur VBA : exact, ratio ≥ 70 %, score HAUTE / MOYENNE / FAIBLE.')}<div class="m-toolbar"><button onclick="S.faux.push(['','','','']);save();render()">＋ Ajouter une référence</button><button onclick="$('#fFauxImport').click()">⬆ Importer Excel</button><button onclick="expFaux()">⬇ Exporter Excel</button>${mobileSelBar('faux')}<button class="x" onclick="resetTab('faux')">↺ Réinitialiser</button></div><div class="m-filter-panel" style="margin-bottom:10px"><button style="width:100%" onclick="fix()">▶ Corriger les références</button><div class="note" style="margin-top:8px">HAUTE → auto. MOYENNE / FAIBLE → vérifier la proposition.</div></div><div class="m-record-list">${cards}</div>`;
                }
        
        function refViewMobile() {
                    return `${mobilePageHeading('Référentiel DATAS','références disponibles.')}<input type="search" id="rq" value="${esc(window.horizonReferenceQuery?.() || '')}" class="m-search" placeholder="Rechercher référence ou désignation…"><div class="m-toolbar"><button class="x" onclick="resetTab('ref')">↺ Restaurer le référentiel</button></div><div id="refCards"></div>`;
                }
        
        async function renderMobileRefList() {
                    const q = ($('#rq').value || '').toLowerCase(); refShown = [];
                    const allRefs = await refApiList(0, 20000); S.datas = allRefs;
                    for (let i=0;i<allRefs.length && refShown.length<200;i++) {const d=allRefs[i]; if(!q || (d[0]+' '+d[1]).toLowerCase().includes(q)) refShown.push(i)}
                    const host = $('#refCards'); if (!host) return;
                    host.innerHTML = refShown.length ? refShown.map(i => {const d=allRefs[i]; return `<article class="m-ref-card"><div class="m-ref-main">${sl('ref').on?`<input type="checkbox" data-st="ref" data-si="${i}"${sl('ref').rows.has(i)?' checked':''}>`:''}<span>${esc(d[0])}</span>${rowValidationButton('datas', 'shared', i, d)}</div><div class="m-ref-desc">${esc(d[1])}</div><div class="m-ref-type">${esc(d[2])}</div></article>`}).join('') : `<div class="m-empty">Aucun résultat.</div>`;
                }

/* ---- Scanner universel PC + mobile : aperçu, validation, code-barres et flash ---- */
        let scannerStream = null, scannerTargetKind = null, scannerDetector = null;
        let scannerFrame = 0, scannerBusy = false, scannerTorchOn = false;
        let scannerZXingControls = null, scannerOcrWorker = null, scannerLastValue = '', scannerLastAt = 0;
        let scannerPendingRaw = '', scannerPendingSource = '', scannerPendingRef = '';
        function scannerStatus(message, bad=false) {
            const el = $('#scannerStatus'); if (!el) return;
            el.textContent = message; el.classList.toggle('bad', !!bad);
        }
        function loadExternalScript(src, test) {
            return new Promise((resolve,reject) => {
                if (test()) return resolve();
                const existing = [...document.scripts].find(s => s.src === src);
                if (existing) {existing.addEventListener('load',resolve,{once:true}); existing.addEventListener('error',reject,{once:true}); return;}
                const script = document.createElement('script'); script.src=src; script.async=true;
                script.onload=resolve; script.onerror=()=>reject(new Error('Chargement impossible : '+src));
                document.head.appendChild(script);
            });
        }
        async function matchKnownReference(raw) {
            const text = String(raw || '').toUpperCase();
            const compact = text.replace(/[^A-Z0-9]/g,'');
            if (compact.length === 10) {try {const r = await refApiLookup(compact); if (r.length) return compact;} catch {}}
            const tokens = text.match(/[A-Z0-9]{8,12}/g) || [];
            for (const token of tokens) {try {const r = await refApiLookup(token); if (r.length) return token;} catch {}}
            const split = text.match(/[A-Z0-9]{3,8}[\s-]+[A-Z0-9]{2,7}/g) || [];
            for (const part of split) {const token = part.replace(/[^A-Z0-9]/g,''); try {const r = await refApiLookup(token); if (r.length) return token;} catch {}}
            return null;
        }
        async function proposeScannedText(raw, source='code-barres') {
            if (scannerPendingRaw) return false;
            const value = String(raw ?? '').trim();
            if (!value) {scannerStatus('Aucun texte lisible. Essaie de cadrer à nouveau.', true); return false;}
            scannerPendingRaw = value;
            scannerPendingSource = source;
            scannerPendingRef = await matchKnownReference(value) || '';
            const entry = scannerPendingRef ? (await refApiLookup(scannerPendingRef)) || null : null;
            const preview = $('#scannerPreview');
            if (preview) preview.hidden = false;
            $('#scannerRawText').textContent = value.slice(0, 500);
            const isLogi = String(scannerTargetKind).startsWith('logi:');
            $('#scannerMatchInfo').textContent = entry && entry.length
                ? `Référence DATAS trouvée : ${entry[0][0]} — ${entry[0][1]}`
                : (isLogi ? 'Texte détecté. Il sera proposé à l’ajout dans le box ouvert.' : 'Aucune correspondance exacte dans DATAS. Refuse et relance le scan, ou vérifie le cadrage.');
            const canAccept = !!(entry && entry.length) || isLogi;
            $('#scannerAccept').disabled = !canAccept;
            scannerStatus('Lecture en pause : accepte le texte ou refuse-le pour scanner à nouveau.', !canAccept);
            return true;
        }
        async function acceptScannedText() {
            if (!scannerPendingRaw) return;
            const raw = scannerPendingRaw, source = scannerPendingSource;
            const accepted = await addScannedReference(raw, source);
            if (!accepted) return;
            if (source === 'code-barres') {scannerLastValue = scannerPendingRef || raw; scannerLastAt = Date.now();}
            scannerPendingRaw = ''; scannerPendingSource = ''; scannerPendingRef = '';
            const preview = $('#scannerPreview'); if (preview) preview.hidden = true;
            $('#scannerManual').value = '';
            scannerStatus('Référence ajoutée. Présente la suivante ou ferme le scanner.');
        }
        function rejectScannedText() {
            if (scannerPendingRaw && scannerPendingSource === 'code-barres') {
                scannerLastValue = scannerPendingRef || scannerPendingRaw;
                scannerLastAt = Date.now();
            }
            scannerPendingRaw = ''; scannerPendingSource = ''; scannerPendingRef = '';
            const preview = $('#scannerPreview'); if (preview) preview.hidden = true;
            $('#scannerRawText').textContent = '';
            scannerStatus('Texte refusé. Présente un autre code ou texte à scanner.');
        }
        async function addScannedReference(raw, source='caméra') {
            const isLogi = String(scannerTargetKind).indexOf('logi:') === 0;
            let ref = await matchKnownReference(raw);
            if (!ref && isLogi) {
                const cleaned = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                const token = cleaned.match(/[A-Z0-9]{4,20}/);
                if (token) ref = token[0];
            }
            if (!ref) {scannerStatus('Aucune référence reconnue. Vérifie le cadrage ou saisis-la à la main.', true); return false;}
            if (source === 'code-barres') {scannerLastValue=ref; scannerLastAt=Date.now();}
            const entry = ref ? (await refApiLookup(ref)) || [] : [];
            if (isLogi) {
                const locId = scannerTargetKind.slice(5);
                const rows = logiActiveStock(locId);
                if (!rows) {scannerStatus('Ouvrez un box avant de scanner une référence.', true); return false;}
                let row = rows.find(r => String(r[0]).trim().toUpperCase() === ref && (LOGI_ETATS.includes(r[3]) ? r[3] : 'Conforme') === 'Conforme');
                if (!row) row = rows.find(r => String(r[0]).trim().toUpperCase() === ref);
                if (row) {
                    if (!rowIsEditable('logi', locId, row)) {scannerStatus('Cette ligne est validée et verrouillée.', true); return false;}
                    row[2] = num(row[2]) + 1; row[5] = today(); row[6] = timeStr();
                } else {
                    row = Array(LOGI_COLS.length).fill('');
                    row[0] = entry[0] ? entry[0][0] : ref; row[1] = entry[0] ? entry[0][1] : '';
                    row[2] = 1; row[3] = 'Conforme'; row[5] = today(); row[6] = timeStr();
                    rows.unshift(row);
                }
                const found = logiFindBox(logiContext.boxId);
                save(); if (tab !== 'logi:' + locId) tab = 'logi:' + locId; logiView[locId] = 'box'; render();
                scannerStatus(`✓ ${row[0]} — ${row[1] || 'référence'} · quantité ${num(row[2])} dans ${logiAddress(found) || 'le box'}. Continue le scan.`);
                return true;
            }
            if (!entry.length || !scannerTargetKind) {scannerStatus('Référence non disponible dans le référentiel.', true); return false;}
            const kind = scannerTargetKind, row = Array(T[kind].h.length).fill('');
            row[0]=entry[0][0]; row[1]=entry[0][1] || '';
            if (T[kind].dt !== undefined) row[T[kind].dt]=nowStr();
            S[kind].push(row); save(); render();
            scannerStatus(`✓ ${entry[0][0]} — ${entry[0][1]} ajouté(e) à ${T[kind].n}. Continue le scan.`);
            return true;
        }
        async function startNativeBarcodeDetection(video) {
            try {
                const supported = BarcodeDetector.getSupportedFormats ? await BarcodeDetector.getSupportedFormats() : [];
                const wanted = ['code_128','code_39','code_93','ean_13','ean_8','upc_a','upc_e','itf','qr_code','data_matrix','codabar'];
                const formats = wanted.filter(x => supported.includes(x));
                scannerDetector = formats.length ? new BarcodeDetector({formats}) : new BarcodeDetector();
                const loop = async () => {
                    if (!scannerStream || !$('#scannerDlg')?.open) return;
                    if (!scannerBusy && scannerDetector && video.readyState >= 2) {
                        scannerBusy=true;
                        try {
                            const codes=await scannerDetector.detect(video);
                            if (codes?.length) {
                                const raw = String(codes[0].rawValue || '').trim();
                                 const ref = await matchKnownReference(raw) || raw;
                                if (!scannerPendingRaw && ref && ref !== scannerLastValue) await proposeScannedText(raw, 'code-barres');
                                else if (ref && ref === scannerLastValue) scannerLastAt = Date.now();
                            } else if (scannerLastValue && Date.now()-scannerLastAt>1200) scannerLastValue='';
                        } catch(e) { /* frame momentanément illisible */ }
                        scannerBusy=false;
                    }
                    scannerFrame=requestAnimationFrame(loop);
                };
                scannerFrame=requestAnimationFrame(loop);
                scannerStatus('Caméra active. Présente un code-barres devant l’objectif ou utilise « Lire référence » pour un texte imprimé.');
            } catch (error) {scannerStatus('Lecture code-barres indisponible sur ce navigateur. La lecture OCR reste disponible.', true);}
        }
        async function startZXingFallback(video) {
            try {
                await loadExternalScript('https://unpkg.com/@zxing/browser@0.1.5',()=>!!window.ZXingBrowser?.BrowserMultiFormatReader);
                if (!window.ZXingBrowser?.BrowserMultiFormatReader) throw new Error('Décodeur non disponible');
                const reader = new ZXingBrowser.BrowserMultiFormatReader();
                scannerZXingControls = await reader.decodeFromVideoElement(video, async result => {
                    if (result && !scannerPendingRaw) {
                        const raw = result.getText();
                        const key = await matchKnownReference(raw) || String(raw).trim();
                        if (key !== scannerLastValue || Date.now() - scannerLastAt > 1800) await proposeScannedText(raw, 'code-barres');
                    }
                });
                scannerStatus('Lecteur code-barres actif. Présente le code devant l’objectif.');
            } catch (error) {scannerStatus('Détection code-barres non prise en charge ici. Essaie la lecture de référence ou un navigateur récent.', true);}
        }
        async function openScanner(kind) {
            const isLogi = String(kind).indexOf('logi:') === 0;
            if (!isLogi && !['triret','rebut'].includes(kind)) return;
            if (isLogi && !logiActiveStock(kind.slice(5))) return alert('Ouvrez un box avant de scanner une référence.');
            scannerTargetKind=kind; scannerLastValue=''; scannerLastAt=0;
            scannerPendingRaw=''; scannerPendingSource=''; scannerPendingRef='';
            const dlg=$('#scannerDlg'); if (!dlg) return;
            $('#scannerPreview').hidden = true; $('#scannerManual').value = '';
            const where = isLogi ? (logiAddress(logiFindBox(logiContext.boxId)) || (logiLoc(kind.slice(5)) || {}).name || 'box') : '';
            $('#scannerTargetLabel').textContent = isLogi ? 'Ajout dans ' + where : kind === 'triret' ? 'Ajout dans Tri / Retouche' : 'Ajout dans Rebut';
            scannerStatus('Demande d’accès à la caméra…');
            if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
                dlg.showModal(); scannerStatus('La caméra exige une adresse HTTPS (ou localhost) et un navigateur autorisé.',true); return;
            }
            dlg.showModal();
            try {
                scannerStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
                const video=$('#scannerVideo'); video.srcObject=scannerStream; await video.play();
                const track=scannerStream.getVideoTracks()[0], caps=track.getCapabilities ? track.getCapabilities() : {};
                const torch=$('#scannerTorch'); torch.disabled=!caps.torch; torch.textContent=caps.torch?'🔦 Allumer la torche':'🔦 Torche indisponible';
                scannerTorchOn=false;
                if ('BarcodeDetector' in window) await startNativeBarcodeDetection(video);
                else await startZXingFallback(video);
            } catch(error) {
                scannerStatus(error.name === 'NotAllowedError' ? 'Accès caméra refusé. Autorise la caméra dans les paramètres du navigateur.' : 'Impossible d’ouvrir la caméra : '+(error.message||error),true);
            }
        }
        async function toggleScannerTorch() {
            const track=scannerStream?.getVideoTracks?.()[0]; if (!track) return;
            try {
                const caps=track.getCapabilities ? track.getCapabilities() : {};
                if (!caps.torch) return scannerStatus('La torche n’est pas prise en charge par cet appareil.',true);
                scannerTorchOn=!scannerTorchOn;
                await track.applyConstraints({advanced:[{torch:scannerTorchOn}]});
                $('#scannerTorch').textContent=scannerTorchOn?'🔦 Éteindre la torche':'🔦 Allumer la torche';
            } catch(error) {scannerTorchOn=false; scannerStatus('Impossible de commander la torche sur cet appareil.',true);}
        }
        async function readReferenceOCR() {
            const video=$('#scannerVideo'); if (!scannerStream || !video.videoWidth) return scannerStatus('La caméra n’est pas prête.',true);
            const button=$('#scannerOcr'); button.disabled=true; scannerStatus('Lecture du texte en cours… (premier chargement parfois plus long)');
            try {
                await loadExternalScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',()=>!!window.Tesseract);
                if (!scannerOcrWorker) scannerOcrWorker=await Tesseract.createWorker('eng');
                const canvas=$('#scannerCanvas'), maxW=1280, scale=Math.min(1,maxW/video.videoWidth);
                canvas.width=Math.round(video.videoWidth*scale); canvas.height=Math.round(video.videoHeight*scale);
                const ctx=canvas.getContext('2d',{willReadFrequently:true}); ctx.drawImage(video,0,0,canvas.width,canvas.height);
                const result=await scannerOcrWorker.recognize(canvas);
                const text=result?.data?.text || '';
                proposeScannedText(text, 'OCR');
            } catch(error) {scannerStatus('Lecture OCR impossible. Vérifie la connexion Internet puis réessaie. '+(error.message||''),true);}
            finally {button.disabled=false;}
        }
        function submitManualScan() {
            const value=$('#scannerManual').value.trim();
            if (value) proposeScannedText(value, 'saisie');
        }
        function stopScanner() {
            if (scannerFrame) cancelAnimationFrame(scannerFrame); scannerFrame=0;
            try {scannerZXingControls?.stop?.();} catch(e) {}
            scannerZXingControls=null; scannerDetector=null; scannerBusy=false;
            scannerPendingRaw=''; scannerPendingSource=''; scannerPendingRef='';
            if (scannerStream) scannerStream.getTracks().forEach(track=>track.stop());
            scannerStream=null; scannerTorchOn=false;
            const video=$('#scannerVideo'); if (video) video.srcObject=null;
        }
        function closeScanner() {const dlg=$('#scannerDlg'); if (dlg?.open) dlg.close(); else stopScanner();}
        document.addEventListener('DOMContentLoaded',()=>{const dlg=$('#scannerDlg'); if(dlg) dlg.addEventListener('close',stopScanner);});