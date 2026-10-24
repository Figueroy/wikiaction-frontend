
        // Plafond d'affichage des blocs Problème et Solution.
        // Pourquoi un plafond d'affichage et non une limite de saisie : les deux
        // blocs sont cote a cote, donc deux hauteurs tres inegales cassent la mise
        // en page. Mesure sur les 134 projets : a 1500 caracteres, ce qui depasserait
        // est a 55 % de la prose (verifie par Jev : sur 17 portions, 7 de la prose
        // pure, 6 des melanges, 4 des donnees). Couper en base detruirait ce texte ;
        // le plafond d'affichage le garde et le rend consultable.
        // Une modification de PROSE_LIMIT doit rester alignee avec la limite du
        // compteur du wizard (voir CP_PROSE_LIMIT dans wizard-and-actions.js).
        var PROSE_LIMIT = 1500;

        function splitProse(texte) {
            if (!texte || texte.length <= PROSE_LIMIT) return null;
            // Coupe sur une frontiere naturelle : fin de ligne, sinon espace.
            var coupe = texte.lastIndexOf('\n', PROSE_LIMIT);
            if (coupe < PROSE_LIMIT * 0.6) coupe = texte.lastIndexOf(' ', PROSE_LIMIT);
            if (coupe <= 0) coupe = PROSE_LIMIT;
            return [texte.slice(0, coupe), texte.slice(coupe)];
        }

        // Rend un bloc : complet s'il est court, tronque avec « voir tout » sinon.
        // Le texte complet reste dans le DOM (donc lisible par les moteurs de
        // recherche et les lecteurs d'ecran) : seul l'affichage est replie.
        function renderProse(texte, cle) {
            var parts = splitProse(texte || '');
            if (!parts) return renderMarkdown(texte || '');
            return renderMarkdown(parts[0])
                + '<div class="prose-rest" id="prose-rest-' + cle + '" hidden>'
                + renderMarkdown(parts[1]) + '</div>'
                + '<button type="button" class="prose-more" onclick="toggleProse(\'' + cle
                + '\', this)" aria-expanded="false">' + t('project.see-all') + '</button>';
        }

        function toggleProse(cle, bouton) {
            var reste = document.getElementById('prose-rest-' + cle);
            if (!reste) return;
            var replie = reste.hasAttribute('hidden');
            if (replie) {
                reste.removeAttribute('hidden');
            } else {
                reste.setAttribute('hidden', '');
            }
            bouton.setAttribute('aria-expanded', replie ? 'true' : 'false');
            bouton.textContent = replie ? t('project.see-less') : t('project.see-all');
        }

        // Actions au-dela des 4 premieres : repliees tant que le projet n'est pas lance.
        function toggleAutresActions(bouton) {
            var section = bouton.closest('.actions-section') || document;
            var toutes = section.querySelectorAll('.action-card');
            var deplier = section.querySelectorAll('.action-card[hidden]').length > 0;
            toutes.forEach(function(c, i) {
                if (i < 4) return;
                if (deplier) { c.removeAttribute('hidden'); } else { c.setAttribute('hidden', ''); }
            });
            bouton.setAttribute('aria-expanded', deplier ? 'true' : 'false');
            bouton.textContent = deplier ? t('project.see-less')
                : t('project.see-other-actions', { n: Math.max(0, toutes.length - 4) });
        }

        // Description d'action : repliee a 3 lignes par le CSS (.action-desc).
        // On ne montre « Voir tout » que si le texte deborde vraiment : sinon on
        // afficherait un bouton qui ne deplace rien. La hauteur repliee et la
        // hauteur complete sont mesurees sur l'element lui-meme (certains moteurs
        // renvoient un scrollHeight deja ecrete par -webkit-line-clamp).
        function initActionDescToggles(racine) {
            var portee = racine || document;
            var descs = portee.querySelectorAll('.action-card .action-desc');
            for (var i = 0; i < descs.length; i++) {
                var p = descs[i];
                var bouton = p.parentNode ? p.parentNode.querySelector('.action-desc-more') : null;
                if (!bouton) continue;
                var repliee = p.clientHeight;
                p.classList.add('expanded');
                var complete = p.clientHeight;
                p.classList.remove('expanded');
                bouton.hidden = (complete - repliee) <= 2;
            }
        }

        function toggleActionDesc(bouton) {
            var p = bouton.parentNode ? bouton.parentNode.querySelector('.action-desc') : null;
            if (!p) return;
            var ouvert = p.classList.toggle('expanded');
            bouton.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
            bouton.textContent = ouvert ? t('project.see-less') : t('project.see-all');
        }

        function cpAddActionToEdit() {
            if (!window._cpEditingProjectId) return;
            window._cpEditShowForm = true;
            cpActionLines.unshift({ title: '', desc: '', actionLocation: '', actionAddress: '', peopleNeeded: 0, deadlineValue: 0, deadlineUnit: '', workDurationValue: 0, workDurationUnit: '', actionType: '', actionDays: '', start: '', end: '', actB4Threshold: '', actionDependance: '', actionDependanceIds: [], tags: [], skills: [], isPaid: false, payDescription: '', engagementUnit: '', maxPerPerson: null, _isNew: true });
            cpActiveLine = 'action';
            cpEditingActionIdx = 0;
            cpActionStep = 1;
            cpRenderCurrentView();
        }

        async function handleCreateProject(e) {
            if (e) e.preventDefault();
            if (!authToken) { navigate('login'); return; }

            // Validate all project steps
            for (let s = 1; s <= PROJECT_STEPS; s++) {
                if (!cpValidateProjectStep(s)) {
                    cpActiveLine = 'project';
                    cpProjectStep = s;
                    cpRenderCurrentView();
                    return;
                }
            }

            // Validate at least one complete action
            const completeActions = cpActionLines.filter((_, i) => isActionComplete(i));
            if (completeActions.length === 0) {
                toast(t('msg.add-action-first'), 'error');
                if (cpActionLines.length === 0) cpAddActionLine();
                return;
            }

            const title = document.getElementById('proj-title').value;
            const description = document.getElementById('proj-description').value;
            const solution = document.getElementById('proj-solution').value;
            const mobilization = document.getElementById('proj-mobilization').value;
            // Bloc facultatif : une chaine vide ou blanche doit partir en null,
            // sinon le bloc s'afficherait vide sur la page du projet.
            const _dmEl = document.getElementById('proj-datamethod');
            const dataMethod = (_dmEl && _dmEl.value.trim()) ? _dmEl.value : null;
            const isTimeless = document.getElementById('proj-timeless').checked;
            const start = isTimeless ? null : document.getElementById('proj-start').value;
            const end = isTimeless ? null : document.getElementById('proj-end').value;
            const scope = window._cpScope;
            const collection = document.getElementById('proj-collection')?.value || '';
            const location = document.getElementById('proj-location').value;

            const actionsPayload = cpActionLines.filter((_, i) => isActionComplete(i)).map(a => ({ id: a._actionId || null, title: a.title, contains: a.desc, peopleNeeded: a.peopleNeeded, deadlineValue: a.deadlineValue || 0, deadlineUnit: a.deadlineUnit || 'days', workDurationValue: a.workDurationValue || 0, workDurationUnit: a.workDurationUnit || 'days', actionType: a.actionType, actionDays: a.actionDays||null, start: a.start||null, end: a.end||null, actB4Threshold: a.actB4Threshold, actionDependance: a.actionDependance, actionDependanceIds: a.actionDependanceIds||[], actionLocation: a.actionLocation||'online', actionAddress: a.actionAddress||null, tags: a.tags||[], skills: a.skills||[], isPaid: a.isPaid||false, payDescription: a.payDescription||null, engagementUnit: a.engagementUnit||null, maxPerPerson: a.maxPerPerson||null, agentPolicy: a.agentPolicy||cpPolitiqueParDefaut(a), skills: a.skills||[], translations: a.translations||null }));

            const errEl = document.getElementById('create-project-error');
            if (errEl) errEl.textContent = '';

            try {
                const isEditing = !!window._cpEditingProjectId;
                const updateUrl = isEditing ? `${API}/project/updateProject/${window._cpEditingProjectId}` : `${API}/project/createProject`;
                const res = await fetch(updateUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ title, description, solution, mobilization, dataMethod, start, end, scope, collection, location, translations: (cpSyncInlineTranslations(), cpBuildTranslationsPayload()), labels: _cpSelectedLabels, actions: actionsPayload, parentProjectId: window._cpParentProjectId || null })
                });
                const data = await res.json();
                if (res.ok) {
                    toast(isEditing ? t('msg.project-updated') : t('msg.project-created'), 'success');
                    const editedId = window._cpEditingProjectId;
                    // Reset
                    window._cpEditingProjectId = null;
                    cpActionLines = [];
                    var delBtn = document.getElementById('metro-delete-project-btn'); if (delBtn) delBtn.style.display = 'none';
                    cpProjectStep = 1;
                    cpActiveLine = 'project';
                    cpEditingActionIdx = -1;
                    window._cpScope = null;
                    window._cpSelectedCountries = [];
                    _cpTranslations = {};
                    _cpSelectedLabels = [];
                    document.querySelectorAll('.metro-scope-btn').forEach(b => b.classList.remove('selected'));
                    const titleEl = document.querySelector('#page-create-project h2');
                    if (titleEl) { titleEl.setAttribute('data-i18n', 'create-project.title'); applyI18n(); }
                    if (isEditing) { viewProject(editedId); } else if (window._cpParentProjectId) { var _ppid = window._cpParentProjectId; window._cpParentProjectId = null; viewProject(_ppid); } else { navigate('projects'); }
                } else {
                    toast(data.message || t('msg.create-error'), 'error');
                }
            } catch (err) {
                toast(t('msg.server-error'), 'error');
            }
        }

        // Reprendre un projet sans porteur : le projet devient le sien (transfert
        // complet, decision d'Andre du 25 sept 2026). Le serveur revalide tout de son
        // cote (projet publie, proprietaire = compte de semence, repreneur verifie) :
        // ce code ne fait qu'appeler et rapporter.
        async function claimProject(id) {
            if (!authToken) { alert(t('project.claim-login')); navigate('login'); return; }
            if (!confirm(t('project.claim-confirm'))) return;
            try {
                const res = await fetch(API + '/project/claim/' + id, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken }
                });
                const data = await res.json().catch(function() { return {}; });
                if (!res.ok) { alert(data.message || t('project.claim-error')); return; }
                alert(t('project.claim-success'));
                viewProject(id);
            } catch (e) { alert(t('project.claim-error')); }
        }

        async function viewProject(id) {
            navigate('project-detail');
            history.replaceState({ page: 'project-detail', projectId: id }, '', basePath + pageRoutes['project-detail'] + '/' + id);
            const container = document.getElementById('project-detail-content');
            container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

            try {
                const res = await fetch(`${API}/project/readOneProjectById/${id}`, { headers: authToken ? { Authorization: "Bearer " + authToken } : {} });
                if (!res.ok) throw new Error("HTTP " + res.status);
                const data = await res.json();
                const project = data.project || data;
                // Progression agregee calculee par le serveur (mode 'somme' ou 'toutes').
                // On l'affiche telle quelle ; `sides` n'est rempli qu'en mode 'toutes'.
                project._aggregation = data.aggregation || null;
                    // Breadcrumb for sub-projects
                    // Build full breadcrumb chain
                    (async function() {
                        var ancestors = [];
                        var current = project;
                        while (current && current.ParentProject) {
                            ancestors.unshift(current.ParentProject);
                            try {
                                var r = await fetch(API + '/project/readOneProjectById/' + current.ParentProject.id, { headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} });
                                var d = await r.json();
                                current = d.project || d;
                            } catch(e) { break; }
                        }
                        if (ancestors.length > 0) {
                            var bc = document.getElementById('sub-project-breadcrumb');
                            if (bc) {
                                var html = '<div style="margin-bottom:0.5rem;font-size:0.85rem;display:flex;flex-wrap:wrap;gap:0.3rem;align-items:center">';
                                ancestors.forEach(function(a, i) {
                                    html += '<a onclick="event.preventDefault();viewProject(\'' + a.id + '\')" href="' + basePath + avecLangue('/projets/' + a.id) + '" style="color:var(--gold-dark);text-decoration:none;cursor:pointer">' + escapeHtml(a.title) + '</a>';
                                    if (i < ancestors.length - 1) html += ' <span style="color:var(--gray)">›</span> ';
                                });
                                html += ' <span style="color:var(--gray)">›</span> <span style="color:var(--dark);font-weight:600">' + escapeHtml(_pTitle) + '</span></div>';
                                bc.innerHTML = html;
                            }
                        }
                    })();
                const actions = project.Actions || data.actions || [];
                
                // Resolve translations based on current language
                const _lang = currentLang || 'fr';
                const _pt = project.translations && project.translations[_lang];
                const _pTitle = (_pt && _pt.title) || project.title;
                const _pDesc = (_pt && _pt.description) || project.description;
                const _pSol = (_pt && _pt.solution) || project.solution;
                const _pMob = (_pt && _pt.mobilization) || project.mobilization;
                // « Données et méthode » : bloc facultatif, replié par défaut.
                // La traduction est lue en priorité, comme les autres blocs, pour
                // que le champ soit traduisible plus tard sans retoucher l'affichage.
                const _pData = (_pt && _pt.dataMethod) || project.dataMethod;

                // Check if current user is the owner (by userId, not email)
                const isOwner = currentUser && (Number(currentUser.id) === Number(project.userId) || (project.User && currentUser.email === project.User.email));

                container.innerHTML = `
                    <div class="project-header">
                        <div style="margin-bottom:1rem;display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap">${project.ParentProject ? `<button class="btn btn-outline-light btn-small" href="${basePath}${avecLangue('/projets/' + project.ParentProject.id)}" onclick="event.preventDefault();viewProject('${project.ParentProject.id}')" style="font-size:0.8rem;padding:0.4rem 0.8rem">← ${escapeHtml((project.ParentProject.translations && project.ParentProject.translations[_lang] && project.ParentProject.translations[_lang].title) || project.ParentProject.title)}</button>` : ((typeof vitrineAutorise === 'function' && !vitrineAutorise()) ? '' : `<button class="btn btn-outline-light btn-small" href="/projects" onclick="event.preventDefault();navigate('projects')" style="font-size:0.8rem;padding:0.4rem 0.8rem">← ${t('project.back-list')}</button>`)}<span style="flex:1"></span><button id="net-link-${project.id}" class="btn btn-outline-light btn-small" onclick="navigateNetwork('${project.id}')" style="font-size:0.8rem;padding:0.4rem 0.8rem;display:none">${t('project.view-network')} ▸</button></div>
                        ${(() => {
                            const _labels = getLabelBadges(project.labels) || '';
                            const _chip = project.seekingCarrier
                                ? '<span style="display:inline-flex;align-items:center;gap:0.35rem;background:#fdf3d7;border:1px solid #e3c877;color:#6b4d00;border-radius:999px;padding:0.25rem 0.9rem;font-size:0.82rem;font-weight:700">\ud83d\udd0e ' + t('project.seeking-carrier') + '</span>'
                                : '';
                            const _claim = (project.seekingCarrier && !isOwner)
                                ? '<button class="btn btn-primary btn-small" onclick="claimProject(\'' + project.id + '\')">' + t('project.claim') + '</button>'
                                  + '<span style="font-size:0.75rem;color:var(--gray);max-width:32rem">' + t('project.claim-note') + '</span>'
                                : '';
                            if (!_labels && !_chip) return '';
                            return '<div class="project-top-badges">' + _labels + _chip + _claim + '</div>';
                        })()}
                        <h1 style="text-align:center">${escapeHtml(_pTitle)}</h1>
                        <div class="dates" style="font-size:0.85rem;color:var(--gray);display:flex;align-items:center;justify-content:center;gap:0.5rem"><span class="qr-icon-inline" data-pid="${id}" data-ptitle="${escapeHtml(_pTitle)}" onclick="showProjectQR(this.dataset.pid, this.dataset.ptitle)" title="QR Code" style="cursor:pointer;display:inline-flex;opacity:0.6;transition:opacity 0.2s" onmouseenter="this.style.opacity='1'" onmouseleave="this.style.opacity='0.6'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="16" y="16" width="2" height="2"/><rect x="18" y="16" width="2" height="2"/><rect x="20" y="16" width="2" height="2"/><rect x="16" y="18" width="2" height="2"/><rect x="20" y="18" width="2" height="2"/><rect x="16" y="20" width="2" height="2"/><rect x="18" y="20" width="2" height="2"/><rect x="20" y="20" width="2" height="2"/></svg></span>${t('project.created-by', {date: new Date(project.createdAt).toLocaleDateString(getLocale()), user: project.User ? (getBotIcon(project.User) + escapeHtml(project.User.username)) : ''})}</div>
${project.delegatedTo && project.DelegatedUser ? '<div class="dates" style="font-size:0.85rem;color:var(--gray);display:flex;align-items:center;justify-content:center;gap:0.5rem;margin-top:0.2rem">🤝 ' + t('project.delegated-to', {date: new Date(project.delegatedAt).toLocaleDateString(getLocale()), user: escapeHtml(project.DelegatedUser.username)}) + '</div>' : ''}
                                                                        <div class="desc-row">
                            <div class="desc-col">
                                <h3>${t('project.problem')}</h3>
                                <div class="project-prose">${renderProse(_pDesc, 'prob-' + project.id)}</div>
                            </div>
                            <div class="desc-gauge-col">
                                <div class="eff-gauge" id="eff-gauge-${project.id}">
                                    <div class="eff-bubble-outer" style="cursor:pointer" onclick="navigateStats('${project.id}')" title="' + t('project.see-progress') + '">
                                        <div class="eff-bubble-inner" id="eff-inner-${project.id}" style="width:8px;height:8px"></div>
                                    </div>
                                    <div class="eff-label" id="eff-text-${project.id}">
                                        <strong>0</strong> / 0 ${t('home.bubble-engaged')}<br><span style="font-size:0.7rem;color:var(--gray)">${t('project.threshold')} : 0%</span>
                                    </div>
                                </div>
                                <!-- Share buttons -->
                                <div style="display:flex;justify-content:center;gap:4px;margin-top:1rem;flex-wrap:wrap">
                                    <a href="#" onclick="event.preventDefault();shareOnFacebook('https://wikiaction.org/projets/'+'${project.id}')" title="Facebook" style="background:#1877f2;color:white;padding:4px 12px;border-radius:6px;text-decoration:none;font-size:0.8rem;font-weight:700;line-height:1">f</a>
                                    <a href="#" onclick="event.preventDefault();window.open('https://x.com/intent/tweet?url='+encodeURIComponent('https://wikiaction.org/projets/'+'${project.id}')+'&text='+encodeURIComponent('${(project.title || "").replace(/'/g, "\\'")}'),'share','width=600,height=400')" title="X" style="background:#000;color:white;padding:4px 12px;border-radius:6px;text-decoration:none;font-size:0.8rem;font-weight:700;line-height:1">X</a>
                                    <a href="#" onclick="event.preventDefault();window.open('https://api.whatsapp.com/send?text='+encodeURIComponent('${(project.title || "").replace(/'/g, "\\'")}'+' '+'https://wikiaction.org/projets/'+'${project.id}'),'share','width=600,height=600')" title="WhatsApp" style="background:#25d366;color:white;padding:4px 12px;border-radius:6px;text-decoration:none;font-size:0.8rem;font-weight:700;line-height:1">W</a>
                                    <a href="#" onclick="event.preventDefault();window.open('https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent('https://wikiaction.org/projets/'+'${project.id}'),'share','width=600,height=500')" title="LinkedIn" style="background:#0a66c2;color:white;padding:4px 12px;border-radius:6px;text-decoration:none;font-size:0.8rem;font-weight:700;line-height:1">in</a>
                                    <a href="#" onclick="event.preventDefault();var t='${(project.title || '').replace(/'/g, "\\'")}';var u='https://wikiaction.org/projets/${project.id}';navigator.clipboard.writeText(t+' '+u).then(function(){alert('Lien copié ! Collez-le dans votre événement Meetup.')});window.open('https://www.meetup.com/create-event/','_blank')" title="Meetup" style="background:#ed1c40;color:white;padding:4px 12px;border-radius:6px;text-decoration:none;font-size:0.8rem;font-weight:700;line-height:1">M</a>
                                </div>
                                <div style="margin-top:0.6rem;text-align:center">
                                    <button class="btn btn-outline-light btn-small" onclick="navigateForum('${project.id}')">${t('forum.button')}</button>
                                </div>
                            </div>
                            <div class="desc-col desc-col-solution">
                                <h3>${t('project.solution')}</h3>
                                <div class="project-prose">${renderProse(_pSol, 'sol-' + project.id)}</div>
                            </div>
                        </div>
                        <div class="desc" style="margin-top:0.5rem">
                            <h3 style="text-align:center">${t('project.mobilization')}</h3>
                            <p style="text-align:center;font-size:0.95rem;line-height:1.6">${renderMarkdown(_pMob || '')}</p>
                        </div>
                        ${_pData ? `
                        <details class="project-data-method">
                            <summary>${t('project.data-method')}</summary>
                            <div class="project-prose">${renderMarkdown(_pData)}</div>
                        </details>` : ''}
                        ${isOwner ? `
                        <div class="owner-actions" style="margin-top:1.5rem;margin-bottom:1.5rem;padding:1rem;border-radius:10px;background:var(--warm-2,#faf6f0);border:1px solid var(--gold-light,#f0e6d2);display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center">
                            <button class="btn btn-primary btn-small" onclick="showEditProject('${project.id}')">${t('project.edit') || 'Modifier'}</button>
                            ${(project.delegatedTo && project.DelegatedUser)
                                ? '<button class="btn btn-small" style="background:transparent;color:var(--gold-dark,#8a6d2e);border:1px solid var(--gold,#dda965)" onclick="delegateProjectPrompt(\'' + project.id + '\', true)">' + (t('dashboard.delegate-remove') || 'Retirer la délégation') + '</button>'
                                : '<button class="btn btn-small" style="background:var(--gold-light,#fdf0d5);color:var(--gold-dark,#8a6d2e);border:1px solid var(--gold,#dda965)" onclick="delegateProjectPrompt(\'' + project.id + '\')">' + (t('dashboard.delegate') || 'Déléguer à') + '</button>'}
                            <button class="btn btn-small" style="background:${project.isPublished === false ? 'var(--gold-light)' : '#fff3e0'};color:${project.isPublished === false ? 'var(--gold-dark)' : '#e65100'};border:1px solid ${project.isPublished === false ? 'var(--gold)' : '#ffcc80'}" onclick="toggleProjectPublished('${project.id}', ${project.isPublished === false ? 'true' : 'false'})">${project.isPublished === false ? (t('dashboard.publish') || 'Publier') : (t('dashboard.unpublish') || 'Dépublier')}</button>
                            <button class="btn btn-small" style="background:transparent;color:#e74c3c;border:1px solid #e74c3c;margin-left:auto" onclick="cpDeleteProjectFromView('${project.id}', '${escapeHtml(project.title).replace(/'/g, "\\'")}')">${t('project.delete-project') || '🗑 Supprimer'}</button>
                        </div>` : ''}
                    </div>
                    
                    ${(() => {
                        const subs = project.SubProjects || [];
                        if (!subs.length && !isOwner) return '';
                        let html = '<div class="sub-projects-section">';
                        html += '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:1rem">';
                        html += '<h2 style="margin:0">' + (t('project.sub-projects') || 'Sous-projets') + ' (' + subs.length + ')</h2>';
                        if (isOwner) {
                            html += '<button class="btn btn-outline-light btn-small" onclick="showLinkSubProject(\'' + project.id + '\')" style="font-size:0.82rem;padding:0.4rem 1rem;border:1px solid var(--gold-dark);color:var(--gold-dark);border-radius:20px;cursor:pointer;background:transparent;transition:all 0.2s" onmouseenter="this.style.background=\'var(--gold-dark)\';this.style.color=\'white\'" onmouseleave="this.style.background=\'transparent\';this.style.color=\'var(--gold-dark)\'">+ ' + (t('project.link-subproject') || 'Link sub-project').replace(/^\+\s*/, '') + '</button>';
                        }
                        html += '</div>';
                        if (subs.length) {
                            html += '<div class="sub-projects-grid">';
                            subs.forEach(function(sub) {
                                var subLabels = (sub.labels || []).map(function(l) {
                                    var lbl = (typeof LABELS !== 'undefined' && LABELS[l]) ? LABELS[l] : null;
                                    return lbl ? '<span class="label-badge" style="background:' + lbl.color + '15;color:' + lbl.color + ';border:1px solid ' + lbl.color + '40;font-size:0.68rem;padding:0.1rem 0.4rem;border-radius:10px">' + lbl.icon + ' ' + labelName(l) + '</span>' : '';
                                }).join(' ');
                                html += '<a class="sub-project-card" onclick="event.preventDefault();viewProject(\'' + sub.id + '\')" href="' + basePath + avecLangue('/projets/' + sub.id) + '">';
                                html += '<h3>' + escapeHtml(sub.title) + '</h3>';
                                if (sub.location) html += '<div class="sub-location">' + escapeHtml(translateLocation(sub.location)) + '</div>';
                                html += '<div class="sub-percent" id="sub-pct-' + sub.id + '" style="font-size:1.4rem;font-weight:700;color:var(--gold-dark)">—</div>';
                                html += '<div class="sub-percent-label" id="sub-info-' + sub.id + '" style="font-size:0.75rem;color:var(--gray)">' + t('common.loading') + '</div>';
                                html += '<div class="sub-bar"><div class="sub-bar-fill" id="sub-bar-' + sub.id + '" style="width:0%"></div></div>';
                                if (subLabels) html += '<div style="margin-top:0.5rem;display:flex;flex-wrap:wrap;gap:0.2rem">' + subLabels + '</div>';
                                html += '</a>';
                            });
                            html += '</div>';
                        } else if (isOwner) {
                            html += '<p style="color:var(--gray);font-size:0.9rem;font-style:italic">' + (t('project.no-subprojects-yet') || 'No sub-projects yet. Link or create one to break down your solution.') + '</p>';
                        }
                        html += '</div>';
                        return html;
                    })()}

                    <div class="hier-block" id="hier-block" style="display:none"></div>
                    <div class="actions-section">
                        ${(() => {
                                        // Le projet ne se lance que si CHAQUE action a atteint son seuil.
                                        // Depassement de capacite => projet bis / antenne, pas un seuil gonfle.
                                        const _withThreshold = actions.filter(a => (a.peopleNeeded || 0) > 0);
                                        const _immediates = _withThreshold.filter(a => a.actB4Threshold === '1' || a.actB4Threshold === 'active');
                                        const _blocking = _immediates.length > 0 ? _immediates : _withThreshold;
                                        const _after = _withThreshold.length - _blocking.length;
                                        const _met = _blocking.filter(a => getActionSignedCount(a) >= a.peopleNeeded).length;
                                        const _allMet = _blocking.length > 0 && _met === _blocking.length;
                                        const _missing = _blocking.length - _met;
                                        let _out = '<div class="actions-header"><h2>' + t('project.actions') + ' (' + actions.length + ')</h2>';
                                        _out += '<div class="actions-status">';
                                        // Marche a deux cotes : montrer OU est le goulot (ex. 0 voyageur).
                                        if (project.thresholdAggregation === 'toutes') {
                                            const _withTh = actions.filter(function(a) { return (a.peopleNeeded || 0) > 0; });
                                            const _sidesOnly = _withTh.filter(function(a) { return !(a.actB4Threshold === '1' || a.actB4Threshold === 'active'); });
                                            const _useRows = _sidesOnly.length ? _sidesOnly : _withTh;
                                            // Les ratios viennent du SERVEUR quand il les fournit (une seule source
                                            // de calcul) ; les titres, eux, viennent des actions pour rester traduits.
                                            const _serverSides = (project._aggregation && project._aggregation.sides && project._aggregation.sides.length)
                                                ? project._aggregation.sides : null;
                                            const _rows = _serverSides
                                                ? _serverSides.map(function(s) {
                                                    const a = actions.filter(function(x) { return x.id === s.id; })[0] || {};
                                                    const _eng = plafondTest(s.engaged || 0, s.needed || 0);
                                                    return { title: (a.translations && a.translations[_lang] && a.translations[_lang].title) || s.title || a.title || '',
                                                             needed: s.needed, engaged: _eng,
                                                             ratio: (s.needed > 0 ? Math.min(1, _eng / s.needed) : 0) };
                                                })
                                                : _useRows.map(function(a) {
                                                    const n = a.peopleNeeded || 0;
                                                    const e = getActionSignedCount(a);
                                                    return { title: (a.translations && a.translations[_lang] && a.translations[_lang].title) || a.title || '',
                                                             needed: n, engaged: e, ratio: n > 0 ? Math.min(1, e / n) : 1 };
                                                });
                                            if (_rows.length) {
                                                const _minRatio = Math.min.apply(null, _rows.map(function(r) { return r.ratio; }));
                                                _out += '<div style="flex-basis:100%;width:100%;margin:0.5rem 0 0 0;padding:0.6rem 0.8rem;background:var(--warm-2,#f7f5f0);border-radius:10px">';
                                                _out += '<div style="font-size:0.8rem;color:var(--gray);margin-bottom:0.35rem">' + (t('project.sides-title') || 'Ce que le projet attend de chaque côté') + '</div>';
                                                _rows.forEach(function(r) {
                                                    const _p = Math.round(r.ratio * 100);
                                                    const _bottleneck = r.ratio === _minRatio;
                                                    _out += '<div style="display:flex;align-items:center;gap:0.5rem;margin:0.2rem 0;font-size:0.84rem">'
                                                          + '<span style="flex:0 0 44%;' + (_bottleneck ? 'font-weight:700' : '') + '">' + (_bottleneck ? '\u25c9 ' : '') + escapeHtml(r.title) + '</span>'
                                                          + '<span style="flex:0 0 12%;text-align:right;color:var(--gray);font-variant-numeric:tabular-nums">' + r.engaged + '/' + r.needed + '</span>'
                                                          + '<span style="flex:1;background:#e6e2da;height:8px;border-radius:4px;overflow:hidden"><span style="display:block;height:100%;width:' + _p + '%;background:' + colorForBubble(Math.min(1, r.ratio)).fill + '"></span></span>'
                                                          + '<span style="flex:0 0 40px;text-align:right;font-weight:600">' + _p + '%</span>'
                                                          + '</div>';
                                                });
                                                _out += '</div>';
                                            }
                                        }
                                        _out += '<span class="actions-met-chip' + (_allMet ? ' ok' : '') + '">' + (_allMet ? '\u2705 ' : '\u23f3 ')
                                              + t('project.actions-met', { met: _met, total: _blocking.length }) + '</span>';
                                        if (_after > 0) {
                                            _out += '<span class="actions-met-chip after">' + t('project.actions-after', { n: _after }) + '</span>';
                                        }
                                        if (isOwner) {
                                            if (project.isLaunched) {
                                                _out += '<button class="btn-launch-project stop" onclick="toggleLaunch(\'' + project.id + '\', false)">' + t('project.stop-btn') + '</button>';
                                            } else if (_allMet) {
                                                _out += '<button class="btn-launch-project" onclick="toggleLaunch(\'' + project.id + '\', true)">' + t('project.launch-btn') + '</button>';
                                            } else {
                                                _out += '<button class="btn-launch-project" disabled title="' + escapeHtml(t('project.launch-blocked', { n: _missing })) + '">' + t('project.launch-btn') + '</button>';
                                            }
                                        }
                                        _out += '<span class="hier-net"><a href="#" onclick="event.preventDefault();navigateNetwork(\'' + project.id + '\')">' + t('project.view-network') + ' \u25b8</a></span>';
                                        _out += '</div></div>';
                                        return _out;
                                    })()}
                        ${actions.length ? '<div style="margin:0 0 1rem;padding:0.9rem 1.1rem;border-radius:10px;background:var(--warm-2,#faf6f0);border:1px solid var(--gold-light,#f0e6d2);font-size:0.92rem;line-height:1.55"><span>' + t('project.reassure') + '</span> <a href="#" onclick="event.preventDefault();navigate(\'about\')" style="color:var(--gold-dark,#8a6d2e);text-decoration:underline">' + t('project.reassure-link') + ' &rarr;</a></div>' : ''}
                        ${actions.length ? `<div class="actions-grid">${actions.map((a, _ai) => {
                            // Avant le franchissement du seuil, on ne montre que 4 actions :
                            // au-dela, la liste (jusqu'a 19) decourage. Les autres restent
                            // dans le DOM, repliees (SEO + lecteurs d'ecran).
                            const _repliee = _ai >= 4 && !project.isLaunched;
                            const signed = getActionSignedCount(a);
                            const needed = a.peopleNeeded || 0;
                            const pct = needed > 0 ? Math.min(100, Math.round((signed / needed) * 100)) : 0;
                            return `

                                <div class="action-card"${_repliee ? ' hidden' : ''}>
                                    <div class="action-badges">
                                        <span class="action-badge action-badge-type">
                                            <svg viewBox="0 0 24 24"><path d="${a.actionType === 'repeated' ? 'M17 1l4 4-4 4' : a.actionType === 'ongoing' ? 'M12 2v20M2 12h20' : 'M5 12h14M12 5l7 7-7 7'}"/></svg>
                                            <span>${t('action.' + (a.actionType || 'one-time'))}</span>
                                        </span>
                                        <span class="action-badge action-badge-location">
                                            <svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                                            <span>${a.actionLocation === 'public' ? escapeHtml(a.actionAddress || t('action.public-location')) : a.actionLocation === 'home' ? t('metro.loc-home') : t('metro.loc-online')}</span>
                                        </span>
                                        ${a.isPaid ? '<span class="action-badge action-badge-paid"><svg viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg><span>' + escapeHtml(a.payDescription || t('action.paid')) + '</span></span>' : ''}
                                    </div>
                                    <h3>${escapeHtml((a.translations && a.translations[_lang] && a.translations[_lang].title) || a.title || '')}</h3>
                                    <p class="action-desc">${escapeHtml((a.translations && a.translations[_lang] && a.translations[_lang].contains) || a.contains || '')}</p>
                                    <button type="button" class="action-desc-more" hidden aria-expanded="false" onclick="toggleActionDesc(this)">${t('project.see-all')}</button>
                                    ${(() => {
                                        const metrics = [];
                                        if (a.engagementUnit && a.maxPerPerson) {
                                            metrics.push({value: a.maxPerPerson, label: t('action.per') + ' ' + escapeHtml(a.engagementUnit)});
                                        }
                                        if (a.workDurationValue) {
                                            metrics.push({value: a.workDurationValue + ' ' + (a.workDurationUnit || 'h'), label: t('action.duration')});
                                        }
                                        if (metrics.length > 0) {
                                            return '<div class="action-metrics">' + metrics.map(m => '<div class="action-metric"><div class="action-metric-value">' + m.value + '</div><div class="action-metric-label">' + m.label + '</div></div>').join('') + '</div>';
                                        }
                                        return '';
                                    })()}
                                    <div class="action-mobilization">
                                        <div class="action-mobilization-header">
                                            <strong>${signed.toLocaleString(getLocale())} ${signed > 1 ? t('action.engaged') : t('action.engaged-singular')}${signed === 0 ? ' · ' + t('action.first-to-engage') : ''}</strong>
                                            <span>${t('action.threshold').toLowerCase()} : ${needed.toLocaleString(getLocale())}${a.engagementUnit ? ' ' + escapeHtml(a.engagementUnit) : ''}</span>
                                        </div>
                                        <div class="progress-bar"><div class="fill" style="width:${pct}%"></div></div>
                                        <div class="action-deadline">
                                            <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                            <span>${a.start || a.end || t('action.flexible')}</span>
                                        </div>
                                    </div>
                                    <div class="action-footer">
                                        ${(() => {
                                            const isSigned = currentUser && (a.UserActions || []).some(ua => ua.userId === currentUser.id);
                                            if (isSigned) {
                                                return '<span style="display:inline-flex;align-items:center;gap:8px"><span style="background:#e8f5e9;color:#2e7d32;padding:4px 12px;border-radius:12px;font-size:13px;font-weight:600">✅ ' + t('project.signed') + '</span><button class="btn-unengage-action" onclick="unsignActionInProject(\'' + a.id + '\',\'' + id + '\')">' + (t('dashboard.unengage') || 'Se désengager') + '</button></span>';
                                            }
                                            const signedCount = getActionSignedCount(a);
                                            const thresholdMet = signedCount >= (a.peopleNeeded || 0);
                                            if (thresholdMet && !a.allowExtraSigners) {
                                                return '<span style="background:#e8f5e9;color:#2e7d32;padding:6px 16px;border-radius:12px;font-size:13px;font-weight:600;border:1px solid #c8e6c9">✅ ' + t('action.threshold-met') + '</span>';
                                            }
                                            return '<button class="btn-engage" onclick="showEngagePage(\'' + a.id + '\', \'' + escapeHtml(a.title).replace(/'/g, "\\'") + '\', \'' + id + '\')">' + t('project.engage') + '</button>';
                                        })()}
                                        <a href="#" class="link-participants" onclick="event.preventDefault();showActionSigners('${a.id}')">${t('action.view-participants')}</a>
                                        ${isOwner ? '<button onclick="deleteActionFromProject(\'' + a.id + '\',\'' + id + '\')" style="background:#ffebee;color:#c62828;border:1px solid #ef9a9a;padding:3px 10px;font-size:0.75rem;border-radius:6px;cursor:pointer" title="' + (t('project.delete-action') || 'Supprimer') + '">✕</button>' : ''}
                                    </div>
                                    ${(() => {
                                        if (project.isLaunched) {
                                            const uas = a.UserActions || [];
                                            const declared = uas.filter(ua => ua.realized && !ua.validatedBy).length;
                                            const validated = uas.filter(ua => ua.validatedBy).length;
                                            if (declared > 0 || validated > 0) {
                                                let badges = '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.4rem;font-size:0.78rem">';
                                                if (declared > 0) badges += '<span style="background:#fff3e0;color:#e65100;padding:2px 8px;border-radius:8px">🟠 ' + declared + ' déclaré' + (declared > 1 ? 's' : '') + '</span>';
                                                if (validated > 0) badges += '<span style="background:#e8f5e9;color:#2e7d32;padding:2px 8px;border-radius:8px">✅ ' + validated + ' validé' + (validated > 1 ? 's' : '') + '</span>';
                                                badges += '</div>';
                                                return badges;
                                            }
                                        }
                                        return '';
                                    })()}
                                </div>
                            `;
                        }).join('')}</div>${(actions.length > 4 && !project.isLaunched) ? '<div style="text-align:center;margin:1rem 0 0"><button type="button" class="prose-more" aria-expanded="false" onclick="toggleAutresActions(this)">' + t('project.see-other-actions', { n: actions.length - 4 }) + '</button></div>' : ''}` : '<div class="empty-state"><p>'+t('project.no-actions')+'</p></div>'}
                    </div>
                `;


                // « Voir tout » sur les descriptions d'action : la mesure doit
                // suivre le rendu, d'ou l'appel ici et non dans le gabarit.
                initActionDescToggles(container);

                // Inject draft banner for owner if project is unpublished
                if (isOwner && project.isPublished === false) {
                    var headerEl = container.querySelector('.project-header');
                    if (headerEl) {
                        var bannerDiv = document.createElement('div');
                        bannerDiv.className = 'banner-draft';
                        bannerDiv.innerHTML = '<span>' + (t('dashboard.draft-banner') || "Ce projet n'est pas publie") + '</span><button class="btn-toggle-pub" onclick="toggleProjectPublished(\'' + project.id + '\',true)">' + (t('dashboard.publish') || 'Publier') + '</button>';
                        headerEl.insertBefore(bannerDiv, headerEl.firstChild);
                    }
                }

                // Compute efficiency totals from action data
                let totalSigned = rawSignerCount(actions);
                let totalNeeded = actions.reduce(function(s, a) { return s + (a.peopleNeeded || 0); }, 0);
                // Unite de la jauge. Sur 43 actions le seuil est une QUANTITE
                // (hectares, tonnes, arbres) et non un nombre de personnes : sans
                // cela la jauge annonce « 4 606 engages sur 1 280 000 » pour des
                // hectares. On n'affiche l'unite que si TOUTES les actions a seuil
                // la partagent, car additionner des personnes et des hectares n'a
                // aucun sens.
                let _unites = {};
                actions.forEach(function (a) {
                    if ((a.peopleNeeded || 0) > 0) _unites[a.engagementUnit || ''] = true;
                });
                let _clesUnites = Object.keys(_unites);
                let unitLabel = (_clesUnites.length === 1 && _clesUnites[0]) ? _clesUnites[0] : null;

                // La jauge suit les ACTIONS DECLENCHEES, pas la somme des engagements :
                // 60 engages / 36 de seuil cumule affichait 100 % alors que 3 actions sur 7
                // etaient vides. Un projet ne progresse qu'action par action.
                const _withThreshold = actions.filter(function(a) { return (a.peopleNeeded || 0) > 0; });
                const _immediates = _withThreshold.filter(function(a) { return a.actB4Threshold === '1' || a.actB4Threshold === 'active'; });
                const _progActions = _immediates.length > 0 ? _immediates : _withThreshold;
                const _progMet = _progActions.filter(function(a) { return getActionSignedCount(a) >= a.peopleNeeded; }).length;

                updateEfficiencyGauge(id, totalSigned, totalNeeded, project.isLaunched, _progMet, _progActions.length, unitLabel);
                // Arborescence : chaine d'ancetres, sous-projets chiffres, agregat de la branche
                loadProjectHierarchy(id, project);
                // Load project map
                loadProjectMap(id, project.scope, project.location, actions);

                // Make signers text clickable for project owner
                if (totalSigned > 0) {
                    const effLabel = document.getElementById(`eff-text-${id}`);
                    if (effLabel) {
                        effLabel.style.cursor = 'pointer';
                        effLabel.title = isOwner ? (t('project.view-signers') || 'Voir les signataires') : '';
                        effLabel.onclick = function() { showProjectSigners(id, isOwner); };
                    }
                }
                // Update badge: 'Lancé' if ratio >= 1
                const badge = document.getElementById('badge-'+id);
                if (badge && totalNeeded > 0 && totalSigned / totalNeeded >= 1) {
                    badge.className = 'badge badge-launched';
                    badge.innerHTML = '🚀 ' + t('badge.launched');
                }
                
                // Load related projects from same collection
                // ⛔ Vitrine fermee : ce bloc est le SEUL lien interne qui sort de
                // l'arbre du projet (il pointe vers tous les projets partageant la
                // meme collection, jusqu'a 22). Il est donc retire, et l'appel a
                // bubbleData n'est meme pas fait (la route repond 401).
                if (project.collection && (typeof vitrineAutorise !== 'function' || vitrineAutorise())) {
                    setTimeout(async () => {
                        try {
                            // bubbleData suffit pour ce widget : il renvoie id, title et collection
                            // (readAllProjects chargeait ~19 Mo pour n'en garder que ces 3 champs)
                            const relRes = await fetch(`${API}/project/bubbleData`, entetesSite());
                            const relData = await relRes.json();
                            const all = relData.projects || [];
                            const related = all.filter(p => p.collection === project.collection && p.id !== id);
                            if (related.length) {
                                const relDiv = document.createElement('div');
                                relDiv.className = 'related-projects'; relDiv.style.cssText = 'margin-top:2rem;padding:1.5rem;background:var(--gold-light);border-radius:12px';
                                relDiv.innerHTML = `<h4 style="margin-bottom:0.8rem;color:var(--dark)">📦 ${t('project.same-collection')} « ${escapeHtml(project.collection)} »</h4>
                                    <div style="display:flex;flex-wrap:wrap;gap:0.5rem">${related.map(r => 
                                        `<a class="related-project-tag" href="${basePath}${avecLangue('/projets/' + r.id)}" onclick="event.preventDefault();viewProject('${r.id}')" style="cursor:pointer;padding:0.4rem 1rem;background:white;border-radius:20px;font-size:0.85rem;color:var(--dark);box-shadow:0 1px 3px rgba(0,0,0,0.08)">${escapeHtml(r.title)}</span>`
                                    ).join('')}</div>`;
                                container.appendChild(relDiv);
                            }
                        } catch(e) {}
                    }, 100);
                }
            } catch (e) {
                console.error('viewProject error:', e);
                container.innerHTML = '<div class="empty-state"><h3>' + t('stats.error') + '</h3><p>' + (e.message || '') + '</p><button class="btn btn-outline-light btn-small" onclick="navigate(\'projects\')">← ' + t('project.back-list') + '</button></div>';
            }
        }

        
        // ========== PROJECT MAP ==========
        function loadProjectMap(projectId, projectScope, projectLocation, actions) {
            var hasPhysical = actions.some(function(a) { return a.actionLocation !== 'online'; });
            if (!hasPhysical) return;

            var container = document.getElementById('project-detail-content');
            if (!container) return;

            var actionsSection = container.querySelector('.actions-section');
            if (!actionsSection) return;

            var mapSection = document.createElement('div');
            mapSection.className = 'project-map-section';
            mapSection.style.marginTop = '2rem';
            var mapTitle = t('detail.map-title');
            var mapSub = t('detail.map-sub');
            var msgNoSigners = t('detail.map-empty');
            if (window._currentLang === 'en') {
                mapTitle = 'Participants Map'; mapSub = 'Approximate location based on postal codes';
                msgNoSigners = 'No geolocated participants yet. The map will fill up as people engage.';
            } else if (window._currentLang === 'es') {
                mapTitle = 'Mapa de participantes'; mapSub = 'Ubicación aproximada según códigos postales';
                msgNoSigners = 'Aún no hay participantes geolocalizados.';
            } else if (window._currentLang === 'it') {
                mapTitle = 'Mappa dei partecipanti'; mapSub = 'Posizione approssimativa basata sui codici postali';
                msgNoSigners = 'Nessun partecipante geolocalizzato ancora.';
            } else if (window._currentLang === 'hi') {
                mapTitle = 'प्रतिभागी मानचित्र'; mapSub = 'पोस्टल कोड पर आधारित अनुमानित स्थान';
                msgNoSigners = 'अभी तक कोई भू-स्थित प्रतिभागी नहीं।';
            }
            mapSection.innerHTML = '<h3>🗺️ ' + mapTitle + '</h3>'
                + '<p class="map-subtitle">' + mapSub + '</p>'
                + '<div id="project-map-container"></div>'
                + '<p id="map-status" style="text-align:center;color:var(--gray);font-size:0.8rem;margin-top:0.4rem;display:none"></p>';
            actionsSection.parentNode.insertBefore(mapSection, actionsSection.nextSibling);

            var zoomMap = { 'local': 11, 'regional': 9, 'national': 5, 'international': 3, 'mondiale': 2 };
            var defaultZoom = zoomMap[projectScope] || 8;

            var map = L.map('project-map-container', { scrollWheelZoom: false }).setView([46.0, -73.5], defaultZoom);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap',
                maxZoom: 18
            }).addTo(map);

            // Geocode project location to center map
            if (projectLocation) {
                fetch('https://nominatim.openstreetmap.org/search?format=json&q=' + encodeURIComponent(projectLocation) + '&limit=1')
                    .then(function(r) { return r.json(); })
                    .then(function(results) {
                        if (results && results.length) {
                            map.setView([parseFloat(results[0].lat), parseFloat(results[0].lon)], defaultZoom);
                        }
                    }).catch(function(){});
            }

            // Person icon SVG
            var personIconHtml = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28">'
                + '<circle cx="12" cy="7" r="4" fill="#c9a227" stroke="#8a6d00" stroke-width="1.5"/>'
                + '<path d="M12 13c-4 0-7 2-7 4.5V20h14v-2.5c0-2.5-3-4.5-7-4.5z" fill="#c9a227" stroke="#8a6d00" stroke-width="1.5"/>'
                + '</svg>';

            // Fetch markers from backend (coordinates pre-computed)
            fetch(API + '/project/signerMap/' + projectId)
                .then(function(r) { return r.json(); })
                .then(function(data) {
                    var statusEl = document.getElementById('map-status');
                    if (!data.markers || !data.markers.length) {
                        if (statusEl) {
                            statusEl.textContent = msgNoSigners;
                            statusEl.style.display = 'block';
                        }
                        return;
                    }

                    var bounds = [];
                    data.markers.forEach(function(m) {
                        var personIcon = L.divIcon({
                            className: 'person-marker',
                            html: '<div style="position:relative;text-align:center">'
                                + personIconHtml
                                + (m.count > 1 ? '<span style="position:absolute;top:-4px;right:-6px;background:#e53935;color:white;font-size:10px;font-weight:700;min-width:16px;height:16px;border-radius:8px;display:flex;align-items:center;justify-content:center;padding:0 3px;line-height:1">' + m.count + '</span>' : '')
                                + '</div>',
                            iconSize: [28, 28],
                            iconAnchor: [14, 24]
                        });

                        L.marker([m.lat, m.lon], { icon: personIcon })
                            .addTo(map)
                            .bindPopup((function() {
                            var isParticipant = currentUser && m.userIds && m.userIds.indexOf(Number(currentUser.id)) !== -1;
                            var html = '<b>' + m.fsa + '</b> \u2014 ' + m.count + ' participant' + (m.count > 1 ? 's' : '');
                            if (currentUser && m.signers && m.signers.length) {
                                html += '<br><span style="font-size:0.8rem;color:#333">';
                                m.signers.forEach(function(s) {
                                    html += '<a href="#" onclick="event.preventDefault();document.querySelector(\'.leaflet-popup-close-button\').click();viewProfile(' + s.id + ')" style="color:var(--gold-dark,#8a6d2e);text-decoration:underline;cursor:pointer">\ud83d\udc64 ' + s.username + '</a><br>';
                                });
                                html += '</span>';
                            } else if (!currentUser && m.signers && m.signers.length) {
                                html += '<br><span style="font-size:0.75rem;color:#999;font-style:italic">' + t('detail.login-to-see') + '</span>';
                            }
                            if (m.actions && m.actions.length) {
                                html += '<br><span style="font-size:0.8rem;color:#666">';
                                m.actions.forEach(function(act) { html += '\u2022 ' + act.title + '<br>'; });
                                html += '</span>';
                            }
                            return html;
                        })());

                        bounds.push([m.lat, m.lon]);
                    });

                    if (bounds.length > 0) {
                        if (bounds.length === 1) {
                            map.setView(bounds[0], defaultZoom);
                        } else {
                            map.fitBounds(bounds, { padding: [40, 40], maxZoom: defaultZoom + 1 });
                        }
                    }
                }).catch(function(e) { console.log('Map error:', e); });
        }

// ========== PROJECT MANAGEMENT ==========


        // ========== TOGGLE PUBLISHED ==========
        async function toggleProjectPublished(projectId, publish) {
            try {
                const res = await fetch(`${API}/project/togglePublished/${projectId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ isPublished: publish })
                });
                const data = await res.json();
                if (res.ok) {
                    toast(publish ? (t('dashboard.now-published') || 'Projet publié !') : (t('dashboard.now-unpublished') || 'Projet retiré de la publication'), 'success');
                    if (document.getElementById('page-profile') && document.getElementById('page-profile').classList.contains('active') && window._viewProfileUserId) {
                        loadPublicProfile(window._viewProfileUserId);
                    } else {
                        loadMyProjects();
                    }
                } else {
                    toast(data.message || 'Erreur', 'error');
                }
            } catch (e) {
                toast(t('common.error') + ' : ' + e.message, 'error');
            }
        }

        // ========== DÉLÉGUER À (le créateur reste le créateur) ==========
        // Deux gestes, un seul bouton : déléguer à une adresse, ou retirer la délégation.
        // ⛔ Cette fonction était APPELÉE par les cartes du tableau de bord sans
        // exister nulle part : le bouton « Déléguer à » ne faisait RIEN.
        // ⛔ Le bouton est DANS le lien de la carte (`<a href=".../projets/...">`) :
        // sans event.preventDefault(), le clic laissait le navigateur suivre le lien
        // au lieu d'ouvrir le prompt — impossible de s'en servir. L'appel se fait
        // maintenant avec preventDefault + stopPropagation.
        // ⛔ L'ancienne version passait par `POST /project/delegateProject/:id`, qui
        // change `Projects.userId` : elle TRANSFÉRAIT la propriété du projet. Ce
        // n'est pas « déléguer » — et ça vidait le projet de son créateur. Le
        // transfert reste possible côté serveur et par « Reprendre ce projet », mais
        // aucun bouton ne le déclenche depuis la fiche.
        async function delegateProjectPrompt(projectId, retirer) {
            var email = '';
            if (retirer) {
                if (!confirm(t('dashboard.delegate-remove-confirm') || 'Retirer la délégation de ce projet ?')) return;
            } else {
                email = prompt(t('dashboard.delegate-prompt') || 'Adresse courriel de la personne à déléguer :') || '';
                if (!email) return;                                  // annulé
                email = email.trim().toLowerCase();
                if (email.indexOf('@') < 1 || email.indexOf('.') < 0) {
                    toast(t('dashboard.delegate-invalid') || 'Adresse courriel invalide', 'error');
                    return;
                }
                if (!confirm(t('dashboard.delegate-confirm', { email: email }))) return;
            }
            try {
                const corps = retirer ? { projectId: projectId } : { projectId: projectId, delegatedToEmail: email };
                const res = await fetch(API + '/project/delegate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
                    body: JSON.stringify(corps)
                });
                const data = await res.json().catch(function () { return {}; });
                if (res.ok) {
                    toast(retirer
                        ? (t('dashboard.delegate-removed') || 'Délégation retirée.')
                        : (t('dashboard.delegate-success') || 'Projet délégué avec succès !'), 'success');
                    rafraichirApresDelegation(projectId);
                } else if (res.status === 404) {
                    toast(t('dashboard.delegate-not-found') || 'Aucun compte avec cette adresse.', 'error');
                } else {
                    toast(data.message || t('dashboard.delegate-invalid') || 'Erreur', 'error');
                }
            } catch (e) {
                toast(t('common.error') + ' : ' + e.message, 'error');
            }
        }

        // Redessine ce qui est sous les yeux : la fiche du projet si on y est,
        // sinon le tableau de bord — pour que le badge apparaisse tout de suite.
        function rafraichirApresDelegation(projectId) {
            if (document.querySelector('.owner-actions')) { viewProject(projectId); return; }
            loadMyProjects();
        }

        // ========== QR CODE ==========
        function showProjectQR(projectId, projectTitle) {
            var url = window.location.origin + '/projets/' + projectId;
            var qrApiUrl = 'https://quickchart.io/qr?text=' + encodeURIComponent(url) + '&size=220&dark=3d2e1c&light=ffffff';

            var existing = document.getElementById('qr-modal-overlay');
            if (existing) existing.remove();

            var overlay = document.createElement('div');
            overlay.id = 'qr-modal-overlay';
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s ease';
            overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };

            var modal = document.createElement('div');
            modal.style.cssText = 'background:white;border-radius:16px;padding:2rem;text-align:center;max-width:360px;width:90%;box-shadow:0 8px 32px rgba(0,0,0,0.2)';

            var title = document.createElement('h3');
            title.style.cssText = 'margin:0 0 0.5rem;color:var(--dark);font-size:1.1rem';
            title.textContent = projectTitle;

            var img = document.createElement('img');
            img.src = qrApiUrl;
            img.alt = 'QR Code';
            img.width = 220;
            img.height = 220;
            img.style.cssText = 'display:block;margin:0.5rem auto;border-radius:8px';
            img.onerror = function() {
                img.style.display = 'none';
                var fallback = document.createElement('p');
                fallback.textContent = url;
                fallback.style.cssText = 'font-size:1rem;color:var(--dark);word-break:break-all;padding:1rem 0';
                modal.insertBefore(fallback, urlText.nextSibling);
            };

            var urlText = document.createElement('p');
            urlText.style.cssText = 'font-size:0.8rem;color:var(--gray);margin:0.8rem 0;word-break:break-all';
            urlText.textContent = url;

            var dlBtn = document.createElement('button');
            dlBtn.className = 'btn btn-gold btn-small';
            dlBtn.style.cssText = 'margin-top:0.5rem';
            dlBtn.textContent = '⬇ ' + (t('project.download'));
            dlBtn.onclick = function() {
                var link = document.createElement('a');
                link.download = 'wikiaction-qr-' + projectId + '.png';
                link.href = qrApiUrl;
                link.target = '_blank';
                link.click();
            };

            var closeBtn = document.createElement('button');
            closeBtn.style.cssText = 'margin-top:0.8rem;margin-left:0.5rem;background:transparent;border:1px solid #ccc;border-radius:8px;padding:0.4rem 1rem;cursor:pointer;color:var(--gray)';
            closeBtn.textContent = '✕';
            closeBtn.onclick = function() { overlay.remove(); };

            var btnRow = document.createElement('div');
            btnRow.style.cssText = 'display:flex;justify-content:center;gap:0.5rem;margin-top:1rem';
            btnRow.appendChild(dlBtn);
            btnRow.appendChild(closeBtn);

            modal.appendChild(title);
            modal.appendChild(img);
            modal.appendChild(urlText);
            modal.appendChild(btnRow);
            overlay.appendChild(modal);
            document.body.appendChild(overlay);
        }

        
        async function cpDeleteProjectFromView(projectId, projectTitle) {
            if (!confirm(t('project.confirm-delete') + '\n\n' + projectTitle + '\n\n' + (t('project.confirm-delete-warning') || 'Irreversible.'))) return;
            try {
                var resp = await fetch(API + '/project/deleteProject?projectId=' + projectId, {
                    method: 'DELETE',
                    headers: { 'Authorization': 'Bearer ' + authToken }
                });
                if (resp.ok) {
                    toast(t('project.deleted') || 'Projet supprimé', 'success');
                    navigate('projects');
                } else {
                    var data = await resp.json();
                    toast(data.message || t('project.delete-error') || 'Erreur', 'error');
                }
            } catch(e) {
                toast(t('project.delete-error') || 'Erreur réseau', 'error');
            }
        }

        async function deleteActionFromProject(actionId, projectId) {
            if (!confirm((t('project.confirm-delete-action') || 'Supprimer cette action ?') + ' ' + (t('project.delete-engagements-warning') || 'Les engagements associés seront aussi supprimés.'))) return;
            try {
                var res = await fetch(API + '/project/deleteAction', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + authToken },
                    body: JSON.stringify({ actionId: actionId })
                });
                var data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Erreur');
                toast(t('msg.action-deleted'), 'success');
                viewProject(projectId);
            } catch(e) {
                toast(t('common.error') + ' : ' + e.message, 'error');
            }
        }

        // === Sub-project / action linking modal ===
        async function showLinkSubProject(parentProjectId) {
            var existing = document.getElementById('subproject-modal-overlay');
            if (existing) existing.remove();

            var parentTitle = '';
            try {
                var res = await fetch(API + '/project/readOneProjectById/' + parentProjectId, {
                    headers: authToken ? { Authorization: 'Bearer ' + authToken } : {}
                });
                var data = await res.json();
                parentTitle = (data.project && data.project.title) || '';
            } catch(e) { console.error('Failed to fetch parent:', e); }

            var overlay = document.createElement('div');
            overlay.id = 'subproject-modal-overlay';
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s ease';
            overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };

            var modal = document.createElement('div');
            modal.style.cssText = 'background:white;border-radius:16px;padding:2rem;max-width:560px;width:92%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.2)';

            // Header
            var headerRow = document.createElement('div');
            headerRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem';
            var titleEl = document.createElement('h2');
            titleEl.style.cssText = 'margin:0;color:var(--dark);font-size:1.2rem';
            titleEl.textContent = 'G\u00e9rer les sous-projets';
            headerRow.appendChild(titleEl);

            var createBtn = document.createElement('button');
            createBtn.className = 'btn btn-gold';
            createBtn.style.cssText = 'padding:0.4rem 1rem;font-size:0.85rem;font-weight:600;white-space:nowrap';
            createBtn.textContent = '\ud83d\ude80 Cr\u00e9er un sous-projet';
            createBtn.onclick = function() {
                window._cpParentProjectId = parentProjectId;
                overlay.remove();
                navigate('create-project');
                setTimeout(function() {
                    var banner = document.getElementById('cp-parent-banner');
                    var nameEl = document.getElementById('cp-parent-name');
                    if (banner && nameEl) { banner.style.display = 'block'; nameEl.textContent = parentTitle || parentProjectId; }
                }, 100);
            };
            headerRow.appendChild(createBtn);
            modal.appendChild(headerRow);

            // Tabs
            var tabBar = document.createElement('div');
            tabBar.style.cssText = 'display:flex;gap:0.5rem;margin-bottom:1.5rem;border-bottom:2px solid #eee;padding-bottom:0.5rem';
            var tab1 = document.createElement('button');
            tab1.textContent = '\ud83d\udd17 Lier un projet';
            tab1.style.cssText = 'padding:0.5rem 1rem;border:none;background:var(--gold-dark);color:white;border-radius:8px 8px 0 0;cursor:pointer;font-size:0.9rem;font-weight:600';
            var tab2 = document.createElement('button');
            tab2.textContent = '\u26a1 Lier une action';
            tab2.style.cssText = 'padding:0.5rem 1rem;border:none;background:transparent;color:var(--gray);border-radius:8px 8px 0 0;cursor:pointer;font-size:0.9rem';
            tabBar.appendChild(tab1);
            tabBar.appendChild(tab2);
            modal.appendChild(tabBar);

            // Panel 1: Link project
            var panel1 = document.createElement('div');
            panel1.id = 'subproject-panel-link-project';
            panel1.innerHTML = '<p style="color:var(--gray);text-align:center;padding:1rem">' + t('common.loading') + '</p>';
            modal.appendChild(panel1);

            // Panel 2: Link action
            var panel2 = document.createElement('div');
            panel2.id = 'subproject-panel-link-action';
            panel2.style.display = 'none';
            panel2.innerHTML = '<p style="color:var(--gray);text-align:center;padding:1rem">' + t('common.loading') + '</p>';
            modal.appendChild(panel2);

            // Close
            var closeRow = document.createElement('div');
            closeRow.style.cssText = 'text-align:right;margin-top:1rem';
            var closeBtn = document.createElement('button');
            closeBtn.textContent = '\u2715';
            closeBtn.style.cssText = 'background:none;border:none;font-size:1.2rem;cursor:pointer;color:var(--gray);padding:0.3rem';
            closeBtn.onclick = function() { overlay.remove(); };
            closeRow.appendChild(closeBtn);
            modal.appendChild(closeRow);

            overlay.appendChild(modal);
            document.body.appendChild(overlay);

            // Tab switching
            tab1.onclick = function() {
                panel1.style.display = ''; panel2.style.display = 'none';
                tab1.style.background = 'var(--gold-dark)'; tab1.style.color = 'white';
                tab2.style.background = 'transparent'; tab2.style.color = 'var(--gray)';
            };
            tab2.onclick = function() {
                panel1.style.display = 'none'; panel2.style.display = '';
                tab2.style.background = 'var(--gold-dark)'; tab2.style.color = 'white';
                tab1.style.background = 'transparent'; tab1.style.color = 'var(--gray)';
                // Lazy load actions tab on first click
                if (panel2.dataset.loaded !== 'true') loadActionsTab();
            };

            // === Load projects for Tab 1 (immediate) ===
            (async function() {
                try {
                    var res2 = await fetch(API + '/project/readProjectsByUserId', {
                        headers: authToken ? { Authorization: 'Bearer ' + authToken } : {}
                    });
                    var data2 = await res2.json();
                    var userProjects = (data2.projects || []).filter(function(p) { return p.id !== parentProjectId && !p.parentProjectId; });
                    
                    panel1.innerHTML = '';
                    var searchInput = document.createElement('input');
                    searchInput.type = 'text';
                    searchInput.placeholder = t('project.search-project') + '...';
                    searchInput.style.cssText = 'width:100%;padding:0.6rem;border:1px solid #ddd;border-radius:8px;margin-bottom:1rem;font-size:0.9rem;box-sizing:border-box';
                    panel1.appendChild(searchInput);

                    var listContainer = document.createElement('div');
                    listContainer.style.cssText = 'max-height:300px;overflow-y:auto';
                    panel1.appendChild(listContainer);

                    function renderList(filter) {
                        listContainer.innerHTML = '';
                        var filtered = userProjects.filter(function(p) {
                            return !filter || p.title.toLowerCase().indexOf(filter.toLowerCase()) >= 0;
                        }).slice(0, 20);
                        if (!filtered.length) {
                            listContainer.innerHTML = '<p style="color:var(--gray);font-style:italic;text-align:center;padding:1rem">Aucun projet trouv\u00e9</p>';
                            return;
                        }
                        filtered.forEach(function(p) {
                            var item = document.createElement('div');
                            item.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:0.6rem;border:1px solid #eee;border-radius:8px;margin-bottom:0.4rem';
                            var info = document.createElement('div');
                            info.innerHTML = '<strong style="font-size:0.9rem">' + escapeHtml(p.title) + '</strong>' + (p.location ? '<br><small style="color:var(--gray)">' + escapeHtml(translateLocation(p.location)) + '</small>' : '');
                            item.appendChild(info);
                            var linkBtn = document.createElement('button');
                            linkBtn.style.cssText = 'padding:0.3rem 0.8rem;font-size:0.8rem;background:var(--gold-dark);color:white;border:none;border-radius:6px;cursor:pointer';
                            linkBtn.textContent = t('project.link');
                            linkBtn.onclick = async function() {
                                linkBtn.disabled = true; linkBtn.textContent = '...';
                                try {
                                    var resp = await fetch(API + '/project/linkSubProject', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + authToken },
                                        body: JSON.stringify({ parentId: parentProjectId, childProjectId: p.id })
                                    });
                                    var result = await resp.json();
                                    if (!resp.ok) throw new Error(result.message || 'Error');
                                    overlay.remove();
                                    toast('Projet li\u00e9 avec succ\u00e8s !', 'success');
                                    viewProject(parentProjectId);
                                } catch(err) { alert('Erreur : ' + err.message); linkBtn.disabled = false; linkBtn.textContent = t('project.link'); }
                            };
                            item.appendChild(linkBtn);
                            listContainer.appendChild(item);
                        });
                    }
                    searchInput.oninput = function() { renderList(searchInput.value); };
                    renderList('');
                } catch(e) {
                    panel1.innerHTML = '<p style="color:#e74c3c;text-align:center;padding:1rem">' + t('msg.load-error') + ' : ' + e.message + '</p>';
                }
            })();

            // === Load actions for Tab 2 (lazy) ===
            async function loadActionsTab() {
                panel2.dataset.loaded = 'true';
                panel2.innerHTML = '<p style="color:var(--gray);text-align:center;padding:1rem">' + t('common.loading') + '</p>';
                try {
                    var res2 = await fetch(API + '/project/readProjectsByUserId', {
                        headers: authToken ? { Authorization: 'Bearer ' + authToken } : {}
                    });
                    var data2 = await res2.json();
                    var userProjects = (data2.projects || []).filter(function(p) { return p.id !== parentProjectId && !p.parentProjectId; });
                    
                    var allUserActions = [];
                    // Use Promise.all for parallel fetching
                    var fetches = userProjects.map(function(p) {
                        return fetch(API + '/project/readOneProjectById/' + p.id, {
                            headers: authToken ? { Authorization: 'Bearer ' + authToken } : {}
                        }).then(function(r) { return r.json(); }).then(function(d) {
                            var acts = (d.project && d.project.Actions) || [];
                            acts.forEach(function(a) {
                                allUserActions.push({ id: a.id, title: a.title, contains: a.contains, peopleNeeded: a.peopleNeeded, projectId: p.id, projectTitle: p.title, isPaid: a.isPaid });
                            });
                        }).catch(function() {});
                    });
                    await Promise.all(fetches);

                    panel2.innerHTML = '';
                    if (allUserActions.length === 0) {
                        panel2.innerHTML = '<p style="color:var(--gray);font-style:italic;text-align:center;padding:1rem">' + t('project.no-other-actions') + '</p>';
                        return;
                    }

                    var searchInput2 = document.createElement('input');
                    searchInput2.type = 'text';
                    searchInput2.placeholder = t('sa.search-placeholder');
                    searchInput2.style.cssText = 'width:100%;padding:0.6rem;border:1px solid #ddd;border-radius:8px;margin-bottom:1rem;font-size:0.9rem;box-sizing:border-box';
                    panel2.appendChild(searchInput2);

                    var listContainer2 = document.createElement('div');
                    listContainer2.style.cssText = 'max-height:300px;overflow-y:auto';
                    panel2.appendChild(listContainer2);

                    function renderActionList(filter) {
                        listContainer2.innerHTML = '';
                        var filtered = allUserActions.filter(function(a) {
                            return !filter || a.title.toLowerCase().indexOf(filter.toLowerCase()) >= 0 || a.projectTitle.toLowerCase().indexOf(filter.toLowerCase()) >= 0;
                        }).slice(0, 30);
                        if (!filtered.length) {
                            listContainer2.innerHTML = '<p style="color:var(--gray);font-style:italic;text-align:center;padding:1rem">Aucune action trouv\u00e9e</p>';
                            return;
                        }
                        filtered.forEach(function(a) {
                            var item = document.createElement('div');
                            item.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:0.6rem;border:1px solid #eee;border-radius:8px;margin-bottom:0.4rem';
                            var info = document.createElement('div');
                            info.innerHTML = '<strong style="font-size:0.9rem">' + (a.isPaid ? '\ud83d\udcb0 ' : '') + escapeHtml(a.title) + '</strong>' +
                                '<br><small style="color:var(--gray)">' + escapeHtml(a.projectTitle) + (a.peopleNeeded ? ' \u00b7 ' + a.peopleNeeded + ' ' + (a.engagementUnit ? escapeHtml(a.engagementUnit) : 'pers.') : '') + '</small>';
                            item.appendChild(info);
                            var linkBtn = document.createElement('button');
                            linkBtn.style.cssText = 'padding:0.3rem 0.8rem;font-size:0.8rem;background:var(--gold-dark);color:white;border:none;border-radius:6px;cursor:pointer';
                            linkBtn.textContent = t('project.link');
                            linkBtn.onclick = async function() {
                                linkBtn.disabled = true; linkBtn.textContent = '...';
                                try {
                                    var resp = await fetch(API + '/project/moveAction', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + authToken },
                                        body: JSON.stringify({ actionId: a.id, targetProjectId: parentProjectId })
                                    });
                                    var result = await resp.json();
                                    if (!resp.ok) throw new Error(result.message || 'Error');
                                    overlay.remove();
                                    toast('Action li\u00e9e avec succ\u00e8s !', 'success');
                                    viewProject(parentProjectId);
                                } catch(err) { alert('Erreur : ' + err.message); linkBtn.disabled = false; linkBtn.textContent = t('project.link'); }
                            };
                            item.appendChild(linkBtn);
                            listContainer2.appendChild(item);
                        });
                    }
                    searchInput2.oninput = function() { renderActionList(searchInput2.value); };
                    renderActionList('');
                } catch(e) {
                    panel2.innerHTML = '<p style="color:#e74c3c;text-align:center;padding:1rem">' + t('common.error') + ' : ' + e.message + '</p>';
                }
            }
        }

async function cpDeleteProject() {
    if (!window._cpEditingProjectId) return;
    var projectTitle = document.getElementById('proj-title')?.value || window._cpEditingProjectId;
    if (!confirm(t('project.confirm-delete') + '\n\n' + projectTitle + '\n\n' + (t('project.confirm-delete-warning') || 'Irreversible.'))) return;
    try {
        var resp = await fetch(API + '/project/deleteProject?projectId=' + window._cpEditingProjectId, {
            method: 'DELETE',
            headers: { 'Authorization': 'Bearer ' + authToken, 'Content-Type': 'application/json' }
        });
        var data = await resp.json();
        if (!resp.ok) throw new Error(data.message || 'Delete failed');
        toast(t('project.delete-success') || 'Projet supprimé avec succès !', 'success');
        window._cpEditingProjectId = null;
        window._cpEditShowForm = false;
        navigate('projects');
    } catch (err) {
        toast((t('project.delete-error') || 'Erreur') + ': ' + err.message, 'error');
    }
}


        // ========== TRANSLATION PANEL ==========
        var _cpTranslations = {};
        var _cpTransActiveLang = 'en';
        var _cpTransLangs = [
            { code: 'en', label: 'English', flag: 'EN' },
            { code: 'es', label: 'Espa\u00f1ol', flag: 'ES' },
            { code: 'it', label: 'Italiano', flag: 'IT' },
            { code: 'hi', label: '\u0939\u093f\u0928\u094d\u0926\u0940', flag: 'HI' },
            // Ajoutees avec les 4 nouvelles langues de la plateforme. Sans elles,
            // un createur ne pouvait pas saisir de titre allemand, russe, chinois
            // ou arabe, et sa fiche restait en francais pour ces lecteurs.
            { code: 'de', label: 'Deutsch', flag: 'DE' },
            { code: 'ru', label: '\u0420\u0443\u0441\u0441\u043a\u0438\u0439', flag: 'RU' },
            { code: 'zh', label: '\u4e2d\u6587', flag: 'ZH' },
            { code: 'ar', label: '\u0627\u0644\u0639\u0631\u0628\u064a\u0629', flag: 'AR' }
        ];
        
        function cpTransIsFilled(lang) {
            var t = _cpTranslations[lang];
            return t && t.title && t.title.trim() && t.description && t.description.trim();
        }
        
        function cpTransRenderTabs() {
            var container = document.getElementById('cp-trans-tabs');
            if (!container) return;
            var html = '';
            _cpTransLangs.forEach(function(l) {
                var filled = cpTransIsFilled(l.code);
                var status = filled ? '<span class="trans-status">\u2713</span>' : '<span class="trans-status" style="color:#cc4444">\u25cb</span>';
                html += '<div class="cp-trans-tab' + (_cpTransActiveLang === l.code ? ' active' : '') + '" onclick="cpTransSwitch(\'' + l.code + '\')">' + l.flag + status + '</div>';
            });
            container.innerHTML = html;
        }
        
        function cpTransSwitch(lang) {
            cpTransSaveCurrent();
            _cpTransActiveLang = lang;
            cpTransRenderTabs();
            cpTransRenderContent();
        }
        
        function cpTransSaveCurrent() {
            var lang = _cpTransActiveLang;
            if (!_cpTranslations[lang]) _cpTranslations[lang] = {};
            var fields = ['title', 'description', 'solution', 'mobilization'];
            fields.forEach(function(f) {
                var el = document.getElementById('cp-trans-' + f);
                        // Pre-fill inline translation fields
                        var _transFields = [{src:'proj-title',key:'title'},{src:'proj-description',key:'description'},{src:'proj-solution',key:'solution'},{src:'proj-mobilization',key:'mobilization'}];
                        Object.keys(_cpTranslations).forEach(function(lang) {
                            _transFields.forEach(function(f) {
                                var el = document.getElementById('trans-' + lang + '-' + f.src);
                                if (el && _cpTranslations[lang] && _cpTranslations[lang][f.key]) {
                                    el.value = _cpTranslations[lang][f.key];
                                }
                            });
                        });
                        setTimeout(cpUpdateTranslationFields, 100);
                if (el) _cpTranslations[lang][f] = el.value;
            });
        }
        
        function cpTransRenderContent() {
            var container = document.getElementById('cp-trans-content');
            if (!container) return;
            var lang = _cpTransActiveLang;
            var t = _cpTranslations[lang] || {};
            var frTitle = document.getElementById('proj-title') ? document.getElementById('proj-title').value : '';
            var frDesc = document.getElementById('proj-description') ? document.getElementById('proj-description').value : '';
            var frSol = document.getElementById('proj-solution') ? document.getElementById('proj-solution').value : '';
            var frMob = document.getElementById('proj-mobilization') ? document.getElementById('proj-mobilization').value : '';
            
            var fields = [
                { key: 'title', label: 'Titre', ref: frTitle, type: 'input' },
                { key: 'description', label: 'Description (probl\u00e8me)', ref: frDesc, type: 'textarea' },
                { key: 'solution', label: 'Solution', ref: frSol, type: 'textarea' },
                { key: 'mobilization', label: t('project.mobilization-label'), ref: frMob, type: 'textarea' }
            ];
            
            var html = '';
            fields.forEach(function(f) {
                html += '<div class="cp-trans-field">';
                html += '<label>' + f.label + '</label>';
                if (f.ref) {
                    var refText = f.ref.length > 150 ? f.ref.substring(0, 150) + '...' : f.ref;
                    html += '<div class="cp-trans-ref">' + '🇫🇷' + ' ' + escapeHtml(refText) + '</div>';
                }
                if (f.type === 'textarea') {
                    html += '<textarea id="cp-trans-' + f.key + '" class="metro-input" rows="3" oninput="cpTransUpdateField(\'' + f.key + '\', this.value)">' + escapeHtml(t[f.key] || '') + '</textarea>';
                } else {
                    html += '<input type="text" id="cp-trans-' + f.key + '" class="metro-input" value="' + escapeHtml(t[f.key] || '') + '" oninput="cpTransUpdateField(\'' + f.key + '\', this.value)">';
                }
                html += '</div>';
            });
            
            container.innerHTML = html;
        }
        
        function cpTransUpdateField(key, value) {
            if (!_cpTranslations[_cpTransActiveLang]) _cpTranslations[_cpTransActiveLang] = {};
            _cpTranslations[_cpTransActiveLang][key] = value;
            cpTransRenderTabs();
        }
        
        function cpTransPrev() {
            cpTransSaveCurrent();
            document.getElementById('cp-translations-panel').style.display = 'none';
            for (var i = 1; i <= PROJECT_STEPS; i++) {
                var el = document.getElementById('proj-step-' + i);
                if (el) el.style.display = '';
            }
            document.getElementById('proj-step-7').classList.add('active');
            cpProjectStep = 7;
            cpRenderCurrentView();
        }
        
        function cpTransNext() {
            cpTransSaveCurrent();
            document.getElementById('cp-translations-panel').style.display = 'none';
            for (var i = 1; i <= PROJECT_STEPS; i++) {
                var el = document.getElementById('proj-step-' + i);
                if (el) el.style.display = '';
            }
            if (window._cpEditingProjectId) {
                handleCreateProject(null);
            } else if (cpActionLines.length === 0) {
                cpAddActionLine();
            } else {
                var allComplete = cpActionLines.every(function(_, i) { return isActionComplete(i); });
                if (allComplete) {
                    handleCreateProject(null);
                } else {
                    cpActiveLine = 'action';
                    cpEditingActionIdx = 0;
                    cpActionStep = 1;
                    cpRenderCurrentView();
                }
            }
        }
        

        function cpUpdateTranslationFields() {
            var isGlobal = (window._cpScope === 'mondiale' || window._cpScope === 'international');
            var ids = ['proj-title', 'proj-description', 'proj-solution', 'proj-mobilization'];
            ids.forEach(function(fid) {
                var el = document.getElementById('trans-inline-' + fid);
                if (el) {
                    if (isGlobal) { el.classList.add('visible'); }
                    else { el.classList.remove('visible'); }
                }
            });
        }
        function cpSyncInlineTranslations() {
            var codes = ['en', 'es', 'it', 'hi', 'de', 'ru', 'zh', 'ar'];
            var fields = [
                {src: 'proj-title', key: 'title'},
                {src: 'proj-description', key: 'description'},
                {src: 'proj-solution', key: 'solution'},
                {src: 'proj-mobilization', key: 'mobilization'}
            ];
            codes.forEach(function(code) {
                if (!_cpTranslations[code]) _cpTranslations[code] = {};
                fields.forEach(function(f) {
                    var el = document.getElementById('trans-' + code + '-' + f.src);
                    if (el && el.value.trim()) {
                        _cpTranslations[code][f.key] = el.value.trim();
                    }
                });
            });
        }
        function cpShowTranslations() {
            for (var i = 1; i <= PROJECT_STEPS; i++) {
                var el = document.getElementById('proj-step-' + i);
                if (el) { el.classList.remove('active'); el.style.display = 'none'; }
            }
            document.getElementById('project-steps').style.display = 'block';
            var panel = document.getElementById('cp-translations-panel');
            if (panel) {
                panel.style.display = 'block';
                cpTransRenderTabs();
                cpTransRenderContent();
            }
        }
        
        function cpBuildTranslationsPayload() {
            cpTransSaveCurrent();
            var payload = {};
            _cpTransLangs.forEach(function(l) {
                var t = _cpTranslations[l.code];
                if (t && (t.title || t.description || t.solution || t.mobilization)) {
                    payload[l.code] = {
                        title: t.title || '',
                        description: t.description || '',
                        solution: t.solution || '',
                        mobilization: t.mobilization || ''
                    };
                }
            });
            return payload;
        }
        
        
        var _cpSelectedLabels = [];
        function cpToggleLabel(key, el) {
            var idx = _cpSelectedLabels.indexOf(key);
            if (idx >= 0) {
                _cpSelectedLabels.splice(idx, 1);
                if (el) el.classList.remove('selected');
            } else {
                _cpSelectedLabels.push(key);
                if (el) el.classList.add('selected');
            }
        }
        function cpRenderLabels() {
            var grid = document.getElementById('cp-labels-grid');
            if (!grid) return;
            var html = '';
            Object.keys(LABELS).forEach(function(key) {
                var l = LABELS[key];
                var sel = _cpSelectedLabels.includes(key);
                html += '<div class="metro-scope-btn' + (sel ? ' selected' : '') + '" onclick="cpToggleLabel(\'' + key + '\', this)" style="padding:0.35rem 0.7rem;font-size:0.82rem;cursor:pointer;min-width:auto;display:inline-flex;align-items:center;gap:0.25rem">' + l.icon + ' ' + labelName(l) + '</div>';
            });
            grid.innerHTML = html;
        }
        
        function showEditProject(projectId) {
    // Set edit mode BEFORE navigate so buildMetroLines renders correctly
    window._cpEditingProjectId = projectId;
    window._cpEditShowForm = false;
    navigate('create-project');
    history.replaceState({ page: 'create-project', editProjectId: projectId }, '', basePath + avecLangue('/edit/' + projectId));

            fetch(`${API}/project/readOneProjectById/${projectId}`, { headers: authToken ? { Authorization: "Bearer " + authToken } : {} })
                .then(r => r.json())
                .then(data => {
                    const project = data.project || data;
                    const actions = project.Actions || [];

                    // Set editing mode
                    window._cpEditingProjectId = projectId;
                    window._cpEditShowForm = false;

                    // Pre-fill project fields
                    document.getElementById('proj-title').value = project.title || '';
                    document.getElementById('proj-description').value = project.description || '';
                    document.getElementById('proj-solution').value = project.solution || '';
                    document.getElementById('proj-mobilization').value = project.mobilization || '';
                    // Le bloc « Donnees et methode » est replie : sans ce pre-remplissage
                    // silencieux, une modification du projet l'effacerait.
                    var _dmEdit = document.getElementById('proj-datamethod');
                    if (_dmEdit) {
                        _dmEdit.value = project.dataMethod || '';
                        if (project.dataMethod) {
                            var _dmBox = _dmEdit.closest('details');
                            if (_dmBox) _dmBox.open = true;
                        }
                    }
                    document.getElementById('proj-location').value = project.location || '';
                    // Pre-fill labels
                    _cpSelectedLabels = project.labels || [];
                    // Pre-fill translations
                    _cpTranslations = {};
                    if (project.translations && typeof project.translations === 'object') {
                        Object.keys(project.translations).forEach(function(lang) {
                            var t = project.translations[lang];
                            if (t && typeof t === 'object') {
                                _cpTranslations[lang] = {
                                    title: t.title || '',
                                    description: t.description || '',
                                    solution: t.solution || '',
                                    mobilization: t.mobilization || ''
                                };
                            }
                        });
                    }
                    // Pre-fill country selector if international scope
                    if (project.scope === 'international' && project.location) {
                        window._cpSelectedCountries = [];
                        var locNames = project.location.split(',').map(function(s) { return s.trim(); });
                        _cpCountries.forEach(function(c) {
                            if (locNames.includes(c[1])) window._cpSelectedCountries.push(c[0]);
                        });
                    } else {
                        window._cpSelectedCountries = [];
                    }

                    // Set scope
                    window._cpScope = project.scope || 'local';
                    document.querySelectorAll('.metro-scope-btn').forEach(b => b.classList.remove('selected'));
                    const scopeBtn = document.querySelector(`.metro-scope-btn[onclick*="'${project.scope || 'local'}'"]`);
                    if (scopeBtn) scopeBtn.classList.add('selected');

                    // Set dates / timeless
                    if (project.start && project.end) {
                        document.getElementById('proj-start').value = project.start.split('T')[0];
                        document.getElementById('proj-end').value = project.end.split('T')[0];
                        document.getElementById('proj-timeless').checked = false;
                        document.getElementById('proj-dates-grid').style.display = 'grid';
                    } else {
                        document.getElementById('proj-timeless').checked = true;
                        document.getElementById('proj-dates-grid').style.display = 'none';
                    }

                    // Pre-fill action lines from existing actions (preserve IDs)
                    cpActionLines = actions.map(a => ({
                        _actionId: a.id,
                        title: a.title || '',
                        desc: a.contains || '',
                        peopleNeeded: a.peopleNeeded || 1,
                        deadlineValue: a.deadlineValue || 1,
                        deadlineUnit: a.deadlineUnit || 'days',
                        workDurationValue: a.workDurationValue || 1,
                        workDurationUnit: a.workDurationUnit || 'days',
                        actionType: a.actionType || 'one-time',
                        actionDays: Array.isArray(a.actionDays) ? a.actionDays.map(d => ['','mon','tue','wed','thu','fri','sat','sun'][d] || '').filter(Boolean).join(',') : (a.actionDays || ''),
                        start: a.start ? a.start.split('T')[0] : '',
                        end: a.end ? a.end.split('T')[0] : '',
                        actB4Threshold: (a.actB4Threshold === 'active' || a.actB4Threshold === '1') ? '1' : '0',
                        actionLocation: a.actionLocation || 'online',
                        actionAddress: a.actionAddress || '',
                        actionDependance: (a.actionDependance === 'none' || a.actionDependance === '0' || a.actionDependance === undefined) ? '0' : '1',
                        actionDependanceIds: (function() {
                            if (a.actionDependance && a.actionDependance.startsWith('dep:')) {
                                var depUuid = a.actionDependance.substring(4);
                                var depIdx = actions.findIndex(function(x) { return x.id === depUuid; });
                                return depIdx >= 0 ? [String(depIdx)] : [];
                            }
                            return [];
                        })(),
                        tags: a.tags || [],
                        isPaid: a.isPaid || false,
                        payDescription: a.payDescription || '',
                        skills: a.skills || [],
                        translations: a.translations || {}
                    }));

                    // Reset navigation
                    cpProjectStep = 1;
                    cpActiveLine = 'project';
                    cpEditingActionIdx = -1;
                    cpActionStep = 1;

                    // Change title to project name (centered + clickable link to project)
                    const titleEl = document.querySelector('#page-create-project h2');
                    if (titleEl) {
                        titleEl.innerHTML = '<a href="' + basePath + avecLangue('/projets/' + projectId) + '" style="color:inherit;text-decoration:none;cursor:pointer" onclick="event.preventDefault();viewProject(\'' + projectId + '\')">' + escapeHtml(project.title) + '</a>';
                        titleEl.style.textAlign = 'center';
                        titleEl.style.flex = '1';
                        var delBtn = document.getElementById('metro-delete-project-btn');
                        if (delBtn) { delBtn.style.display = 'inline-block'; delBtn.title = t('project.delete-project') + ': ' + project.title; }
                        titleEl.removeAttribute('data-i18n');
                    }

                    cpRenderCurrentView();
                })
                .catch(err => {
                    toast(t('msg.load-error'), 'error');
                    console.error(err);
                    window._cpEditingProjectId = null;
                    window._cpEditShowForm = false;
                    navigate('projects');
                });
        }

        async function handleUpdateProject(e, projectId) {
            e.preventDefault();
            if (!authToken) { navigate('login'); return; }
            const title = document.getElementById('edit-proj-title').value;
            const description = document.getElementById('edit-proj-description').value;
            const solution = document.getElementById('edit-proj-solution').value;
            const mobilization = document.getElementById('edit-proj-mobilization').value;
            const start = document.getElementById('edit-proj-start').value;
            const end = document.getElementById('edit-proj-end').value;
            const errEl = document.getElementById('edit-project-error');
            errEl.textContent = '';

            try {
                const res = await fetch(`${API}/project/updateProject/${projectId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ title, description, solution, mobilization, start, end, scope, collection, location })
                });
                const data = await res.json();
                if (res.ok) {
                    toast(t('msg.project-updated'), 'success');
                    viewProject(projectId);
                } else {
                    errEl.textContent = data.message || 'Erreur';
                }
            } catch (e) {
                errEl.textContent = t('msg.server-error');
            }
        }

        async function toggleLaunch(projectId, isLaunched) {
            if (!authToken) { navigate('login'); return; }
            try {
                const res = await fetch(`${API}/project/toggleLaunchProject/${projectId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ isLaunched })
                });
                if (res.ok) {
                    toast(isLaunched ? t('project.launch-done') : t('project.stop-done'), 'success');
                    viewProject(projectId);
                } else {
                    const data = await res.json().catch(function() { return {}; });
                    if (res.status === 409 && data.unmet && data.unmet.length) {
                        toast(t('project.launch-refused', { n: data.unmet.length }) + ' — ' + data.unmet.map(function(a) { return a.title + ' (' + a.engaged + '/' + a.needed + ')'; }).join(', '), 'error');
                    } else {
                        toast(data.message || 'Erreur', 'error');
                    }
                }
            } catch (e) {
                toast(t('msg.server-error'), 'error');
            }
        }

        // ========== ACTION MANAGEMENT ==========
        // ========== ACTION CREATION WIZARD ==========
        let awStep = 1;
        let awProjectId = null;
        let awData = {};        // stores all collected answers
        let awDepActions = [];  // dependent action IDs (Q8b)

        function showCreateAction(projectId) {
            navigate('project-detail');
            awProjectId = projectId;
            awStep = 1;
            awData = {};
            awDepActions = [];
            const container = document.getElementById('project-detail-content');
            container.innerHTML = `
                <div class="form-container" style="max-width:650px">
                    <h2>Créer une action</h2>
                    <div id="aw-progress" style="display:flex;gap:4px;margin-bottom:2rem">${'<div class="aw-step-dot"></div>'.repeat(8)}</div>
                    <div id="aw-error" class="form-error" style="margin-bottom:1rem"></div>

                    <div class="aw-step" id="aw-step-1">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q1. Titre de l'action</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Donnez un titre clair et descriptif.</p>
                        <input type="text" id="aw-title" placeholder="Ex: Distribution de repas" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:1rem">
                        <div style="margin-top:1.2rem"><button type="button" class="btn btn-primary" onclick="awNext()">Suivant</button></div>
                    </div>

                    <div class="aw-step" id="aw-step-2" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q2. Description détaillée</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Décrivez ce qu'il faut faire concrètement.</p>
                        <textarea id="aw-contains" placeholder="' + t('aw.contains-placeholder') + '" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:1rem;min-height:100px"></textarea>
                        <div style="margin-top:1.2rem;display:flex;gap:0.8rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(1)"><span data-i18n="common.back">Retour</span></button>
                            <button type="button" class="btn btn-primary" onclick="awNext()">Suivant</button>
                        </div>
                    </div>

                    <div class="aw-step" id="aw-step-3" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q3. Participants requis</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Combien de personnes doivent s'engager pour que l'action soit viable ?</p>
                        <input type="number" id="aw-peopleNeeded" min="1" value="5" placeholder="5" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:1rem">
                        <div style="margin-top:1.2rem;display:flex;gap:0.8rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(2)"><span data-i18n="common.back">Retour</span></button>
                            <button type="button" class="btn btn-primary" onclick="awNext()">Suivant</button>
                        </div>
                    </div>

                    <div class="aw-step" id="aw-step-4" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q4. Seuil de participation</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Quel pourcentage ou nombre exact déclenche l'action ?</p>
                        <input type="number" id="aw-peopleThreshold" value="" min="1" step="1" placeholder="Ex: 100 (nombre de personnes)" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:1rem">
                        <p style="font-size:0.78rem;color:var(--gray);margin-top:0.5rem" data-i18n="aw.threshold-help">Nombre entier de personnes dont l'engagement déclenche l'action. Un pourcentage (« 100% ») ne peut jamais être atteint : le seuil est comparé à la somme des coefficients de crédibilité des signataires.</p>
                        <div style="margin-top:1.2rem;display:flex;gap:0.8rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(3)"><span data-i18n="common.back">Retour</span></button>
                            <button type="button" class="btn btn-primary" onclick="awNext()">Suivant</button>
                        </div>
                    </div>

                    <div class="aw-step" id="aw-step-5" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q5. Type d'action</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Quelle est la fréquence de cette action ?</p>
                        <div style="display:flex;flex-direction:column;gap:0.6rem">
                            <button type="button" class="aw-type-opt" onclick="awSetType('one-time')">🔵 Une fois — l'action se déroule sur une période définie</button>
                            <button type="button" class="aw-type-opt" onclick="awSetType('repeated')">🟡 Répétée — l'action se répète certains jours</button>
                            <button type="button" class="aw-type-opt" onclick="awSetType('ongoing')">🟢 Continue — l'action est permanente, sans date de fin</button>
                        </div>
                        <div style="margin-top:1.2rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(4)"><span data-i18n="common.back">Retour</span></button>
                        </div>
                    </div>

                    <div class="aw-step" id="aw-step-6a" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:1rem">Q6. Période de l'action</p>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
                            <div><label style="font-size:0.9rem;color:var(--gray)">' + t('aw.start-date') + '</label><input type="date" id="aw-start" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:1rem"></div>
                            <div><label style="font-size:0.9rem;color:var(--gray)">' + t('aw.end-date') + '</label><input type="date" id="aw-end" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:1rem"></div>
                        </div>
                        <div style="margin-top:1.2rem;display:flex;gap:0.8rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(5)"><span data-i18n="common.back">Retour</span></button>
                            <button type="button" class="btn btn-primary" onclick="awAfterDates()">Suivant</button>
                        </div>
                    </div>

                    <div class="aw-step" id="aw-step-6b" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q6b. Jours de l'action</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Quels jours l'action se déroule-t-elle ? (1=Lun, 2=Mar, ... 7=Dim)</p>
                        <div id="aw-days-checkboxes" style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1rem">
                            ${['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map((d,i) => '<label style="display:flex;align-items:center;gap:0.3rem;padding:8px 14px;border:2px solid #eee;border-radius:8px;cursor:pointer"><input type="checkbox" value="'+(i+1)+'" class="aw-day-cb" '+(i<5?'checked':'')+'>'+d+'</label>').join('')}
                        </div>
                        <div style="margin-top:1.2rem;display:flex;gap:0.8rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(5)"><span data-i18n="common.back">Retour</span></button>
                            <button type="button" class="btn btn-primary" onclick="awGoTo(7)">Suivant</button>
                        </div>
                    </div>

                    <div class="aw-step" id="aw-step-7" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q7. Participation avant le seuil</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Peut-on s'engager avant que le seuil de participants soit atteint ?</p>
                        <div style="display:flex;gap:0.8rem">
                            <button type="button" class="aw-type-opt" id="aw-actb4-0" onclick="awSetActB4('0')" style="flex:1;justify-content:center">Non — attendre le seuil</button>
                            <button type="button" class="aw-type-opt" id="aw-actb4-1" onclick="awSetActB4('1')" style="flex:1;justify-content:center">Oui — participation immédiate</button>
                        </div>
                        <div style="margin-top:1.2rem">
                            <button type="button" class="btn btn-outline" onclick="awGoToPrevFrom7()"><span data-i18n="common.back">Retour</span></button>
                        </div>
                    </div>

                    
                    <div class="aw-step" id="aw-step-9" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q9. Après le seuil</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Une fois le seuil atteint, acceptez-vous encore des participants ?</p>
                        <div style="display:flex;gap:0.8rem">
                            <button type="button" class="aw-type-opt" id="aw-extra-0" onclick="awSetExtraSigners(false)" style="flex:1;justify-content:center">Non — fermer au seuil</button>
                            <button type="button" class="aw-type-opt" id="aw-extra-1" onclick="awSetExtraSigners(true)" style="flex:1;justify-content:center">Oui — toujours ouvert</button>
                        </div>
                        <div style="margin-top:1.2rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(7)"><span data-i18n="common.back">Retour</span></button>
                        </div>
                    </div>

<div class="aw-step" id="aw-step-8" style="display:none">
                        <p style="font-size:1.1rem;color:var(--dark);margin-bottom:0.3rem">Q8. Dépendance</p>
                        <p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">Cette action est-elle conditionnée à d'autres actions du projet ?</p>
                        <div style="display:flex;gap:0.8rem;margin-bottom:1.2rem">
                            <button type="button" class="aw-type-opt aw-dep-btn" id="aw-dep-0" onclick="awSetDependence('0')" style="flex:1;justify-content:center">Non — action autonome</button>
                            <button type="button" class="aw-type-opt aw-dep-btn" id="aw-dep-1" onclick="awSetDependence('1')" style="flex:1;justify-content:center">Oui — dépend d'autres actions</button>
                        </div>
                        <div id="aw-dep-actions" style="display:none;background:var(--warm-2);padding:1rem;border-radius:8px;margin-bottom:1rem">
                            <p style="font-size:0.9rem;color:var(--dark);margin-bottom:0.5rem">Lesquelles ?</p>
                            <div id="aw-dep-actions-list"><p style="font-size:0.85rem;color:var(--gray)">' + t('common.loading') + '</p></div>
                        </div>
                        <div style="display:flex;gap:0.8rem">
                            <button type="button" class="btn btn-outline" onclick="awGoTo(9)"><span data-i18n="common.back">Retour</span></button>
                            <button type="submit" class="btn btn-primary" id="aw-submit-btn" onclick="handleCreateActionWizard(event)" style="display:none">Créer l'action</button>
                        </div>
                    </div>
                </div>
            `;
            awUpdateProgress();
        }
