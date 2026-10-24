        // Compteur indicatif de longueur pour Problème et Solution.
        // Pourquoi indicatif et non bloquant : la limite de 1500 est un plafond
        // d'affichage (voir PROSE_LIMIT dans project-flow.js), pas une limite de
        // saisie. Le compteur oriente l'écriture sans jamais empêcher de publier,
        // et il est le seul endroit où l'auteur voit la contrainte au moment où
        // il rédige. La mesure est faite sur 134 projets : médiane 422 caractères
        // pour le problème, 353 pour la solution, donc 93 % des fiches passent
        // déjà sous la limite.
        var CP_PROSE_LIMIT = 1500;

        function cpUpdateCounter(champ) {
            var boite = document.getElementById('cp-count-' + champ.id);
            if (!boite) return;
            var n = (champ.value || '').length;
            var affiche = n.toLocaleString(getLocale());
            if (n > CP_PROSE_LIMIT) {
                boite.textContent = t('wizard.chars-over', {
                    n: affiche, limit: CP_PROSE_LIMIT.toLocaleString(getLocale())
                });
                boite.classList.add('cp-counter-over');
            } else {
                boite.textContent = t('wizard.chars', {n: affiche});
                boite.classList.remove('cp-counter-over');
            }
        }

        function cpRefreshCounters() {
            ['proj-description', 'proj-solution'].forEach(function (id) {
                var champ = document.getElementById(id);
                if (champ) cpUpdateCounter(champ);
            });
        }

        // Delegation sur document : le wizard est rendu dans un HTML statique,
        // donc l'ecouteur peut etre pose une seule fois au chargement du script.
        document.addEventListener('input', function (e) {
            var c = e.target;
            if (c && (c.id === 'proj-description' || c.id === 'proj-solution')) cpUpdateCounter(c);
        });

        function cpGoToActionStep(step, actionIdx) {
            // Allow editing existing actions in edit mode
            cpActiveLine = 'action';
            cpEditingActionIdx = actionIdx;
            // Can only go back or to current filled step
            const maxStep = getActionFilledStep(actionIdx);
            if (step > maxStep) step = maxStep;
            cpActionStep = step;
            cpRenderCurrentView();
        }

        function cpRenderCurrentView() {
            // Hide all project steps
            for (let i = 1; i <= PROJECT_STEPS; i++) {
                const el = document.getElementById('proj-step-' + i);
                if (el) el.classList.toggle('active', cpActiveLine === 'project' && i === cpProjectStep);
            }

            // Hide all action step containers, show the active one
            const actionContainer = document.getElementById('action-steps-container');
            if (cpActiveLine === 'action' && cpEditingActionIdx >= 0) {
                document.getElementById('project-steps').style.display = 'none';
                actionContainer.style.display = 'block';
                renderActionEditForm(cpEditingActionIdx);
            } else {
                document.getElementById('project-steps').style.display = (window._cpEditingProjectId && !window._cpEditShowForm) ? 'none' : 'block';
                actionContainer.style.display = 'none';
                actionContainer.innerHTML = '';
            }

            buildMetroLines();
            cpUpdateNav();
            // Le compteur doit refleter les valeurs deja saisies (ouverture en
            // modification, retour arriere sur une etape), pas seulement la frappe.
            cpRefreshCounters();
            // Adapt step 2 based on scope
            var step2 = document.getElementById('proj-step-2');
            if (step2 && cpProjectStep === 2 && cpActiveLine === 'project') {
                var locInput = document.getElementById('proj-location');
                var countriesPanel = document.getElementById('cp-countries-panel');
                var titleEl = document.getElementById('proj-step2-title');
                var hintEl = document.getElementById('proj-step2-hint');
                if (window._cpScope === 'international') {
                    // Show country selector, hide free text input
                    if (locInput) locInput.style.display = 'none';
                    if (countriesPanel) {
                        countriesPanel.style.display = 'block';
                        // Build country grid if empty
                        var grid = document.getElementById('cp-country-grid');
                        if (grid && grid.children.length === 0) {
                            var sel = window._cpSelectedCountries || [];
                            _cpCountries.forEach(function(c) {
                                var btn = document.createElement('div');
                                btn.className = 'cp-country-tag metro-scope-btn' + (sel.includes(c[0]) ? ' selected' : '');
                                btn.textContent = nomPays(c[0], c[1]);
                                btn.dataset.code = c[0];
                                btn.dataset.name = c[1];
                                btn.style.cssText = 'padding:0.4rem 0.8rem;font-size:0.85rem;cursor:pointer;min-width:auto';
                                btn.onclick = function() { cpToggleCountry(c[0], this); };
                                grid.appendChild(btn);
                            });
                        }
                        // Update counter
                        var counter = document.getElementById('cp-country-counter');
                        if (counter) {
                            var n = (window._cpSelectedCountries || []).length;
                            counter.textContent = t(n > 1 ? 'metro.countries-selected-plural' : 'metro.countries-selected', { n: n });
                        }
                    }
                    if (titleEl) { titleEl.textContent = t('metro.step2-title-intl') || 'Quels pays ?'; titleEl.removeAttribute('data-i18n'); }
                    if (hintEl) { hintEl.textContent = t('metro.step2-hint-intl') || 'Sélectionnez un ou plusieurs pays concernés.'; hintEl.removeAttribute('data-i18n'); }
                } else {
                    // Normal text input
                    if (locInput) locInput.style.display = '';
                    if (countriesPanel) countriesPanel.style.display = 'none';
                    if (titleEl) { titleEl.textContent = t('metro.step2-title') || 'Où exactement ?'; titleEl.setAttribute('data-i18n', 'metro.step2-title'); }
                    if (hintEl) { hintEl.textContent = t('metro.step2-hint') || 'Précisez la ville, le quartier ou la région concernée.'; hintEl.setAttribute('data-i18n', 'metro.step2-hint'); }
                }
            }
            cpUpdateTranslationFields();
            setTimeout(initAutocompleteOnInputs, 50);
        }

        function renderActionEditForm(idx) {
            const a = cpActionLines[idx] || {};
            const color = ACTION_COLORS[idx % ACTION_COLORS.length];
            const label = getActionLabels()[idx] || `Action ${idx + 1}`;
            const container = document.getElementById('action-steps-container');
            const isFirstAction = (idx === 0);
            const hasAddr = a.actionLocation === 'public';
            const off = hasAddr ? 2 : 1; // offset for steps after location

            function actTag() {
                const rawTitle = a.title || label;
                let h = `<div class="metro-actions-header"><div class="metro-line-tag" style="background:${color}">${escapeHtml(rawTitle)}</div>`;
                h += `<button type="button" class="metro-remove-action" onclick="cpRemoveActionLine(${idx})" title="${t('project.delete-action') || 'Supprimer'}">\u2715 ${t('project.delete-action') || 'Supprimer'}</button></div>`;
                return h;
            }
            function wrap(stepNum, title, hint, body) {
                return `<div class="metro-step${cpActionStep === stepNum ? ' active' : ''}" id="action-step-${stepNum}">${actTag()}<div class="metro-step-title">${title}</div><div class="metro-step-hint">${hint}</div>${body}</div>`;
            }

            const daysUnit = t('metro.duration-days') || 'jours';
            const weeksUnit = t('metro.duration-weeks') || 'semaines';

            let html = '';
            // Step 1: Title
            html += wrap(1, t('metro.act-q1-title') || "Titre de l'action", t('metro.act-q1-hint') || "Un nom court et clair.",
                `<input type="text" id="act-edit-title" class="metro-input" value="${escapeHtml(a.title || '')}" oninput="cpUpdateActionField(${idx}, 'title', this.value)" placeholder="Ex: Offrir un repas">`);

            // Step 2: Location
            const locSel = a.actionLocation || '';
            // « Qui peut la faire ? » — defaut calcule tant que la personne n'a pas
            // repondu : humains seulement pour les boycotts, signatures, votes,
            // presences physiques et precommandes (cf. cpPolitiqueParDefaut).
            if (!cpActionLines[idx].agentPolicy || !cpActionLines[idx]._polTouche) {
                cpActionLines[idx].agentPolicy = cpPolitiqueParDefaut(a);
            }
            const polSel = cpActionLines[idx].agentPolicy;
            html += wrap(2, t('metro.act-location-title') || "Où se réalise cette action ?", t('metro.act-location-hint') || "Précisez le lieu de réalisation.",
                `<div class="metro-scope-grid" style="grid-template-columns:1fr">
                    <div class="metro-scope-btn${locSel==='online'?' selected':''}" onclick="cpSetActionLocation(${idx},'online',this)" style="text-align:left;padding:0.8rem 1rem"><b>${t('metro.loc-online')||'En ligne'}</b> \u2014 ${t('metro.loc-online-desc')||'action virtuelle, pas de lieu physique'}</div>
                    <div class="metro-scope-btn${locSel==='public'?' selected':''}" onclick="cpSetActionLocation(${idx},'public',this)" style="text-align:left;padding:0.8rem 1rem"><b>${t('metro.loc-public')||'Dans un lieu public'}</b> \u2014 ${t('metro.loc-public-desc')||'espace commun, parc, salle, etc.'}</div>
                    <div class="metro-scope-btn${locSel==='home'?' selected':''}" onclick="cpSetActionLocation(${idx},'home',this)" style="text-align:left;padding:0.8rem 1rem"><b>${t('metro.loc-home')||'Chez soi'}</b> \u2014 ${t('metro.loc-home-desc')||'au domicile du participant'}</div>
                </div>
                <div style="margin-top:1rem;border-top:1px solid #eee;padding-top:0.8rem">
                    <b style="font-size:0.9rem">${t('metro.act-agent-title')||'Qui peut faire cette action ?'}</b>
                    <div style="font-size:0.76rem;color:var(--gray);margin:0.2rem 0 0.5rem">${t('metro.act-agent-hint')||'Un agent ne compte que si l\'action l\'accepte, et seulement avec un livrable.'}</div>
                    <div class="metro-scope-grid" style="grid-template-columns:1fr">
                        <div class="metro-scope-btn${polSel==='humains_seulement'?' selected':''}" onclick="cpSetActionPolicy(${idx},'humains_seulement')" style="text-align:left;padding:0.7rem 1rem"><b>${t('metro.agent-humains')||'Humains seulement'}</b> \u2014 ${t('metro.agent-humains-desc')||'seules les personnes comptent'}</div>
                        <div class="metro-scope-btn${polSel==='agents_acceptes'?' selected':''}" onclick="cpSetActionPolicy(${idx},'agents_acceptes')" style="text-align:left;padding:0.7rem 1rem"><b>${t('metro.agent-acceptes')||'Humains et agents'}</b> \u2014 ${t('metro.agent-acceptes-desc')||'les agents comptent s\'ils fournissent un livrable'}</div>
                        <div class="metro-scope-btn${polSel==='agents_seulement'?' selected':''}" onclick="cpSetActionPolicy(${idx},'agents_seulement')" style="text-align:left;padding:0.7rem 1rem"><b>${t('metro.agent-agents')||'Agents seulement'}</b> \u2014 ${t('metro.agent-agents-desc')||'taches techniques, sans personne'}</div>
                    </div>
                </div>`);

            // Step 3: Address (only if public)
            if (hasAddr) {
                html += wrap(3, t('metro.act-address-title') || "Adresse du lieu", t('metro.act-address-hint') || "Où exactement se déroulera l'action ?",
                    `<input type="text" id="act-edit-address" class="metro-input" value="${escapeHtml(a.actionAddress || '')}" oninput="cpUpdateActionField(${idx}, 'actionAddress', this.value)" placeholder="${t('metro.ph-address')||'Ex: Parc Lafontaine, Montréal'}">`);
            }

            // Step 2+off: Description
            html += wrap(2+off, t('metro.act-q2-title') || "Description", t('metro.act-q2-hint') || "Ce qu'il faut faire concrètement.",
                `<textarea id="act-edit-desc" class="metro-input" oninput="cpUpdateActionField(${idx}, 'desc', this.value)" placeholder="' + t('aw.describe-action') + '">${escapeHtml(a.desc || '')}</textarea>`);
            // Action inline translations (only for mondial/international scope)
            if (window._cpScope === 'mondiale' || window._cpScope === 'international') {
                if (!cpActionLines[idx].translations) cpActionLines[idx].translations = {};
                var actTransHtml = '<div class="cp-trans-inline visible" style="display:block"><h4>Traductions</h4>';
                // Les 8 langues de la plateforme. Sans les quatre dernieres, une
                // action de portee mondiale ne pouvait pas etre traduite en
                // allemand, russe, chinois ou arabe.
                var actLangs = [{code:'en',label:'English'},{code:'es',label:'Espa\u00f1ol'},{code:'it',label:'Italiano'},{code:'hi',label:'\u0939\u093f\u0928\u094d\u0926\u0940'},{code:'de',label:'Deutsch'},{code:'ru',label:'\u0420\u0443\u0441\u0441\u043a\u0438\u0439'},{code:'zh',label:'\u4e2d\u6587'},{code:'ar',label:'\u0627\u0644\u0639\u0631\u0628\u064a\u0629'}];
                actLangs.forEach(function(lng) {
                    if (!cpActionLines[idx].translations[lng.code]) cpActionLines[idx].translations[lng.code] = {title:'', contains:''};
                    var at = cpActionLines[idx].translations[lng.code];
                    actTransHtml += '<div class="cp-trans-field-wrap"><label>' + lng.label + ' - Titre</label><input type="text" id="trans-' + lng.code + '-act-title-' + idx + '" class="metro-input" value="' + escapeHtml(at.title || '') + '" oninput="cpUpdateActionTranslation(' + idx + ',\'' + lng.code + '\',\'title\',this.value)" placeholder="Titre en ' + lng.label + '">';
                    actTransHtml += '<div class="cp-trans-field-wrap"><label>' + lng.label + ' - Description</label><textarea id="trans-' + lng.code + '-act-desc-' + idx + '" class="metro-input" oninput="cpUpdateActionTranslation(' + idx + ',\'' + lng.code + '\',\'contains\',this.value)" placeholder="Description en ' + lng.label + '...">' + escapeHtml(at.contains || '') + '</textarea></div>';
                });
                actTransHtml += '</div>';
                html += actTransHtml;
            }
            // Step 3+off: seuil. Le libelle suit l'unite choisie : une action
            // vendue « par douzaine » ou « par arbre » n'attend pas des personnes
            // mais des unites (le seuil est alors SUM(quantity)).
            const _seuilEnUnites = !!(a.engagementUnit && a.engagementUnit.trim());
            html += wrap(3+off, _seuilEnUnites ? (t('metro.act-q3-title-unite') || "Unités nécessaires") : (t('metro.act-q3-title') || "Personnes nécessaires"), _seuilEnUnites ? (t('metro.act-q3-hint-unite') || "Combien d'unités pour que cette action soit effective ?") : (t('metro.act-q3-hint') || "Combien de personnes pour que cette action soit effective ?"),
                `<input type="number" id="act-edit-people" class="metro-input" value="${a.peopleNeeded || ''}" min="1" oninput="cpUpdateActionField(${idx}, 'peopleNeeded', parseInt(this.value) || 0)" placeholder="Ex: 12">`);
            // Step 4+off: Deadline
            html += wrap(4+off, t('metro.act-q4-title') || "Délai après le lancement", t('metro.act-q4-hint') || "Combien de temps après le lancement du projet pour s'en occuper ?",
                `<div class="metro-duration-grid">
                    <input type="number" id="act-deadline-value" class="metro-input" value="${a.deadlineValue || ''}" min="1" oninput="cpUpdateActionField(${idx}, 'deadlineValue', parseInt(this.value) || 0)" placeholder="Ex: 7">
                    <select id="act-deadline-unit" onchange="cpUpdateActionField(${idx}, 'deadlineUnit', this.value)">
                        <option value="" ${!a.deadlineUnit?'selected':''}>...</option>
                        <option value="days" ${a.deadlineUnit==='days'?'selected':''}>${daysUnit}</option>
                        <option value="weeks" ${a.deadlineUnit==='weeks'?'selected':''}>${weeksUnit}</option>
                    </select>
                </div>`);
            // Step 5+off: Work duration
            html += wrap(5+off, t('metro.act-q5-title') || "Temps de réalisation", t('metro.act-q5-hint') || "Combien de temps de travail effectif cette action nécessite ?",
                `<div class="metro-duration-grid">
                    <input type="number" id="act-duration-value" class="metro-input" value="${a.workDurationValue || ''}" min="1" oninput="cpUpdateActionField(${idx}, 'workDurationValue', parseInt(this.value) || 0)" placeholder="Ex: 3">
                    <select id="act-duration-unit" onchange="cpUpdateActionField(${idx}, 'workDurationUnit', this.value)">
                        <option value="" ${!a.workDurationUnit?'selected':''}>...</option>
                        <option value="days" ${a.workDurationUnit==='days'?'selected':''}>${daysUnit}</option>
                        <option value="weeks" ${a.workDurationUnit==='weeks'?'selected':''}>${weeksUnit}</option>
                    </select>
                </div>`);
            // Step 6+off: Type
            const typeSel = a.actionType || '';
            html += wrap(6+off, t('metro.act-q6-title') || "Quelle fréquence ?", t('metro.act-q6-hint') || "Choisissez le type d'action.",
                `<div class="metro-scope-grid" style="grid-template-columns:1fr">
                    <div class="metro-scope-btn${typeSel==='one-time'?' selected':''}" onclick="cpSetActionType(${idx},'one-time')" style="text-align:left;padding:0.8rem 1rem"><b>${t('metro.type-once')||'Une fois'}</b> \u2014 période définie</div>
                    <div class="metro-scope-btn${typeSel==='repeated'?' selected':''}" onclick="cpSetActionType(${idx},'repeated')" style="text-align:left;padding:0.8rem 1rem"><b>${t('metro.type-repeated')||'Répétée'}</b> \u2014 se répète certains jours</div>
                    <div class="metro-scope-btn${typeSel==='ongoing'?' selected':''}" onclick="cpSetActionType(${idx},'ongoing')" style="text-align:left;padding:0.8rem 1rem"><b>${t('metro.type-ongoing')||'Continue'}</b> \u2014 permanente, sans date de fin</div>
                </div>`);
            // Step 7+off: Dates (one-time or repeated)
            if (typeSel === 'one-time' || typeSel === 'repeated') {
                html += wrap(7+off, t('metro.act-q7-title') || "Dates", t('metro.act-q7-hint') || "Période de l'action.",
                    `<div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
                        <div><label style="font-size:0.82rem;color:var(--gray);display:block;margin-bottom:0.3rem">${t('create-project.label-start')||'Début'}</label><input type="date" id="act-start" class="metro-input" value="${a.start||''}" onchange="cpUpdateActionField(${idx},'start',this.value)"></div>
                        <div><label style="font-size:0.82rem;color:var(--gray);display:block;margin-bottom:0.3rem">${t('create-project.label-end')||'Fin'}</label><input type="date" id="act-end" class="metro-input" value="${a.end||''}" onchange="cpUpdateActionField(${idx},'end',this.value)"></div>
                    </div>`);
            }
            // Step 8+off: Days (repeated only)
            if (typeSel === 'repeated') {
                const days = (a.actionDays||'').split(',').filter(Boolean);
                const dn = [t('day.mon')||'Lun',t('day.tue')||'Mar',t('day.wed')||'Mer',t('day.thu')||'Jeu',t('day.fri')||'Ven',t('day.sat')||'Sam',t('day.sun')||'Dim'];
                const dv = ['mon','tue','wed','thu','fri','sat','sun'];
                let dh = '<div style="display:flex;flex-wrap:wrap;gap:0.5rem">';
                dv.forEach((d,i)=>{dh+=`<div class="metro-scope-btn ${days.includes(d)?'selected':''}" onclick="cpToggleActionDay(${idx},'${d}',this)" style="min-width:60px;text-align:center;padding:0.5rem">${dn[i]}</div>`;});
                dh+='</div>';
                html += wrap(8+off, t('metro.act-q8-title')||"Quels jours ?", t('metro.act-q8-hint')||"Sélectionnez les jours.", dh);
            }
            // Avant seuil + Dépendance
            const b4Step = typeSel==='one-time'?(8+off):(typeSel==='repeated'?(9+off):(7+off));
            const depStep = b4Step+1;
            if (typeSel) {
                html += wrap(b4Step, t('metro.act-b4-title')||"Avant le seuil ?", t('metro.act-b4-hint')||"Les participants peuvent-ils agir avant le seuil ?",
                    `<div style="display:flex;gap:0.8rem">
                        <div class="metro-scope-btn${a.actB4Threshold==='0'?' selected':''}" onclick="cpSetActB4(${idx},'0',this)" style="flex:1;text-align:center">${t('metro.b4-no')||'Non \u2014 attendre le seuil'}</div>
                        <div class="metro-scope-btn${a.actB4Threshold==='1'?' selected':''}" onclick="cpSetActB4(${idx},'1',this)" style="flex:1;text-align:center">${t('metro.b4-yes')||'Oui \u2014 immédiat'}</div>
                    </div>`);
                if (!isFirstAction) {
                    let depCheckboxes = '';
                    if (a.actionDependance === '1') {
                        depCheckboxes = '<div style="margin-top:0.8rem;padding:0.8rem;background:var(--warm-2,#f5f5f0);border-radius:8px">';
                        depCheckboxes += '<div style="font-size:0.82rem;color:var(--gray);margin-bottom:0.5rem">' + (t('metro.dep-select-hint') || 'Choisissez de quelle(s) action(s) elle d\u00e9pend') + '</div>';
                        const depIds = a.actionDependanceIds || [];
                        for (let di = 0; di < cpActionLines.length; di++) {
                            if (di === idx) continue;
                            const otherTitle = cpActionLines[di].title || (t('action.word') + ' ' + (di + 1));
                            const checked = depIds.includes(String(di)) ? 'checked' : '';
                            depCheckboxes += '<label style="display:flex;align-items:center;gap:0.5rem;padding:0.4rem 0;cursor:pointer;font-size:0.9rem">';
                            depCheckboxes += '<input type="checkbox" ' + checked + ' onchange="cpToggleDepAction(' + idx + ',' + di + ',this)" style="width:18px;height:18px;accent-color:var(--gold)">';
                            depCheckboxes += '<span>' + escapeHtml(otherTitle) + '</span></label>';
                        }
                        depCheckboxes += '</div>';
                    }
                    html += wrap(depStep, t('metro.act-dep-title')||"D\u00e9pend d'autres actions ?", t('metro.act-dep-hint')||"Si oui, elle ne d\u00e9marrera qu'apr\u00e8s.",
                        `<div style="display:flex;gap:0.8rem">
                            <div class="metro-scope-btn${a.actionDependance==='0'?' selected':''}" onclick="cpSetActionDep(${idx},'0',this)" style="flex:1;text-align:center">${t('metro.dep-no')||'Non \u2014 autonome'}</div>
                            <div class="metro-scope-btn${a.actionDependance==='1'?' selected':''}" onclick="cpSetActionDep(${idx},'1',this)" style="flex:1;text-align:center">${t('metro.dep-yes')||'Oui \u2014 d\u00e9pendante'}</div>
                        </div>${depCheckboxes}`);
                } else {
                    if (a.actionDependance===''||a.actionDependance===undefined) cpActionLines[idx].actionDependance='0';
                }
                // Tags step (after dep)
                const tagsStep = isFirstAction ? (b4Step + 1) : (depStep + 1);
                const paidStep = tagsStep + 1;
                const currentTags = (a.tags || []);
                let tagsPills = '';
                currentTags.forEach(function(tag, ti) {
                    tagsPills += '<span class="metro-tag-pill" onclick="cpRemoveTag(' + idx + ',' + ti + ')">' + escapeHtml(tag) + ' \u2715</span>';
                });
                // Skills pills
                let skillsPills = '';
                (a.skills || []).forEach(function(sk, si) {
                    var skDef = SKILLS[sk];
                    var label = skDef ? (skDef.icon + ' ' + skillName(skDef)) : sk;
                    skillsPills += '<span class="metro-tag-pill" style="background:#d4edda;color:#155724;border-color:#c3e6cb" onclick="cpRemoveSkill(' + idx + ',' + si + ')">' + label + ' \u2715</span>';
                });
                // Skills grid (clickable)
                let skillsGrid = '<div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.5rem;max-height:200px;overflow-y:auto;padding:0.5rem;border:1px solid #eee;border-radius:8px;background:#fafafa">';
                Object.keys(SKILLS).forEach(function(key) {
                    var sk = SKILLS[key];
                    var isSelected = (a.skills || []).includes(key);
                    skillsGrid += '<button type="button" onclick="cpToggleSkill(' + idx + ',\'' + key + '\')" style="display:inline-flex;align-items:center;gap:0.2rem;padding:0.2rem 0.5rem;border-radius:12px;font-size:0.78rem;cursor:pointer;border:1px solid ' + (isSelected ? '#28a745' : '#ddd') + ';background:' + (isSelected ? '#28a745' : 'white') + ';color:' + (isSelected ? 'white' : '#495057') + ';transition:all 0.15s">' + sk.icon + ' ' + skillName(sk) + '</button>';
                });
                skillsGrid += '</div>';

                html += wrap(tagsStep, t('metro.act-tags-title') || "Comp\u00e9tences requises", t('metro.act-tags-hint') || "S\u00e9lectionnez les comp\u00e9tences n\u00e9cessaires ou ajoutez les v\u00f4tres.",
                    '<div style="margin-bottom:0.5rem;font-weight:600;font-size:0.85rem;color:var(--dark)">Comp\u00e9tences s\u00e9lectionn\u00e9es</div>' +
                    '<div class="metro-tags-container">' + skillsPills + tagsPills + '</div>' +
                    skillsGrid +
                    '<div style="display:flex;gap:0.5rem;margin-top:0.8rem">' +
                    '<input type="text" id="act-edit-tag-input" class="metro-input" style="flex:1" placeholder="' + (t('metro.act-tags-placeholder') || 'Autre comp\u00e9tence (ex: soudure TIG...)') + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();cpAddTag(' + idx + ',this.value);this.value=\'\';cpRenderCurrentView();}">' +
                    '<button type="button" class="btn btn-small btn-outline-light" onclick="var inp=document.getElementById(\'act-edit-tag-input\');cpAddTag(' + idx + ',inp.value);inp.value=\'\';cpRenderCurrentView();">+</button></div>');
                // Paid step
                const paidSel = a.isPaid || false;
                html += wrap(paidStep, t('metro.act-paid-title') || "R\u00e9mun\u00e9ration", t('metro.act-paid-hint') || "Cette action donne-t-elle lieu \u00e0 une r\u00e9mun\u00e9ration ?",
                    '<div style="display:flex;gap:0.8rem;margin-bottom:0.8rem">' +
                    '<div class="metro-scope-btn' + (paidSel ? ' selected' : '') + '" onclick="cpSetPaid(' + idx + ',true,this)" style="flex:1;text-align:center">' + (t('metro.paid-yes') || 'Oui \u2014 r\u00e9mun\u00e9r\u00e9') + '</div>' +
                    '<div class="metro-scope-btn' + (!paidSel ? ' selected' : '') + '" onclick="cpSetPaid(' + idx + ',false,this)" style="flex:1;text-align:center">' + (t('metro.paid-no') || 'Non \u2014 pas de transfert d\u2019argent') + '</div></div>' +
                    (paidSel ? '<textarea id="act-edit-pay-desc" class="metro-input" style="min-height:60px" oninput="cpUpdateActionField(' + idx + ',\'payDescription\',this.value)" placeholder="' + (t('metro.act-paid-placeholder') || 'D\u00e9crivez la r\u00e9mun\u00e9ration (ex: 15$/h, forfait, etc.)') + '">' + escapeHtml(a.payDescription || '') + '</textarea>' : ''));
            
            // Engagement unit step
            const unitStep = paidStep + 1;
            const hasUnit = !!(a.engagementUnit && a.engagementUnit.trim());
            html += wrap(unitStep, "Unit\u00e9 d\u2019engagement", "L\u2019engagement se fait-il par unit\u00e9 (ex: douzaine d\u2019\u0153ufs, panier de l\u00e9gumes, arbre \u00e0 planter) ou simplement par personne ?",
                '<div style="display:flex;gap:0.8rem;margin-bottom:0.8rem">' +
                '<div class="metro-scope-btn' + (!hasUnit ? ' selected' : '') + '" onclick="cpSetEngagementUnit(' + idx + ',\'\')" style="flex:1;text-align:center">Par personne (d\u00e9faut)</div>' +
                '<div class="metro-scope-btn' + (hasUnit ? ' selected' : '') + '" onclick="cpSetEngagementUnit(' + idx + ',\'default\')" style="flex:1;text-align:center">Par unit\u00e9 de quantit\u00e9</div></div>' +
                (hasUnit ? '<div style="display:flex;flex-direction:column;gap:0.6rem">' +
                    '<div><label style="font-size:0.85rem;font-weight:600;color:var(--dark)">Nom de l\u2019unit\u00e9</label>' +
                    '<input type="text" class="metro-input" style="margin-top:0.3rem" value="' + escapeHtml(a.engagementUnit) + '" oninput="cpUpdateActionField(' + idx + ',\'engagementUnit\',this.value)" placeholder="ex: douzaine d\u2019\u0153ufs, panier, kg, arbre..."></div>' +
                    '<div><label style="font-size:0.85rem;font-weight:600;color:var(--dark)">' + t('aw.max-per-person') + ' <span style="font-weight:400;color:var(--gray)">' + t('aw.optional') + '</span></label>' +
                    '<input type="number" class="metro-input" style="margin-top:0.3rem" min="1" value="' + (a.maxPerPerson || '') + '" oninput="cpUpdateActionField(' + idx + ',\'maxPerPerson\',parseInt(this.value)||null)" placeholder="ex: 10"></div>' +
                    '</div>' : ''));
            }
            container.innerHTML = html;
        }
        function cpSetActionType(idx,type){cpActionLines[idx].actionType=type;cpActionLines[idx].start='';cpActionLines[idx].end='';cpActionLines[idx].actionDays='';cpActionLines[idx].actB4Threshold='';cpActionLines[idx].actionDependance='';const m=getActionStepCount(idx);if(cpActionStep>m)cpActionStep=5;cpRenderCurrentView();}
        function cpToggleActionDay(idx,day,el){const a=cpActionLines[idx];let d=(a.actionDays||'').split(',').filter(Boolean);if(d.includes(day)){d=d.filter(x=>x!==day);el.classList.remove('selected');}else{d.push(day);el.classList.add('selected');}a.actionDays=d.join(',');buildMetroLines();cpUpdateNav();}
        function cpSetActB4(idx,val,el){cpActionLines[idx].actB4Threshold=val;el.parentElement.querySelectorAll('.metro-scope-btn').forEach(b=>b.classList.remove('selected'));el.classList.add('selected');buildMetroLines();cpUpdateNav();}
        function cpSetActionLocation(idx,val,el){cpActionLines[idx].actionLocation=val;if(val!=='public'){cpActionLines[idx].actionAddress='';}el.parentElement.querySelectorAll('.metro-scope-btn').forEach(b=>b.classList.remove('selected'));el.classList.add('selected');cpRenderCurrentView();}
        // ── « Qui peut faire cette action ? » ────────────────────────────────
        // Meme regle que le serveur (helpers/agents.js) : un agent ne compte que si
        // l'action l'accepte ET qu'un livrable est fourni. Le texte est envoyE au
        // serveur qui reste seul juge ; ici on ne fait que proposer un defaut.
        function cpPolitiqueParDefaut(a) {
            a = a || {};
            if (String(a.actionLocation || '').toLowerCase() === 'physical') return 'humains_seulement';
            var texte = [a.title, a.desc, a.payDescription].filter(Boolean).join(' ');
            var motifs = [/boycott/i, /p[eé]tition/i, /signature/i, /signer\b/i, /pl[eé]biscite/i,
                /\bvote\b/i, /voter\b/i, /scrutin/i, /r[eé]f[eé]rendum/i, /[eé]lection/i,
                /pr[eé]commande/i, /pr[eé]vente/i, /r[eé]servation/i, /manifestation/i,
                /rassemblement/i, /pr[eé]sence/i, /sur place/i];
            for (var i = 0; i < motifs.length; i++) { if (motifs[i].test(texte)) return 'humains_seulement'; }
            return 'agents_acceptes';
        }
        function cpSetActionPolicy(idx, val) {
            cpActionLines[idx].agentPolicy = val;
            cpActionLines[idx]._polTouche = true;   // la reponse de la personne n'est plus ecrasee
            cpRenderCurrentView();
            if (typeof cpUpdateNav === 'function') cpUpdateNav();
        }
        function cpSetActionDep(idx,val,el){cpActionLines[idx].actionDependance=val;if(val==='0'){cpActionLines[idx].actionDependanceIds=[];}el.parentElement.querySelectorAll('.metro-scope-btn').forEach(b=>b.classList.remove('selected'));el.classList.add('selected');cpRenderCurrentView();buildMetroLines();cpUpdateNav();}
        function cpAddTag(idx, val) {
            val = (val || '').trim();
            if (!val) return;
            if (!cpActionLines[idx].tags) cpActionLines[idx].tags = [];
            if (!cpActionLines[idx].tags.includes(val)) {
                cpActionLines[idx].tags.push(val);
                buildMetroLines();
                cpUpdateNav();
            }
        }
        function cpRemoveTag(idx, tagIdx) {
            if (cpActionLines[idx].tags) {
                cpActionLines[idx].tags.splice(tagIdx, 1);
                buildMetroLines();
                cpUpdateNav();
            }
        }
        function cpSetPaid(idx, val, el) {
            cpActionLines[idx].isPaid = val;
            if (!val) cpActionLines[idx].payDescription = '';
            el.parentElement.querySelectorAll('.metro-scope-btn').forEach(b => b.classList.remove('selected'));
            el.classList.add('selected');
            cpRenderCurrentView();
        }
        function cpSetEngagementUnit(idx, val) {
            if (val === 'default') {
                // User wants unit mode - set a placeholder if empty
                if (!cpActionLines[idx].engagementUnit) {
                    cpActionLines[idx].engagementUnit = 'unité';
                }
            } else {
                cpActionLines[idx].engagementUnit = '';
                cpActionLines[idx].maxPerPerson = null;
            }
            cpRenderCurrentView();
            buildMetroLines();
            cpUpdateNav();
        }
        function cpToggleDepAction(idx,depIdx,el){if(!cpActionLines[idx].actionDependanceIds)cpActionLines[idx].actionDependanceIds=[];const ids=cpActionLines[idx].actionDependanceIds;const sDepIdx=String(depIdx);if(el.checked){if(!ids.includes(sDepIdx))ids.push(sDepIdx);}else{cpActionLines[idx].actionDependanceIds=ids.filter(x=>x!==sDepIdx);}cpUpdateNav();}

        function cpUpdateActionTranslation(idx, lang, key, value) {
            if (!cpActionLines[idx]) return;
            if (!cpActionLines[idx].translations) cpActionLines[idx].translations = {};
            if (!cpActionLines[idx].translations[lang]) cpActionLines[idx].translations[lang] = {title:'', contains:''};
            cpActionLines[idx].translations[lang][key] = value;
        }
        function cpUpdateActionField(idx, field, value) {
            if (cpActionLines[idx]) {
                cpActionLines[idx][field] = value;
                // Rebuild metro lines to reflect progress
                buildMetroLines();
                cpUpdateNav();
            }
        }

        function cpUpdateMobileIndicator() {
            const indicator = document.getElementById('mobile-step-indicator');
            const textEl = document.getElementById('mobile-step-text');
            const dotsEl = document.getElementById('mobile-step-dots');
            if (!indicator || !textEl || !dotsEl) return;
            
            // Calculate total steps: 7 project + all action steps
            let totalSteps = PROJECT_STEPS;
            let actionStepOffsets = [];
            for (let i = 0; i < cpActionLines.length; i++) {
                actionStepOffsets.push(totalSteps);
                totalSteps += getActionStepCount(i);
            }
            
            // Calculate current step number
            let currentStep;
            if (cpActiveLine === 'project') {
                currentStep = cpProjectStep;
            } else {
                currentStep = actionStepOffsets[cpEditingActionIdx] + cpActionStep;
            }
            
            // Update text
            textEl.textContent = (cpActiveLine === 'project' 
                ? t('metro.step-counter', { num: currentStep, total: totalSteps })
                : t('metro.action-step-counter', { num: cpEditingActionIdx + 1, step: cpActionStep, total: getActionStepCount(cpEditingActionIdx) }));
            
            // Build dots
            let dotsHtml = '';
            // Project dots (1-7)
            for (let i = 1; i <= PROJECT_STEPS; i++) {
                let cls = 'mobile-step-dot';
                if (cpActiveLine === 'project') {
                    if (i === cpProjectStep) cls += ' active';
                    else if (i < cpProjectStep) cls += ' done';
                } else {
                    if (i <= PROJECT_STEPS) cls += ' done';
                }
                dotsHtml += '<div class="' + cls + '">' + i + '</div>';
            }
            // Action dots
            for (let ai = 0; ai < cpActionLines.length; ai++) {
                const actSteps = getActionStepCount(ai);
                for (let s = 1; s <= actSteps; s++) {
                    let cls = 'mobile-step-dot action-dot';
                    if (cpActiveLine === 'action' && cpEditingActionIdx === ai) {
                        if (s === cpActionStep) cls += ' active';
                        else if (s < cpActionStep) cls += ' done';
                    } else if (cpActiveLine === 'action' && ai < cpEditingActionIdx) {
                        cls += ' done';
                    } else if (cpActiveLine === 'project') {
                        // not reached yet
                    } else if (isActionComplete(ai)) {
                        cls += ' done';
                    }
                    dotsHtml += '<div class="' + cls + '"></div>';
                }
            }
            dotsEl.innerHTML = dotsHtml;
        }

        function cpUpdateNav() {
            const prevBtn = document.getElementById('metro-prev-btn');
            const nextBtn = document.getElementById('metro-next-btn');
            const counter = document.getElementById('metro-counter');
            const metroNav = document.querySelector('.metro-nav');

            // Hide nav buttons in edit mode overview (no active step selected)
            if (metroNav) {
                if (window._cpEditingProjectId && !window._cpEditShowForm) {
                    metroNav.style.display = 'none';
                } else {
                    metroNav.style.display = '';
                }
            }

            function tReplace(key, replacements) {
                let s = t(key) || '';
                for (const [k, v] of Object.entries(replacements)) {
                    s = s.replace('{' + k + '}', v);
                }
                return s;
            }

            const firstActionComplete = cpActionLines.length > 0 && isActionComplete(0);

            if (cpActiveLine === 'project') {
                if (prevBtn) prevBtn.disabled = (cpProjectStep === 1);
                if (nextBtn) {
                    if (cpProjectStep === PROJECT_STEPS) {
                        const totalActions = cpActionLines.filter((_, i) => isActionComplete(i)).length;
                        if (window._cpEditingProjectId) {
                            // Edit mode: show save with action count
                            const editTotal = cpActionLines.filter((_, i) => isActionComplete(i)).length;
                            const editPlural = editTotal > 1 ? 's' : '';
                            nextBtn.textContent = tReplace('metro.update-project-btn', {count: editTotal, plural: editPlural}) || 'Enregistrer';
                        } else if (totalActions > 0) {
                            const plural = totalActions > 1 ? 's' : '';
                            const updateKey = 'metro.create-project-btn';
                            nextBtn.textContent = tReplace(updateKey, {count: totalActions, plural: plural}) || `Cr\u00e9er le projet (${totalActions} action${plural})`;
                        } else {
                            nextBtn.textContent = t('metro.add-action-next') || 'Ajouter une action \u2192';
                        }
                    } else {
                        nextBtn.textContent = t('metro.next') || 'Suivant \u2192';
                    }
                }
                if (counter) counter.textContent = tReplace('metro.counter-project-step', {step: cpProjectStep, total: PROJECT_STEPS}) || `\u00c9tape ${cpProjectStep} / ${PROJECT_STEPS}`;
            } else {
                if (prevBtn) prevBtn.disabled = (cpActionStep === 1 && cpEditingActionIdx === 0);
                if (nextBtn) {
                    if (cpEditingActionIdx === cpActionLines.length - 1 && cpActionStep >= getActionStepCount(cpEditingActionIdx)) {
                        const totalActions = cpActionLines.filter((_, i) => isActionComplete(i)).length;
                        if (totalActions > 0) {
                            const plural = totalActions > 1 ? 's' : '';
                            const updateKey = window._cpEditingProjectId ? 'metro.update-project-btn' : 'metro.create-project-btn';

                            nextBtn.textContent = tReplace(updateKey, {count: totalActions, plural: plural}) || (window._cpEditingProjectId ? `Enregistrer (${totalActions} action${plural})` : `Cr\u00e9er le projet (${totalActions} action${plural})`);
                        } else {
                            nextBtn.textContent = t('metro.add-action-next') || 'Ajouter une action \u2192';
                        }
                    } else {
                        nextBtn.textContent = t('metro.next') || 'Suivant \u2192';
                    }
                }
                if (counter) counter.textContent = tReplace('metro.counter-action-step', {num: cpEditingActionIdx + 1, step: cpActionStep, total: getActionStepCount(cpEditingActionIdx)}) || `Action ${cpEditingActionIdx + 1} \u2014 \u00e9tape ${cpActionStep}/${getActionStepCount(cpEditingActionIdx)}`;
                const currentActionComplete = cpActionLines[cpEditingActionIdx] && isActionComplete(cpEditingActionIdx);
                const addAnotherBtn = document.getElementById('metro-add-another-btn');
                if (addAnotherBtn) {
                    if (cpEditingActionIdx === cpActionLines.length - 1 && cpActionStep >= getActionStepCount(cpEditingActionIdx) && currentActionComplete) {
                        addAnotherBtn.style.display = 'inline-block';
                        addAnotherBtn.textContent = t('metro.add-another-action') || 'Ajouter une autre action';
                    } else {
                        addAnotherBtn.style.display = 'none';
                    }
                }
            }
            cpUpdateMobileIndicator();
        }

        function cpNext() {
            if (cpActiveLine === 'project') {
                if (!cpValidateProjectStep(cpProjectStep)) return;
                if (cpProjectStep < PROJECT_STEPS) {
                    cpProjectStep++;
                    cpRenderCurrentView();
                } else {
                    // Last project step
                    if (window._cpEditingProjectId) {
                        // EDIT MODE: submit project changes directly (translations are inline now)
                        handleCreateProject(null);
                    } else if (window._cpScope === 'mondiale' || window._cpScope === 'international') {
                        cpShowTranslations();
                        return;
                    } else if (cpActionLines.length === 0) {
                        cpAddActionLine();
                    } else {
                        // Check if all actions are complete
                        const allComplete = cpActionLines.every((_, i) => isActionComplete(i));
                        if (allComplete) {
                            handleCreateProject(null);
                        } else {
                            // Go to first incomplete action
                            for (let i = 0; i < cpActionLines.length; i++) {
                                if (!isActionComplete(i)) {
                                    cpActiveLine = 'action';
                                    cpEditingActionIdx = i;
                                    cpActionStep = getActionFilledStep(i);
                                    cpRenderCurrentView();
                                    return;
                                }
                            }
                        }
                    }
                }
            } else {
                // Action line
                if (!cpValidateActionStep(cpEditingActionIdx, cpActionStep)) return;
                if (cpActionStep < getActionStepCount(cpEditingActionIdx)) {
                    cpActionStep++;
                    cpRenderCurrentView();
                } else {
                    // Last step of this action — go to next action or prompt
                    if (cpEditingActionIdx < cpActionLines.length - 1) {
                        cpEditingActionIdx++;
                        cpActionStep = 1;
                        cpRenderCurrentView();
                    } else {
                        // All actions done? Submit or add new
                        const allComplete = cpActionLines.every((_, i) => isActionComplete(i));
                        if (allComplete) {
                            handleCreateProject(null);
                        }
                    }
                }
            }
        }

        function cpPrev() {
            if (cpActiveLine === 'project') {
                if (cpProjectStep > 1) {
                    cpProjectStep--;
                    cpRenderCurrentView();
                }
            } else {
                if (cpActionStep > 1) {
                    cpActionStep--;
                    cpRenderCurrentView();
                } else if (cpEditingActionIdx > 0) {
                    // Go to previous action's last step
                    cpEditingActionIdx--;
                    cpActionStep = getActionStepCount(cpEditingActionIdx);
                    cpRenderCurrentView();
                } else {
                    // Go back to last project step
                    cpActiveLine = 'project';
                    cpProjectStep = PROJECT_STEPS;
                    cpRenderCurrentView();
                }
            }
        }

        function cpValidateProjectStep(step) {
            switch (step) {
                case 1: if (!window._cpScope) { toast(t('msg.choose-scope'), 'error'); return false; } return true;
                case 2: if (window._cpScope === 'mondiale') { var li = document.getElementById('proj-location'); if (li && !li.value) li.value = 'Monde'; return true; } if (window._cpScope === 'international') { if (!window._cpSelectedCountries || window._cpSelectedCountries.length === 0) { toast('Sélectionnez au moins un pays', 'error'); return false; } return true; } if (!document.getElementById('proj-location').value.trim()) { toast('Indiquez le lieu', 'error'); return false; } return true;
                case 3: if (!document.getElementById('proj-title').value.trim()) { toast(t('msg.need-title'), 'error'); return false; } return true;
                case 4: if (!document.getElementById('proj-description').value.trim()) { toast(t('msg.need-problem'), 'error'); return false; } return true;
                case 5: if (!document.getElementById('proj-solution').value.trim()) { toast(t('msg.need-solution'), 'error'); return false; } return true;
                case 6: if (!document.getElementById('proj-mobilization').value.trim()) { toast(t('create-project.toast-threshold') || 'Expliquez votre méthodologie de calcul du seuil', 'error'); return false; } return true;
                case 7:
                    const timeless = document.getElementById('proj-timeless').checked;
                    if (timeless) return true;
                    const s = document.getElementById('proj-start').value;
                    const e = document.getElementById('proj-end').value;
                    if (!s || !e) { toast(t('create-project.dates-required') || 'Les deux dates sont requises', 'error'); return false; }
                    if (new Date(e) <= new Date(s)) { toast(t('create-project.dates-order') || 'La date butoir doit être après la date limite de lancement', 'error'); return false; }
                    return true;
                default: return true;
            }
        }

        function cpValidateActionStep(actionIdx, step) {
            const a = cpActionLines[actionIdx];
            if (!a) return false;
            const hasAddr = a.actionLocation === 'public';
            const off = hasAddr ? 2 : 1;
            switch (step) {
                case 1: if (!a.title || !a.title.trim()) { toast(t('metro.val-title') || 'Titre requis', 'error'); return false; } return true;
                case 2: if (!a.actionLocation) { toast(t('metro.val-location') || 'Choisissez un lieu', 'error'); return false; } return true;
                case 3:
                    if (hasAddr) { if (!a.actionAddress || !a.actionAddress.trim()) { toast(t('metro.val-address') || 'Adresse requise', 'error'); return false; } return true; }
                    if (!a.desc || !a.desc.trim()) { toast(t('metro.val-desc') || 'Description requise', 'error'); return false; } return true;
                case 3+off-1: if (!a.desc || !a.desc.trim()) { toast(t('metro.val-desc') || 'Description requise', 'error'); return false; } return true;
                case 3+off: if (!a.peopleNeeded || a.peopleNeeded < 1) { toast(t('metro.val-people') || 'Min 1 personne', 'error'); return false; } return true;
                case 4+off: if (!a.deadlineValue || !a.deadlineUnit) { toast(t('metro.val-deadline') || 'Délai requis', 'error'); return false; } return true;
                case 5+off: if (!a.workDurationValue || !a.workDurationUnit) { toast(t('metro.val-duration') || 'Durée requise', 'error'); return false; } return true;
                default: return true;
            }
        }

        function cpAddActionLine() {
            cpActionLines.push({ title: '', desc: '', actionLocation: '', actionAddress: '', peopleNeeded: 0, deadlineValue: 0, deadlineUnit: '', workDurationValue: 0, workDurationUnit: '', actionType: '', actionDays: '', start: '', end: '', actB4Threshold: '', actionDependance: '', actionDependanceIds: [], tags: [], isPaid: false, payDescription: '', engagementUnit: '', maxPerPerson: null });
            cpActiveLine = 'action';
            cpEditingActionIdx = cpActionLines.length - 1;
            cpActionStep = 1;
            cpRenderCurrentView();
        }

        function cpRemoveActionLine(idx) {
            cpActionLines.splice(idx, 1);
            if (cpActionLines.length === 0) {
                cpActiveLine = 'project';
                cpProjectStep = PROJECT_STEPS;
                cpRenderCurrentView();
            } else {
                if (cpEditingActionIdx >= cpActionLines.length) {
                    cpEditingActionIdx = cpActionLines.length - 1;
                }
                cpActionStep = Math.min(cpActionStep, getActionStepCount(cpEditingActionIdx));
                cpRenderCurrentView();
            }
        }

        function cpRemoveActionFromEdit(idx) {
            if (!window._cpEditingProjectId) return;
            cpActionLines.splice(idx, 1);
            cpActiveLine = 'project';
            cpProjectStep = 1;
            cpRenderCurrentView();
        }
@@INCLUDE:parts/js/project-flow.js@@
        function awUpdateProgress() {
            const dots = document.querySelectorAll('.aw-step-dot');
            if (!dots.length) return;
            dots.forEach((dot, i) => {
                dot.classList.remove('active-dot', 'done-dot');
                if (i + 1 < awStep) dot.classList.add('done-dot');
                else if (i + 1 === awStep) dot.classList.add('active-dot');
            });
        }

        function awGoTo(step) {
            document.querySelectorAll('.aw-step').forEach(el => el.style.display = 'none');
            const target = document.getElementById('aw-step-' + step);
            if (target) target.style.display = 'block';
            awStep = step;
            awUpdateProgress();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        async function awNext() {
            document.getElementById('aw-error').textContent = '';
            const step = awStep;
            if (step === 1) {
                const t = document.getElementById('aw-title').value.trim();
                if (!t || t.length < 5) { document.getElementById('aw-error').textContent = t('err.title-short'); return; }
                awData.title = t;
            }
            if (step === 2) {
                const c = document.getElementById('aw-contains').value.trim();
                if (!c || c.length < 10) { document.getElementById('aw-error').textContent = t('err.desc-short'); return; }
                awData.contains = c;
            }
            if (step === 3) {
                const n = parseInt(document.getElementById('aw-peopleNeeded').value);
                if (isNaN(n) || n < 1) { document.getElementById('aw-error').textContent = 'Minimum 1 participant requis'; return; }
                awData.peopleNeeded = n;
            }
            if (step === 4) {
                const t = document.getElementById('aw-peopleThreshold').value.trim();
                if (!t) { document.getElementById('aw-error').textContent = t('err.need-threshold'); return; }
                // Le seuil est compare a la somme des coefficients de credibilite : il doit
                // etre un entier. Un pourcentage ("100%") donne NaN et ne se declenche jamais.
                if (!/^[0-9]+$/.test(t) || parseInt(t, 10) < 1) {
                    document.getElementById('aw-error').textContent = t('err.threshold-integer');
                    return;
                }
                awData.peopleThreshold = t;
            }
            awGoTo(step + 1);
        }

        function awSetType(type) {
            awData.actionType = type;
            document.querySelectorAll('.aw-type-opt').forEach(b => b.style.borderColor = '#eee');
            // Highlight all 3 type buttons (they share the class)
            const allTypeBtns = document.querySelectorAll('#aw-step-5 .aw-type-opt');
            allTypeBtns.forEach(b => {
                if (b.textContent.includes(type === 'one-time' ? 'Une fois' : type === 'repeated' ? 'Répétée' : 'Continue')) {
                    b.style.borderColor = 'var(--gold)';
                    b.style.background = 'var(--warm-2)';
                }
            });
            if (type === 'ongoing') {
                // Skip dates entirely, go to Q7
                awData.start = '';
                awData.end = '';
                awData.actionDays = [];
                awGoTo(7);
            } else {
                awGoTo('6a');
            }
        }

        function awAfterDates() {
            const start = document.getElementById('aw-start').value;
            const end = document.getElementById('aw-end').value;
            if (!start || !end) { document.getElementById('aw-error').textContent = t('err.dates-required'); return; }
            if (end <= start) { document.getElementById('aw-error').textContent = t('err.dates-order'); return; }
            awData.start = start;
            awData.end = end;
            if (awData.actionType === 'repeated') {
                awGoTo('6b');
            } else {
                awGoTo(7);
            }
        }

        function awGoToPrevFrom7() {
            if (awData.actionType === 'ongoing') awGoTo(5);
            else if (awData.actionType === 'repeated') awGoTo('6b');
            else awGoTo('6a');
        }

        function awSetActB4(val) {
            awData.actB4Threshold = val;
            document.getElementById('aw-actb4-0').style.borderColor = val === '0' ? 'var(--gold)' : '#eee';
            document.getElementById('aw-actb4-1').style.borderColor = val === '1' ? 'var(--gold)' : '#eee';
            document.getElementById('aw-actb4-' + val).style.background = 'var(--warm-2)';
            setTimeout(() => awGoTo(9), 200);
        }

        function awSetExtraSigners(val) {
            awData.allowExtraSigners = val;
            document.getElementById('aw-extra-0').style.borderColor = !val ? 'var(--gold)' : '#eee';
            document.getElementById('aw-extra-1').style.borderColor = val ? 'var(--gold)' : '#eee';
            document.getElementById('aw-extra-' + (val ? '1' : '0')).style.background = 'var(--warm-2)';
            setTimeout(() => awGoTo(8), 200);
        }

        async function awSetDependence(val) {
            awData.actionDependance = val;
            awDepActions = [];
            document.querySelectorAll('.aw-dep-btn').forEach(b => {
                b.style.borderColor = '#eee'; b.style.background = 'white';
            });
            document.getElementById('aw-dep-' + val).style.borderColor = 'var(--gold)';
            document.getElementById('aw-dep-' + val).style.background = 'var(--warm-2)';

            const depDiv = document.getElementById('aw-dep-actions');
            const submitBtn = document.getElementById('aw-submit-btn');

            if (val === '1') {
                // Show dependent actions picker
                depDiv.style.display = 'block';
                submitBtn.style.display = 'none';
                // Fetch other actions of this project
                await loadDepActions();
            } else {
                depDiv.style.display = 'none';
                submitBtn.style.display = 'inline-block';
            }
        }

        async function loadDepActions() {
            const list = document.getElementById('aw-dep-actions-list');
            try {
                const res = await fetch(`${API}/project/readOneProjectById/${awProjectId}`, { headers: authToken ? { Authorization: "Bearer " + authToken } : {} });
                const data = await res.json();
                const project = data.project || data;
                const actions = (project && project.Actions) ? project.Actions : [];
                if (actions.length === 0) {
                    list.innerHTML = '<p style="font-size:0.85rem;color:var(--gray)">' + t('project.no-other-actions') + '</p>';
                    document.getElementById('aw-submit-btn').style.display = 'inline-block';
                    return;
                }
                list.innerHTML = actions.map(a => `
                    <label style="display:flex;align-items:center;gap:0.5rem;padding:8px 12px;margin-bottom:4px;border:1px solid #eee;border-radius:6px;cursor:pointer;background:white">
                        <input type="checkbox" value="${a.id}" class="aw-dep-cb" onchange="awUpdateDepActions()">
                        <span style="font-size:0.9rem">${escapeHtml(a.title)} <span style="color:var(--gray);font-size:0.8rem">(${a.peopleNeeded || 0} ${a.engagementUnit ? escapeHtml(a.engagementUnit) : 'pers.'})</span></span>
                    </label>
                `).join('');
                document.getElementById('aw-submit-btn').style.display = 'inline-block';
            } catch (e) {
                list.innerHTML = '<p style="font-size:0.85rem;color:var(--danger)">' + t('msg.load-error') + '</p>';
                document.getElementById('aw-submit-btn').style.display = 'inline-block';
            }
        }

        function awUpdateDepActions() {
            awDepActions = [];
            document.querySelectorAll('.aw-dep-cb:checked').forEach(cb => awDepActions.push(cb.value));
        }

        async function handleCreateActionWizard(e) {
            e.preventDefault();
            if (!authToken) { navigate('login'); return; }
            const errEl = document.getElementById('aw-error');
            errEl.textContent = '';

            // Gather data from awData + collect days from checkboxes
            let actionDays = [];
            if (awData.actionType === 'repeated') {
                document.querySelectorAll('.aw-day-cb:checked').forEach(cb => actionDays.push(parseInt(cb.value)));
                if (actionDays.length === 0) actionDays = [1];
            }

            const exceptionsToCheck = [];
            if (awData.actionType === 'ongoing') {
                exceptionsToCheck.push('actionDays', 'start', 'end');
            }

            const payload = {
                projectId: awProjectId,
                title: awData.title,
                contains: awData.contains,
                peopleNeeded: awData.peopleNeeded,
                peopleThreshold: awData.peopleThreshold,
                actionType: awData.actionType,
                actionDays: actionDays,
                start: awData.start || '',
                end: awData.end || '',
                actB4Threshold: awData.actB4Threshold || '0',
                actionDependance: awData.actionDependance || '0',
                allowExtraSigners: awData.allowExtraSigners || false,
                exceptionsToCheck: exceptionsToCheck
            };

            // If dependent on other actions, include their IDs
            if (awData.actionDependance === '1' && awDepActions.length > 0) {
                payload.actionDependanceIds = awDepActions;
            }

            try {
                const res = await fetch(`${API}/action/createAction`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify(payload)
                });
                const data = await res.json();
                if (res.ok) {
                    toast(t('msg.action-created'), 'success');
                    viewProject(awProjectId);
                } else {
                    errEl.textContent = data.message || 'Erreur';
                }
            } catch (e) {
                errEl.textContent = t('msg.server-error');
            }
        }

        let engageActionId = null;

                function showEngagePageRefresh(actionId) {
                    var cached = sessionStorage.getItem('engage_data');
                    if (cached) {
                        try {
                            var data = JSON.parse(cached);
                            if (data.actionId === actionId) {
                                showEngagePage(data.actionId, data.actionTitle, data.projectId);
                                return;
                            }
                        } catch (e) {}
                    }
                    // ⛔ Lien partage / visite a froid : le sessionStorage est VIDE —
                    // il n'est rempli que par la navigation interne. On resout donc
                    // l'action aupres du serveur (`/action/forEngage/:id`, public,
                    // prevu exactement pour ca). Sans cet appel, tout lien
                    // d'engagement partage aboutissait sur la page d'accueil.
                    fetch(API + '/action/forEngage/' + encodeURIComponent(actionId))
                        .then(function (r) { return r.ok ? r.json() : null; })
                        .then(function (d) {
                            if (d && d.actionId && d.projectId) {
                                showEngagePage(d.actionId, d.actionTitle, d.projectId);
                            } else {
                                navigate('home', false);
                            }
                        })
                        .catch(function () { navigate('home', false); });
                }

        let _engageQty = 1;
        let _engageUnit = null;
        let _engageMaxPerPerson = null;

        function engageQtyChange(delta) {
            var newVal = _engageQty + delta;
            if (newVal < 1) newVal = 1;
            if (_engageMaxPerPerson && newVal > _engageMaxPerPerson) newVal = _engageMaxPerPerson;
            _engageQty = newVal;
            document.getElementById('engage-qty-display').textContent = _engageQty;
            var btn = document.getElementById('engage-submit-btn');
            if (btn && !btn.disabled) {
                btn.textContent = t('engage.sign-for') + ' ' + _engageQty + ' ' + _engageUnit;
            }
        }


        // Address autocomplete via Nominatim (OpenStreetMap)
        var _addrDebounce = null;
        (function() {
            var input = document.getElementById('engage-address');
            var sugBox = document.getElementById('engage-address-suggestions');
            if (!input || !sugBox) return;
            var activeIdx = -1;
            var suggestions = [];

            input.addEventListener('input', function() {
                clearTimeout(_addrDebounce);
                var q = input.value.trim();
                if (q.length < 3) { sugBox.style.display = 'none'; return; }
                _addrDebounce = setTimeout(function() {
                    fetch('https://nominatim.openstreetmap.org/search?format=json&q=' + encodeURIComponent(q) + '&limit=5&addressdetails=1')
                    .then(function(r) { return r.json(); })
                    .then(function(data) {
                        suggestions = data || [];
                        activeIdx = -1;
                        if (suggestions.length === 0) { sugBox.style.display = 'none'; return; }
                        sugBox.innerHTML = suggestions.map(function(s, i) {
                            return '<div class="address-suggestion" data-idx="' + i + '">' + escapeHtml(s.display_name) + '</div>';
                        }).join('');
                        sugBox.style.display = 'block';
                    }).catch(function() { sugBox.style.display = 'none'; });
                }, 300);
            });

            input.addEventListener('keydown', function(e) {
                if (sugBox.style.display === 'none' || suggestions.length === 0) return;
                if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, suggestions.length - 1); updateActive(); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); updateActive(); }
                else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); selectSuggestion(activeIdx); }
                else if (e.key === 'Escape') { sugBox.style.display = 'none'; }
            });

            function updateActive() {
                sugBox.querySelectorAll('.address-suggestion').forEach(function(el, i) {
                    el.classList.toggle('active', i === activeIdx);
                });
            }

            function selectSuggestion(idx) {
                if (suggestions[idx]) {
                    input.value = suggestions[idx].display_name;
                    sugBox.style.display = 'none';
                }
            }

            sugBox.addEventListener('click', function(e) {
                var el = e.target.closest('.address-suggestion');
                if (el) selectSuggestion(parseInt(el.dataset.idx));
            });

            document.addEventListener('click', function(e) {
                if (!e.target.closest('#engage-address-group')) sugBox.style.display = 'none';
            });
        })();

        function formatEngageCommitment(title, peopleNeeded) {
            var verb = title.charAt(0).toLowerCase() + title.slice(1);
            var others = Math.max(0, (peopleNeeded || 1) - _engageQty);
            var phrases = {
                fr: others === 0 ? "Je m'engage \u00e0 " + verb + " seul(e)"
                    : "Je m'engage \u00e0 " + verb + " avec " + others + " autre" + (others > 1 ? "s" : "") + " personne" + (others > 1 ? "s" : ""),
                en: others === 0 ? "I commit to " + verb + " alone"
                    : "I commit to " + verb + " with " + others + " other" + (others > 1 ? "s" : "") + " people",
                es: others === 0 ? "Me comprometo a " + verb + " solo/a"
                    : "Me comprometo a " + verb + " con " + others + " otra" + (others > 1 ? "s" : "") + " persona" + (others > 1 ? "s" : ""),
                it: others === 0 ? "Mi impegno a " + verb + " da solo/a"
                    : "Mi impegno a " + verb + " con " + others + " altr" + (others > 1 ? "e" : "a") + " person" + (others > 1 ? "e" : "a"),
                hi: "\u092e\u0948\u0902 " + verb + " \u0915\u0947 \u0932\u093f\u090f " + others + " \u0905\u0928\u094d\u092f \u0932\u094b\u0917\u094b\u0902 \u0915\u0947 \u0938\u093e\u0925 \u092a\u094d\u0930\u0924\u093f\u092c\u0926\u094d\u0927 \u0939\u0942\u0901",
                de: others === 0 ? "Ich verpflichte mich, " + verb + " allein zu tun"
                    : "Ich verpflichte mich, " + verb + " zusammen mit " + others + " weiteren Person" + (others > 1 ? "en" : "") + " zu tun",
                ru: others === 0 ? "Я обязуюсь " + verb + " один/одна"
                    : "Я обязуюсь " + verb + " вместе с " + others + " другим" + (others > 1 ? "и" : "") + " человек" + (others > 1 ? "ами" : "ом"),
                zh: others === 0 ? "我承诺独自" + verb : "我承诺与其他 " + others + " 人一起" + verb,
                ar: others === 0 ? "أتعهد بـ" + verb + " بمفردي" : "أتعهد بـ" + verb + " مع " + others + " شخصًا آخر"
            };
            return phrases[currentLang] || phrases.fr;
        }
                function getActionSignedCount(action) {
            if (!action.UserActions || action.UserActions.length === 0) return 0;
            // Meme plafond d'affichage que core.js (donnees de test, 3 % du seuil).
            if (action.engagementUnit) {
                return plafondTest(action.UserActions.reduce(function(sum, ua) { return sum + (ua.quantity || 1); }, 0), action.peopleNeeded);
            }
            return plafondTest(action.UserActions.length, action.peopleNeeded);
        }

        function showEngagePage(actionId, actionTitle, projectId) {
                    engageActionId = actionId;
                    navigate('engage');
                    history.replaceState({ page: 'engage', actionId, actionTitle, projectId }, '', basePath + `/engage/${actionId}`);
                    sessionStorage.setItem('engage_data', JSON.stringify({ actionId, actionTitle, projectId, actionLocation: null }));
                    document.getElementById('engage-action-title').textContent = formatEngageCommitment(actionTitle, 0);
                    document.getElementById('engage-error').textContent = '';
                    _hideEngageHierarchy();
                    document.getElementById('engage-submit-btn').disabled = false;
                    document.getElementById('engage-submit-btn').textContent = `Signer`;
                    
                    // Load action details
                    const detailEl = document.getElementById('engage-action-detail');
                    const contentEl = document.getElementById('engage-action-content');
                    const neededEl = document.getElementById('engage-action-needed');
                    const signedEl = document.getElementById('engage-action-signed');
                    detailEl.style.display = 'block';
                    contentEl.textContent = t('common.loading');
                    if (projectId) {
                        (async () => {
                            try {
                                const res = await fetch(`${API}/project/readOneProjectById/${projectId}`, { headers: authToken ? { Authorization: "Bearer " + authToken } : {} });
                                const data = await res.json();
                                const project = data.project || data;
                                // Hierarchie : montrer dans quoi on s'engage (chaine d'ancetres)
                                (async function() {
                                    var hierEl = document.getElementById('engage-hier-banner');
                                    if (!hierEl) return;
                                    try {
                                        var chain = [], cur = project, guard = 0;
                                        while (cur && cur.ParentProject && guard++ < 10) {
                                            chain.unshift({ id: cur.ParentProject.id, title: cur.ParentProject.title });
                                            var rp = await fetch(`${API}/project/readOneProjectById/${cur.ParentProject.id}`);
                                            var dp = await rp.json();
                                            cur = dp.project || dp;
                                            if (!cur || !cur.id) break;
                                        }
                                        if (chain.length) {
                                            hierEl.style.display = 'block';
                                            hierEl.innerHTML = '\ud83d\udccb ' + t('project.engage-hierarchy') + ' <strong>' + chain.map(function(a) { return escapeHtml(a.title); }).join(' \u203a ') + '</strong>';
                                        } else {
                                            hierEl.style.display = 'none';
                                        }
                                    } catch (e) { hierEl.style.display = 'none'; }
                                })();
                                if (project && project.Actions) {
                                    const action = project.Actions.find(a => a.id === actionId);
                                    if (action) {
                                        contentEl.textContent = action.contains || '';
                                        neededEl.textContent = t('action.threshold-label') + ' : ' + (action.peopleNeeded || '?') + ' ' + (action.engagementUnit || t('action.engaged-label'));
                                        // Handle engagement unit stepper
                                        var stepperEl = document.getElementById('engage-unit-stepper');
                                        if (action.engagementUnit) {
                                            _engageUnit = action.engagementUnit;
                                            _engageMaxPerPerson = action.maxPerPerson || null;
                                            _engageQty = 1;
                                            document.getElementById('engage-qty-display').textContent = '1';
                                            document.getElementById('engage-unit-label').textContent = action.engagementUnit + (action.maxPerPerson ? ' (max ' + action.maxPerPerson + ' ' + t('action.per-person') + ')' : '');
                                            if (stepperEl) stepperEl.style.display = 'block';
                                            var submitBtn = document.getElementById('engage-submit-btn');
                                            if (submitBtn && !submitBtn.disabled) submitBtn.textContent = t('engage.sign-for') + ' 1 ' + action.engagementUnit;
                                        } else {
                                            _engageUnit = null;
                                            _engageMaxPerPerson = null;
                                            _engageQty = 1;
                                            if (stepperEl) stepperEl.style.display = 'none';
                                        }
                                        const signedCount = getActionSignedCount(action);
                                        signedEl.textContent = (action.engagementUnit ? t('action.units-engaged') + ' : ' : t('action.engaged-label') + ' : ') + signedCount + (action.engagementUnit ? ' ' + action.engagementUnit : '');
                                        document.getElementById('engage-action-title').textContent = formatEngageCommitment(actionTitle, action.peopleNeeded);
                                        // Show paid badge
                                        var paidBadge = document.getElementById('engage-paid-badge');
                                        if (paidBadge) {
                                            if (action.isPaid) {
                                                paidBadge.style.display = 'inline-block';
                                                paidBadge.innerHTML = '💰 ' + escapeHtml(action.payDescription || t('action.paid'));
                                            } else {
                                                paidBadge.style.display = 'none';
                                            }
                                        }
                                        // Block engagement if threshold met and no extra signers
                                        if (signedCount >= (action.peopleNeeded || 0) && !action.allowExtraSigners) {
                                            document.getElementById('engage-submit-btn').disabled = true;
                                            document.getElementById('engage-submit-btn').textContent = t('action.threshold-met');
                                            document.getElementById('engage-submit-btn').style.background = '#ccc';
                                            var errEl = document.getElementById('engage-error');
                                            errEl.textContent = t('engage.threshold-closed');
                                            errEl.style.color = '#2e7d32';
                                        }
                                        // Check action dependency (dep: format) - warning only, no blocking
                                        if (action.actionDependance && action.actionDependance.startsWith('dep:')) {
                                            var depId = action.actionDependance.substring(4);
                                            var depAction = project.Actions.find(function(a) { return a.id === depId; });
                                            if (depAction) {
                                                var depSigned = getActionSignedCount(depAction);
                                                if (depSigned === 0) {
                                                    var depErr = document.getElementById('engage-error');
                                                    depErr.innerHTML = t('engage.dependency-warning') + " <b>" + escapeHtml(depAction.title) + "</b>. Engagez-vous d'abord pour la livraison !";
                                                    depErr.style.color = '#e65100';
                                                }
                                            }
                                        }
                                        // Show address field for home actions
                                        var addrGroup = document.getElementById('engage-address-group');
                                        if (addrGroup) {
                                            if (action.actionLocation === 'home') {
                                                addrGroup.style.display = 'block';
                                            } else {
                                                addrGroup.style.display = 'none';
                                            }
                                        }
                                    } else {
                                        contentEl.textContent = actionTitle;
                                        var addrGroup = document.getElementById('engage-address-group');
                                        if (addrGroup) addrGroup.style.display = 'none';
                                        var stepperEl = document.getElementById('engage-unit-stepper');
                                        if (stepperEl) stepperEl.style.display = 'none';
                                    }
                                } else {
                                    contentEl.textContent = actionTitle;
                                }
                            } catch(e) {
                                contentEl.textContent = actionTitle;
                                var stepperEl = document.getElementById('engage-unit-stepper');
                                if (stepperEl) stepperEl.style.display = 'none';
                            }
                        })();
                    } else {
                        contentEl.textContent = actionTitle;
                        var stepperEl = document.getElementById('engage-unit-stepper');
                        if (stepperEl) stepperEl.style.display = 'none';
                    }
            
                    if (currentUser && currentUser.email) {
                        document.getElementById('engage-email').value = currentUser.email;
                        document.getElementById('engage-signup-fields').style.display = 'none';
                    } else {
                        document.getElementById('engage-email').value = '';
                        document.getElementById('engage-signup-fields').style.display = 'block';
                    }
                    document.getElementById('engage-info').style.display = 'block';
                }

                async function handleEngageSubmit(e) {
                    e.preventDefault();
                    const email = document.getElementById('engage-email').value.trim();
                    const errEl = document.getElementById('engage-error');
                    const submitBtn = document.getElementById('engage-submit-btn');
                    errEl.textContent = '';
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Envoi en cours...';

                    try {
                        let token = authToken;
                
                        // If not logged in, must create account first
                        if (!token) {
                            const username = document.getElementById('engage-username').value.trim();
                            const password = document.getElementById('engage-password').value;
                            if (!username || username.length < 2) {
                                errEl.textContent = t('msg.pseudo-min');
                                submitBtn.disabled = false;
                                submitBtn.textContent = `Signer`;
                                return;
                            }
                            if (!password || password.length < 8) {
                                errEl.textContent = t('msg.password-min');
                                submitBtn.disabled = false;
                                submitBtn.textContent = `Signer`;
                                return;
                            }
                    
                            // Create account
                            const signupRes = await fetch(`${API}/user/sign-up`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ username, email, password, language: 'fr' })
                            });
                            const signupData = await signupRes.json();
                            if (!signupRes.ok) {
                                errEl.textContent = signupData.message || t('msg.signup-error');
                                submitBtn.disabled = false;
                                submitBtn.textContent = `Signer`;
                                return;
                            }
                    
                            // Now login to get token
                            const loginRes = await fetch(`${API}/user/log-in`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ email, password })
                            });
                            const loginData = await loginRes.json();
                            if (!loginRes.ok) {
                                errEl.textContent = t('msg.signup-login-error');
                                submitBtn.disabled = false;
                                submitBtn.textContent = `Signer`;
                                return;
                            }
                            token = loginData.token;
                            authToken = token;
                            localStorage.setItem('wikiaction_token', token);
                            currentUser = loginData.user || { email, username };
                            updateNav();
                        }
                
                        // Sign the action
                        const signRes = await fetch(`${API}/userAction/signOrUnsignActions`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${token}`
                            },
                            body: JSON.stringify({ actionsData: [{ id: engageActionId, isSigned: true, postalAddress: document.getElementById('engage-address') ? document.getElementById('engage-address').value.trim() || null : null, quantity: _engageUnit ? _engageQty : 1 }] })
                        });
                        const signData = await signRes.json();
                        if (signRes.ok) {
                            // Le seuil ne compte que les comptes dont l'adresse est prouvee :
                            // un nouvel inscrit doit l'apprendre tout de suite, sinon il croit
                            // son engagement acquis alors qu'il ne compte pas encore.
                            var _nonVerifie = !!(currentUser && currentUser.emailVerified === false);
                            toast(_nonVerifie ? '📧 ' + t('engage.confirm-email-needed') : '🎉 ' + t('engage.confirmed'), 'success', _nonVerifie ? 10000 : 3000);
                            setTimeout(() => { var ed = sessionStorage.getItem("engage_data"); if (ed) { try { var d = JSON.parse(ed); if (d.projectId) { viewProject(d.projectId); return; } } catch(e) {} } history.back(); }, _nonVerifie ? 10000 : 2000);
                        } else {
                            errEl.textContent = signData.message || t('msg.engage-error');
                            submitBtn.disabled = false;
                            submitBtn.textContent = `Signer`;
                        }
                    } catch (err) {
                        errEl.textContent = 'Erreur de connexion au serveur';
                        submitBtn.disabled = false;
                        submitBtn.textContent = `Signer`;
                    }
                }

        // ========== BUBBLE CHART (DOM-based) ==========
        let bubbleProjects = [];
        let bubbleAnimId;
@@INCLUDE:parts/js/bubbles.js@@        async function showProjectSigners(projectId, isOwner) {
            window._currentSignersProjectId = projectId;
            window._isProjectOwner = isOwner || false;
            // Show loading overlay
            const overlay = document.createElement('div');
            overlay.className = 'signers-overlay';
            overlay.id = 'signers-overlay';
            overlay.innerHTML = `<div class="signers-modal"><p style="text-align:center;color:var(--gray)">...</p></div>`;
            overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
            document.body.appendChild(overlay);

            try {
                const res = await fetch(`${API}/userAction/projectSigners?projectId=${projectId}`, {
                    headers: { 'Authorization': 'Bearer ' + authToken }
                });
                if (!res.ok) {
                    const err = await res.json();
                    overlay.querySelector('.signers-modal').innerHTML = `<p style="color:red;text-align:center">${err.message || 'Erreur'}</p><button class="signers-close" onclick="document.getElementById('signers-overlay').remove()">✕</button>`;
                    return;
                }
                const data = await res.json();
                const signers = data.signers || [];

                let html = `<button class="signers-close" onclick="document.getElementById('signers-overlay').remove()">✕</button>`;
                html += `<h3>${t('project.signers-title') || 'Personnes engagées'} (${signers.length})</h3>`;
                var notRealizedCount = signers.filter(function(s) {
                    return s.actions && s.actions.some(function(a) { return typeof a === 'object' && !a.realized && !a.validatedBy; });
                }).length;
                if (window._isProjectOwner && notRealizedCount > 0) {
                    html += '<button id="remind-btn" onclick="sendRealizationReminder(\'' + projectId + '\')" style="display:inline-flex;align-items:center;gap:6px;margin:8px 0;padding:8px 16px;background:#fdf0d5;color:#8a6d2e;border:1px solid #DDA965;border-radius:8px;cursor:pointer;font-size:0.85rem;font-weight:600">\ud83d\udce7 Relancer ' + notRealizedCount + ' non-confirme(s)</button>';
                }


                if (signers.length === 0) {
                    html += `<div class="signers-empty">${t('project.no-signers') || 'Aucun signataire'}</div>`;
                } else {
                    const projectTitle = data.projectTitle || '';
                    signers.forEach(s => {
                        const d = new Date(s.signedAt);
                        const dateStr = d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
                        const credPct = Math.round((s.credibilityScore || 1) * 100);
                        const credColor = credPct >= 85 ? '#8BC34A' : (credPct >= 65 ? '#E8BB6E' : '#B18E96');
                        
                        // Build actions list with validation badges
                        let actionsHtml = '';
                        if (s.actions && s.actions.length > 0) {
                            actionsHtml = '<div style="margin-top:4px">';
                            s.actions.forEach(act => {
                                const actTitle = typeof act === 'string' ? act : act.title;
                                const actId = typeof act === 'object' ? act.actionId : null;
                                const realized = typeof act === 'object' ? act.realized : false;
                                const vBy = typeof act === 'object' ? act.validatedBy : null;
                                const vAt = typeof act === 'object' ? act.validatedAt : null;
                                
                                let badge = '';
                                if (vBy) {
                                    badge = '<span style="font-size:0.7rem;background:#e8f5e9;color:#2e7d32;padding:1px 6px;border-radius:8px;margin-left:4px">✅ ' + t('validation.validated') + '</span>';
                                } else if (realized) {
                                    badge = '<span style="font-size:0.7rem;background:#fff3e0;color:#e65100;padding:1px 6px;border-radius:8px;margin-left:4px">🟠 ' + t('validation.declared') + '</span>';
                                    // Show validate button only if action is triggered (immediate or threshold reached)
                                    const isTriggered = typeof act === 'object' ? act.isTriggered : false;
                                    if (actId && authToken && isTriggered) {
                                        badge += ' <button onclick="validateEngagement(\'' + actId + '\', ' + s.id + ')" style="font-size:0.65rem;background:var(--gold-light,#fdf0d5);color:var(--gold-dark,#8a6d2e);border:1px solid var(--gold);border-radius:4px;padding:1px 6px;cursor:pointer;margin-left:2px">✓ Valider</button>';
                                    }
                                } else {
                                    badge = '<span style="font-size:0.7rem;background:#f5f5f5;color:#888;padding:1px 6px;border-radius:8px;margin-left:4px">🟡 ' + t('validation.engaged') + '</span>';
                                }
                                
                                actionsHtml += '<div style="font-size:0.75rem;color:var(--gray);margin-left:8px;line-height:1.6">• ' + escapeHtml(actTitle) + badge + '</div>';
                            });
                            actionsHtml += '</div>';
                        }
                        
                        html += '<div class="signer-row" style="flex-wrap:wrap"><div style="display:flex;align-items:center;gap:6px"><span class="signer-name" style="cursor:pointer;text-decoration:underline;text-decoration-color:var(--gold)" onclick="viewProfile(' + s.id + ')">' + getBotIcon(s) + s.username + '</span><span class="signer-cred" style="font-size:0.75rem;padding:2px 8px;border-radius:10px;background:' + credColor + ';color:white">' + credPct + '%</span><span class="signer-date">' + dateStr + '</span></div>' + actionsHtml + '</div>';
                    });
                }

                overlay.querySelector('.signers-modal').innerHTML = html;
            } catch (err) {
                console.error('showProjectSigners error:', err);
                overlay.querySelector('.signers-modal').innerHTML = `<p style="color:red;text-align:center">${err.message}</p><button class="signers-close" onclick="document.getElementById('signers-overlay').remove()">✕</button>`;
            }
        }


        
        // ========== ACTION SIGNERS MODAL ==========
        async function showActionSigners(actionId) {
            const overlay = document.createElement('div');
            overlay.className = 'signers-overlay';
            overlay.id = 'signers-overlay';
            overlay.innerHTML = `<div class="signers-modal"><p style="text-align:center;color:var(--gray)">...</p></div>`;
            overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
            document.body.appendChild(overlay);

            try {
                const res = await fetch(`${API}/userAction/actionSigners?actionId=${actionId}`, {
                    headers: authToken ? { 'Authorization': 'Bearer ' + authToken } : {}
                });
                if (!res.ok) {
                    const err = await res.json();
                    overlay.querySelector('.signers-modal').innerHTML = `<p style="color:red;text-align:center">${err.message || 'Erreur'}</p><button class="signers-close" onclick="document.getElementById('signers-overlay').remove()">✕</button>`;
                    return;
                }
                const data = await res.json();
                const signers = data.signers || [];
                const actionTitle = data.actionTitle || '';

                let html = `<button class="signers-close" onclick="document.getElementById('signers-overlay').remove()">✕</button>`;
                html += `<h3>${actionTitle} — ${signers.length} ${signers.length === 1 ? t('action.engaged-singular') : t('action.engaged')}</h3>`;

                if (signers.length === 0) {
                    html += `<div class="signers-empty">${t('project.no-signers') || 'Aucun engagé'}</div>`;
                } else {
                    const isLaunched = data.isLaunched || false;
                    const projectCreatorId = data.projectCreatorId;
                    signers.forEach(s => {
                        const d = new Date(s.signedAt);
                        const dateStr = d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
                        const credPct = Math.round((s.credibilityScore || 1) * 100);
                        const credColor = credPct >= 85 ? '#8BC34A' : (credPct >= 65 ? '#E8BB6E' : '#B18E96');
                        
                        let statusBadge = '';
                        if (isLaunched) {
                            if (s.validatedBy) {
                                statusBadge = '<span style="font-size:0.7rem;background:#e8f5e9;color:#2e7d32;padding:1px 6px;border-radius:8px;margin-left:4px">✅ Validé</span>';
                            } else if (s.realized) {
                                statusBadge = '<span style="font-size:0.7rem;background:#fff3e0;color:#e65100;padding:1px 6px;border-radius:8px;margin-left:4px">🟠 Déclaré</span>';
                                if (authToken && actionId) {
                                    statusBadge += ' <button onclick="validateEngagement(\'' + actionId + '\', ' + s.id + ')" style="font-size:0.65rem;background:var(--gold-light,#fdf0d5);color:var(--gold-dark,#8a6d2e);border:1px solid var(--gold);border-radius:4px;padding:1px 6px;cursor:pointer">✓ Valider</button>';
                                }
                            } else {
                                statusBadge = '<span style="font-size:0.7rem;background:#f5f5f5;color:#888;padding:1px 6px;border-radius:8px;margin-left:4px">🟡 Engagé</span>';
                            }
                        }
                        
                        html += '<div class="signer-row"><span class="signer-name" style="cursor:pointer;text-decoration:underline;text-decoration-color:var(--gold)" onclick="viewProfile(' + s.id + ')">' + getBotIcon(s) + s.username + '</span><span class="signer-cred" style="font-size:0.75rem;padding:2px 8px;border-radius:10px;background:' + credColor + ';color:white;margin-left:6px">' + credPct + '%</span>' + statusBadge + '<span class="signer-date">' + dateStr + '</span></div>';
                    });
                }

                overlay.querySelector('.signers-modal').innerHTML = html;
            } catch (err) {
                console.error('showActionSigners error:', err);
                overlay.querySelector('.signers-modal').innerHTML = `<p style="color:red;text-align:center">${err.message}</p><button class="signers-close" onclick="document.getElementById('signers-overlay').remove()">✕</button>`;
            }
        }

function openChatWithSigner(userId, username, projectName, actionsList) {
            // Close the signers modal
            const overlay = document.getElementById('signers-overlay');
            if (overlay) overlay.remove();
            // Store context for chat header
            window._chatContext = projectName ? (projectName + (actionsList ? ' — ' + actionsList : '')) : '';
            // Navigate to dashboard / account page
            navigate('account');
            // Switch to Messages tab
            setTimeout(() => {
                switchDashTab('messages');
                // Open the chat with this user
                msgOpenChat(userId, username);
            }, 300);
        }

        // ========== EFFICIENCY GAUGE ==========
        // ===== Arborescence : ou se situe ce projet, et ce qu'il comprend =====
        async function loadProjectHierarchy(projectId, project) {
            const box = document.getElementById('hier-block');
            if (!box) return;
            // 1. chaine d'ancetres (remontee, 6 niveaux max, silencieuse si non publie)
            const chain = [];
            let cursor = project, guard = 0;
            while (cursor && cursor.ParentProject && guard++ < 6) {
                chain.unshift({ id: cursor.ParentProject.id, title: cursor.ParentProject.title });
                try {
                    const r = await fetch(`${API}/project/readOneProjectById/${cursor.ParentProject.id}`);
                    if (!r.ok) break;
                    const d = await r.json();
                    cursor = d.project;
                } catch (e) { break; }
            }
            // 2. descendants + chiffres de la branche
            let tree = null;
            try {
                const r = await fetch(`${API}/project/tree/${projectId}`);
                if (r.ok) tree = await r.json();
            } catch (e) {}
            const children = (tree && tree.children) || [];
            // 3. remplir les cartes de sous-projets (jusqu'ici vides : "—" / "Chargement...")
            children.forEach(function(c) {
                const pctEl = document.getElementById('sub-pct-' + c.id);
                const infoEl = document.getElementById('sub-info-' + c.id);
                const barEl = document.getElementById('sub-bar-' + c.id);
                if (pctEl) pctEl.textContent = c.percentage + '%';
                if (infoEl) infoEl.textContent = c.directEngaged + ' / ' + c.totalThreshold + ' ' + (t('project.threshold') || 'seuil').toLowerCase();
                if (barEl) barEl.style.width = Math.min(100, c.percentage) + '%';
            });
            const _linkBtn = document.getElementById('net-link-' + projectId);
            if (!chain.length && !children.length) {
                if (_linkBtn) _linkBtn.style.display = 'none';
                return;
            }
            if (_linkBtn) _linkBtn.style.display = '';
            // 4. bandeau
            let html = '<div class="hier-inner">';
            if (chain.length) {
                html += '<span class="hier-crumb">' + t('project.hierarchy-part-of') + ' : ' +
                    chain.map(function(a) { return '<a href="' + basePath + avecLangue('/projets/' + a.id) + '">' + escapeHtml(a.title) + '</a>'; }).join(' <span class="hier-sep">›</span> ') +
                    ' <span class="hier-sep">›</span> <strong>' + escapeHtml(project.title) + '</strong></span>';
            }
            if (children.length) {
                html += '<span class="hier-agg">' + (chain.length ? '<span class="hier-sep">|</span> ' : '') +
                    t('project.hierarchy-contains', { n: children.length }) + '</span>';
            }
            if (tree && tree.totalThreshold) {
                html += '<span class="hier-agg"><span class="hier-sep">|</span> ' +
                    t('project.hierarchy-branch', { engaged: tree.totalEngaged, threshold: tree.totalThreshold, pct: tree.percentage }) + '</span>';
            }
            html += '</div>';
            box.innerHTML = html;
            box.style.display = '';
        }

        function updateEfficiencyGauge(projectId, totalSigned, totalNeeded, forceGreen, actionsMet, actionsTotal, unitLabel) {
            const inner = document.getElementById(`eff-inner-${projectId}`);
            const text = document.getElementById(`eff-text-${projectId}`);
            if (!inner || !text) return;

            // Priorite a la progression par action ; repli sur la somme si non fournie
            const ratio = (typeof actionsTotal === 'number' && actionsTotal > 0)
                ? Math.min(1, actionsMet / actionsTotal)
                : (totalNeeded > 0 ? Math.min(1, totalSigned / totalNeeded) : 0);
            const pct = Math.round(ratio * 100);
            const outer = inner.parentElement;
            let outerSize = outer ? outer.offsetWidth : 0;
            // Fallback: if not rendered yet or too large on mobile, use expected size
            if (!outerSize || outerSize > 200 && window.innerWidth <= 1500) outerSize = 180;
            if (!outerSize) outerSize = 270; // desktop fallback
            const maxSize = outerSize - 12;
            const innerSize = totalNeeded > 0 ? Math.max(10, Math.round(maxSize * ratio)) : 10;

            inner.style.width = innerSize + 'px';
            inner.style.height = innerSize + 'px';

            // Palette: blue-grey(0%) → gold(100%) → green(seuil franchi)
            let gaugeColor = colorForBubble(Math.min(ratio, 1)).fill;
            inner.style.background = gaugeColor;
            // Add 2px border matching palette
            inner.style.border = '2px solid rgba(0,0,0,0.15)';

            const displaySigned = Math.round(totalSigned);
            if (typeof actionsTotal === 'number' && actionsTotal > 0) {
                text.innerHTML = `<strong>${actionsMet}</strong> / ${actionsTotal} ${t('project.actions-triggered')}<br>`
                    + `<span style="font-size:0.75rem;color:var(--gray)">${displaySigned} ${t('home.bubble-engaged')} \u00b7 ${pct}%</span>`;
            } else {
                // Quand le seuil est une quantite (hectares, tonnes, arbres), la
                // jauge doit dire l'unite : « 4 606 ha / 1 280 000 ha », et non
                // « engagés », qui laisserait croire a un nombre de personnes.
                const _mesure = unitLabel || t('home.bubble-engaged');
                text.innerHTML = `<strong>${displaySigned}</strong> / ${totalNeeded} ${_mesure}<br><span style="font-size:0.75rem;color:var(--gray)">${t('project.threshold')} : ${pct}%</span>`;
            }
        }

        // Share on Facebook: native app on mobile, web fallback on desktop
        function shareOnFacebook(url) {
            var encodedUrl = encodeURIComponent(url);
            var webUrl = 'https://www.facebook.com/sharer/sharer.php?u=' + encodedUrl;
            var isMobile = window.innerWidth <= 1500;
            if (isMobile) {
                // Try Messenger app first (fb-messenger://share?link=URL)
                var messengerUrl = 'fb-messenger://share?link=' + encodedUrl;
                window.location.href = messengerUrl;
                // If app not installed, fallback to web after 500ms
                setTimeout(function() {
                    window.open(webUrl, 'share', 'width=600,height=400');
                }, 500);
            } else {
                // Desktop: standard web sharer
                window.open(webUrl, 'share', 'width=600,height=400');
            }
        }

        // ========== MY ACCOUNT ==========
        /* === FORUM PAGE === */
        let currentForumProjectId = null;
        let currentSort = "date";
        var dashSortDir = -1;
        let bubbleScopeFilter = ['all'];

        async function setBubbleScope(scope) {
            if (scope === 'all') {
                // Reset to 'all' - deselect everything else
                bubbleScopeFilter = ['all'];
                document.querySelectorAll('.scope-btn').forEach(function(btn) { btn.classList.remove('active-scope'); });
                document.getElementById('scope-btn-all').classList.add('active-scope');
            } else {
                // Toggle this scope in/out of the filter array
                var idx = bubbleScopeFilter.indexOf(scope);
                if (idx > -1) {
                    bubbleScopeFilter.splice(idx, 1);
                } else {
                    bubbleScopeFilter.push(scope);
                }
                // Remove 'all' if we have specific scopes selected
                var allIdx = bubbleScopeFilter.indexOf('all');
                if (allIdx > -1 && bubbleScopeFilter.length > 1) {
                    bubbleScopeFilter.splice(allIdx, 1);
                }
                // If nothing selected, fall back to 'all'
                if (bubbleScopeFilter.length === 0) {
                    bubbleScopeFilter = ['all'];
                }
                // Update button states
                var scopes = ['local','regional','national','international','mondiale'];
                scopes.forEach(function(s) {
                    var btn = document.getElementById('scope-btn-' + s);
                    if (btn) {
                        if (bubbleScopeFilter.includes(s)) {
                            btn.classList.add('active-scope');
                        } else {
                            btn.classList.remove('active-scope');
                        }
                    }
                });
                // Update 'all' button
                var allBtn = document.getElementById('scope-btn-all');
                if (allBtn) {
                    if (bubbleScopeFilter.includes('all')) {
                        allBtn.classList.add('active-scope');
                    } else {
                        allBtn.classList.remove('active-scope');
                    }
                }
            }
            loadBubbleProjects();
        }

        // Auto-detect location via IP and pre-select local/regional checkboxes
        (async function detectLocation() {
            try {
                const res = await fetch('https://ipapi.co/json/');
                const geo = await res.json();
                if (geo.city) {
                    window._detectedCity = geo.city;
                    window._detectedRegion = geo.region;
                    window._detectedCountry = geo.country_name;
                    // Auto-select Local and uncheck All — don't reload, initBubbles handles first render
                    var allBtn = document.getElementById('scope-btn-all');
                    if (allBtn) allBtn.classList.remove('active-scope');
                    var localBtn = document.getElementById('scope-btn-local');
                    if (localBtn) localBtn.classList.add('active-scope');
                    bubbleScopeFilter = ['local'];
                }
            } catch(e) {
                // IP detection failed — keep default 'all'
            }
        })();

        function navigateForum(projectId) {
            currentForumProjectId = projectId;
            navigate('forum');
            const route = basePath + avecLangue('/forum/' + projectId);
            history.pushState({ page: 'forum', projectId }, '', route);
            loadForumPage(projectId);
        }

        function navigateBackFromForum() {
            if (currentForumProjectId) {
                viewProject(currentForumProjectId);
                history.pushState({ page: 'project-detail', projectId: currentForumProjectId }, '', basePath + pageRoutes['project-detail'] + '/' + currentForumProjectId);
            } else {
                navigate('projects');
            }
        }

        async function loadForumPage(projectId) {
            currentForumProjectId = projectId;
            
            // Input row visibility now handled after API response (preview check)
            
            // Load project title
            try {
                const pr = await fetch(`${API}/project/readOneProjectById/${projectId}`, { headers: authToken ? { Authorization: "Bearer " + authToken } : {} });
                const pd = await pr.json();
                const pdata = pd.project || pd;
                document.getElementById('forum-project-title').textContent = pdata.title || '';
            } catch(e) {}
            
            const topList = document.getElementById('forum-top-list');
            const recentList = document.getElementById('forum-recent-list');
            topList.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
            recentList.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
            
            try {
                const typeParam = currentForumTab !== 'all' ? '?type=' + currentForumTab : '';
                const fetchHeaders = authToken ? { Authorization: "Bearer " + authToken } : {};
                const res = await fetch(`${API}/comments/${projectId}${typeParam}`, { headers: fetchHeaders });
                const rawData = await res.json();
                
                // Detect preview vs full access
                const isPreview = !Array.isArray(rawData) && rawData.preview === true;
                const comments = isPreview ? rawData.comments : rawData;
                const forumTotal = isPreview ? rawData.total : comments.length;
                const isForumEngaged = !isPreview; // full access = engaged
                
                // Show/hide input row: only if engaged
                const inputRow = document.getElementById('forum-input-row');
                const forumTabs = document.getElementById('forum-tabs');
                if (inputRow) inputRow.style.display = isForumEngaged ? (authToken ? 'flex' : 'none') : 'none';
                
                // Build comment HTML helper
                function renderComment(c, showVotes) {
                    const score = (c.upvotes || 0) - (c.downvotes || 0);
                    const userVote = authToken ? (c.CommentVotes || []).find(v => v.userId === currentUser?.id) : null;
                    const myVote = userVote ? userVote.value : 0;
                    return `
                        <div class="comment-card">
                            <div style="display:flex;justify-content:space-between;align-items:start;gap:0.5rem">
                                <div style="flex:1">
                                    <strong style="color:var(--dark);cursor:pointer;text-decoration:underline" onclick="viewProfile('${c.User?.id || ''}')">${getBotIcon(c.User)}${escapeHtml(c.User?.username || 'Anonyme')}</strong>
                                    <span style="font-size:0.7rem;color:var(--gray);margin-left:0.5rem">${new Date(c.createdAt).toLocaleDateString(getLocale())}</span>
                                    ${isForumEngaged && currentUser && currentUser.id === c.User?.id ? `<button onclick="deleteForumComment('${c.id}')" style="background:none;border:none;color:var(--danger);cursor:pointer;font-size:0.75rem;padding:0;margin-left:0.5rem" title="${t('forum.delete')}">✕</button>` : ''}
                                    ${c.type === 'resource' ? '<span style="display:inline-block;background:var(--gold-light);color:var(--gold-dark);font-size:0.7rem;font-weight:600;padding:0.1rem 0.5rem;border-radius:8px;margin-bottom:0.2rem">📎 Ressource</span>' : ''}
                                    <p style="margin-top:0.3rem;color:var(--dark-2)">${renderForumContent(escapeHtml(c.content))}</p>
                                </div>
                                ${showVotes && authToken ? `
                                <div class="vote-cell">
                                    <button class="vote-btn" style="color:${myVote===1?'var(--success)':'var(--gray)'}" onclick="handleForumVote('${c.id}', 1)">▲</button>
                                    <span style="font-weight:600;font-size:0.85rem;color:${score>0?'var(--success)':score<0?'var(--danger)':'var(--gray)'}">${score}</span>
                                    <button class="vote-btn" style="color:${myVote===-1?'var(--danger)':'var(--gray)'}" onclick="handleForumVote('${c.id}', -1)">▼</button>
                                </div>` : (!showVotes && (c.upvotes||c.downvotes) ? `
                                <div style="text-align:right">
                                    <span style="font-weight:600;font-size:0.8rem;color:var(--gray)">${score > 0 ? '+' : ''}${score}</span>
                                </div>` : '')}
                            </div>
                        </div>`;
                }
                
                // Preview lock message
                function previewLock() {
                    return `
                        <div style="text-align:center;padding:1.5rem 1rem;background:var(--warm-2);border-radius:var(--radius);border:1px dashed var(--gold-light);margin-top:0.5rem">
                            <div style="font-size:1.5rem;margin-bottom:0.5rem">🔒</div>
                            <p style="font-size:0.9rem;color:var(--dark-2);margin-bottom:0.8rem">
                                <strong>${forumTotal} arguments</strong> dans ce forum.<br>
                                Engagez-vous sur au moins une action pour accéder au débat complet, voter et partager des ressources.
                            </p>
                            <button class="btn btn-primary btn-small" href="${basePath}${avecLangue('/projets/' + projectId)}" onclick="event.preventDefault();viewProject('${projectId}')">Voir les actions du projet →</button>
                        </div>`;
                }
                
                if (!comments.length) {
                    const empty = `<p style="color:var(--gray);text-align:center;padding:1rem">' + t('forum.no-arguments') + '</p>`;
                    topList.innerHTML = empty + (isPreview ? previewLock() : '');
                    recentList.innerHTML = empty;
                } else {
                    // Left: top voted
                    const topVoted = [...comments].sort((a, b) => {
                        const sa = (a.upvotes||0)-(a.downvotes||0);
                        const sb = (b.upvotes||0)-(b.downvotes||0);
                        return sb - sa;
                    });
                    topList.innerHTML = topVoted.map(c => renderComment(c, isForumEngaged)).join('') + (isPreview ? previewLock() : '');
                    
                    // Right: most recent
                    const recent = [...comments].sort((a, b) => 
                        new Date(b.createdAt) - new Date(a.createdAt)
                    );
                    recentList.innerHTML = recent.map(c => renderComment(c, isForumEngaged)).join('');
                }
            } catch (e) {
                topList.innerHTML = '<p style="color:var(--gray)">'+t('stats.error')+'.</p>';
                recentList.innerHTML = '<p style="color:var(--gray)">'+t('stats.error')+'.</p>';
            }
        }

        async function handleForumVote(commentId, value) {
            if (!authToken) { navigate('login'); return; }
            try {
                const res = await fetch(`${API}/comments/vote`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ commentId, value })
                });
                const data = await res.json();
                if (res.ok && currentForumProjectId) {
                    loadForumPage(currentForumProjectId);
                } else {
                    toast(data.message || t('msg.vote-error'), 'error');
                }
            } catch (e) {
                toast(t('common.error') + ' : ' + e.message, 'error');
            }
        }

        async function deleteForumComment(commentId) {
            if (!authToken) { navigate('login'); return; }
            if (!confirm(t('forum.confirm-delete') || 'Supprimer cet argument ?')) return;
            try {
                const res = await fetch(`${API}/comments/${commentId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${authToken}` }
                });
                const data = await res.json();
                if (res.ok && currentForumProjectId) {
                    loadForumPage(currentForumProjectId);
                    toast(data.message, 'success');
                } else {
                    toast(data.message || t('msg.delete-error'), 'error');
                }
            } catch (e) {
                toast(t('common.error') + ' : ' + e.message, 'error');
            }
        }

        async function postForumComment() {
            if (!authToken || !currentForumProjectId) { navigate('login'); return; }
            const input = document.getElementById('forum-input');
            if (!input) { toast('Champ introuvable', 'error'); return; }
            const content = input.value.trim();
            if (content.length < 10) { toast(t('forum.argument-too-short', { n: content.length }), 'error'); return; }
            
            try {
                const res = await fetch(`${API}/comments/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ projectId: currentForumProjectId, content, type: document.getElementById('forum-type-select')?.value || 'discussion' })
                });
                const data = await res.json();
                if (res.ok) {
                    input.value = '';
                    toast(data.comment?.status === 'Pending' ? t('forum.argument-pending') : t('forum.argument-published'), 'success');
                    loadForumPage(currentForumProjectId);
                } else {
                    toast(data.message || 'Erreur', 'error');
                }
            } catch (e) {
                toast(t('common.error') + ' : ' + e.message, 'error');
            }
        }        async function unsignAction(actionId) {
            if (!authToken) return;
            try {
                const res = await fetch(`${API}/userAction/signOrUnsignActions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ actionsData: [{ id: actionId, isSigned: false }] })
                });
                if (res.ok) {
                    toast(t('msg.unengaged'), 'success');
                    loadMyEngagements(); // refresh
                } else {
                    toast(t('msg.unengage-error'), 'error');
                }
            } catch (e) {
                toast(t('msg.server-error'), 'error');
            }
        }

        async function unsignActionInProject(actionId, projectId) {
            if (!authToken) return;
            try {
                const res = await fetch(`${API}/userAction/signOrUnsignActions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ actionsData: [{ id: actionId, isSigned: false }] })
                });
                if (res.ok) {
                    toast(t('msg.unengaged'), 'success');
                    viewProject(projectId);
                } else {
                    toast(t('msg.unengage-error'), 'error');
                }
            } catch (e) {
                toast(t('msg.server-error'), 'error');
            }
        }

        async function unsignActionInProject(actionId, projectId) {
            if (!authToken) return;
            try {
                const res = await fetch(`${API}/userAction/signOrUnsignActions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ actionsData: [{ id: actionId, isSigned: false }] })
                });
                if (res.ok) {
                    toast(t('msg.unengaged'), 'success');
                    viewProject(projectId);
                } else {
                    toast(t('msg.unengage-error'), 'error');
                }
            } catch (e) {
                toast(t('msg.server-error'), 'error');
            }
        }

        let myProjects = [];
        let myEngagements = [];

        async function loadAccount() {
            if (!authToken) { navigate('login'); return; }
            // Default tab is calendar — only load that
            loadMyCalendar();
            // Load credibility badge
            fetch(`${API}/user/user-data`, { headers: { 'Authorization': 'Bearer ' + authToken } })
                .then(r => r.json())
                .then(d => {
                    // credibility badge removed — already in profile
                }).catch(() => {});
        }


        function generateCalendarLinks(action) {
            const title = (action.projectTitle ? action.projectTitle + ': ' : '') + (action.title || '');
            const details = action.projectTitle ? t('project.word') + ' : ' + action.projectTitle + '\nWikiaction.org' : 'Wikiaction.org';
            
            let startDate, endDate;
            if (action.actionType === 'repeated' && action.actionDays && action.actionDays.length > 0) {
                const today = new Date();
                today.setHours(0,0,0,0);
                const todayDay = today.getDay() || 7;
                for (let offset = 0; offset <= 7; offset++) {
                    const checkDay = ((todayDay + offset - 1) % 7) + 1;
                    if (action.actionDays.includes(checkDay)) {
                        startDate = new Date(today);
                        startDate.setDate(today.getDate() + offset);
                        break;
                    }
                }
            } else {
                startDate = new Date(action.start || action.end);
            }
            if (!startDate || isNaN(startDate.getTime())) return null;
            
            endDate = new Date(startDate);
            endDate.setHours(startDate.getHours() + 1);
            
            const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
            const gcal = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
                + '&text=' + encodeURIComponent(title)
                + '&dates=' + fmt(startDate) + '/' + fmt(endDate)
                + '&details=' + encodeURIComponent(details);
            const outlook = 'https://outlook.live.com/calendar/0/deeplink/compose'
                + '?subject=' + encodeURIComponent(title)
                + '&startdt=' + startDate.toISOString()
                + '&enddt=' + endDate.toISOString()
                + '&body=' + encodeURIComponent(details)
                + '&allday=false';
            
            const ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Wikiaction//EN\r\n'
                + 'BEGIN:VEVENT\r\n'
                + 'DTSTART:' + fmt(startDate) + '\r\n'
                + 'DTEND:' + fmt(endDate) + '\r\n'
                + 'SUMMARY:' + title + '\r\n'
                + 'DESCRIPTION:' + details + '\r\n'
                + 'END:VEVENT\r\nEND:VCALENDAR';
            
            return { gcal, outlook, ics, title };
        }
