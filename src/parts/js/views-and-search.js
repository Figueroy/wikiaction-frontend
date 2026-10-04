        
        function downloadIcs(actionId) {
            const calItems = window._calendarActions || [];
            const action = calItems.find(a => a.id === actionId);
            if (!action) return;
            const links = generateCalendarLinks(action);
            if (!links) return;
            const blob = new Blob([links.ics], { type: 'text/calendar;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = (links.title || 'wikiaction').replace(/[^a-zA-Z0-9 _-]/g, '').substring(0, 50) + '.ics';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }

        async function loadMyCalendar() {
            const container = document.getElementById('my-calendar-list');
            try {
                const res = await fetch(`${API}/userAction/readActionsSignedByUser`, {
                    headers: { 'Authorization': `Bearer ${authToken}` }
                });
                const data = await res.json();
                const actions = data.signedActions || data || [];
                
                // Filter: only show actions from launched projects (project threshold met)
                const triggered = actions.filter(a => a.isLaunched);
                window._calendarActions = triggered;
                
                if (!triggered.length) {
                    container.innerHTML = `<p style="color:var(--gray)">${t('dashboard.no-calendar')}</p>`;
                    return;
                }
                
                // Sort by date
                const now = new Date();
                const sorted = [...triggered].sort((a, b) => {
                    const da = new Date(a.start || a.end || '2099-12-31');
                    const db = new Date(b.start || b.end || '2099-12-31');
                    return da - db;
                });
                
                // Group: not realized first (upcoming deadline), then realized
                const notRealized = sorted.filter(a => !a.realized);
                const realized = sorted.filter(a => a.realized);
                
                let html = '';
                
                if (notRealized.length) {
                    html += `<p style="font-weight:600;color:var(--gold-dark);margin-bottom:0.5rem;font-size:0.85rem">${t('dashboard.deadlines')} (${notRealized.length})</p>`;
                    html += notRealized.map(a => {
                        // Calculate next occurrence date for repeated actions
                        let nextDate = null;
                        if (a.actionType === 'repeated' && a.actionDays && a.actionDays.length > 0) {
                            const today = new Date();
                            today.setHours(0,0,0,0);
                            const todayDay = today.getDay() || 7; // 1=Mon..7=Sun
                            // Find next matching day
                            for (let offset = 0; offset <= 7; offset++) {
                                const checkDay = ((todayDay + offset - 1) % 7) + 1;
                                if (a.actionDays.includes(checkDay)) {
                                    nextDate = new Date(today);
                                    nextDate.setDate(today.getDate() + offset);
                                    break;
                                }
                            }
                        } else {
                            nextDate = new Date(a.start || a.end);
                        }
                        
                        const dateStr = (!nextDate || isNaN(nextDate.getTime())) ? t('action.flexible') : nextDate.toLocaleDateString(getLocale(), {weekday:'short', month:'short', day:'numeric'});
                        const isPast = nextDate && nextDate < now;
                        const dateColor = isPast ? '#c0392b' : 'var(--gold-dark)';
                        
                        // Build deadline/duration info
                        let metaInfo = '';
                        if (a.deadlineValue && a.deadlineUnit) {
                            const dUnit = a.deadlineUnit === 'weeks' ? (t('cal.weeks') || 'sem.') : (t('cal.days') || 'j');
                            metaInfo += `<span style="font-size:0.7rem;color:var(--gray)">⏱️ ${a.deadlineValue}${dUnit.charAt(0)}</span>`;
                        }
                        if (a.workDurationValue && a.workDurationUnit) {
                            const wUnit = a.workDurationUnit === 'weeks' ? (t('cal.weeks') || 'sem.') : a.workDurationUnit === 'days' ? (t('cal.days') || 'j') : 'h';
                            metaInfo += `<span style="font-size:0.7rem;color:var(--gray);margin-left:0.5rem">⚙️ ${a.workDurationValue}${wUnit.charAt(0)}</span>`;
                        }
                        // Show project name
                        const projName = a.projectTitle ? `<span style="font-size:0.65rem;color:var(--gray);display:block;margin-top:1px">${escapeHtml(a.projectTitle)}</span>` : '';
                        
                        return `<div class="calendar-item" style="padding:0.5rem 0.5rem;border-bottom:1px solid #eee;${isPast ? 'background:#fff8f0;' : ''}">
                            <div style="display:flex;align-items:center;gap:0.6rem">
                                <label style="display:flex;align-items:center;gap:0.3rem;cursor:pointer;flex-shrink:0" onclick="event.stopPropagation()">
                                    <input type="checkbox" onchange="toggleRealizedAction('${a.id}', this.checked)" style="width:16px;height:16px;cursor:pointer;accent-color:var(--gold)">
                                </label>
                                <span style="font-weight:600;font-size:0.8rem;color:${dateColor};min-width:80px">${dateStr}</span>
                                <a style="flex:1;cursor:pointer;text-decoration:none;color:inherit" href="${basePath}${avecLangue('/projets/' + a.projectId || a.ProjectId)}" onclick="event.preventDefault();viewProject('${a.projectId || a.ProjectId}')">
                                    <span style="font-size:0.85rem">${escapeHtml(a.title || '')}</span>
                                    ${projName}
                                </div>
                                ${metaInfo}
                                ${isPast ? '<span style="font-size:0.65rem;color:#c0392b;font-weight:600">'+t('dashboard.overdue')+'</span>' : ''}
                                ${(() => {
                                    const links = generateCalendarLinks(a);
                                    if (!links) return '';
                                    return '<span class="cal-export">'
                                        + '<a class="cal-export-btn" href="' + links.gcal + '" target="_blank" rel="noopener" title="Google Calendar" onclick="event.stopPropagation()">📅</a>'
                                        + '<a class="cal-export-btn" href="' + links.outlook + '" target="_blank" rel="noopener" title="Outlook" onclick="event.stopPropagation()">📧</a>'
                                        + '<span class="cal-export-btn" title="Télécharger .ics" onclick="event.stopPropagation();downloadIcs(\'' + a.id + '\')">💾</span>'
                                        + '</span>';
                                })()}
                            </div>
                        </div>`;
                    }).join('');
                }
                
                if (realized.length) {
                    html += `<p style="font-weight:600;color:var(--success);margin:0.8rem 0 0.5rem 0;font-size:0.85rem">${t('dashboard.completed')} (${realized.length})</p>`;
                    html += realized.map(a => {
                        const date = new Date(a.start || a.end);
                        const dateStr = isNaN(date.getTime()) ? '-' : date.toLocaleDateString(getLocale(), {month:'short', day:'numeric'});
                        return `<div class="calendar-item" style="display:flex;align-items:center;gap:0.6rem;padding:0.4rem 0.5rem;border-bottom:1px solid #f5f5f5;opacity:0.6">
                            <label style="display:flex;align-items:center;gap:0.3rem;cursor:pointer;flex-shrink:0" onclick="event.stopPropagation()">
                                <input type="checkbox" checked onchange="toggleRealizedAction('${a.id}', this.checked)" style="width:16px;height:16px;cursor:pointer;accent-color:var(--gold)">
                            </label>
                            <span style="font-weight:600;font-size:0.75rem;color:var(--gray);min-width:80px">${dateStr}</span>
                            <span style="flex:1;font-size:0.8rem;text-decoration:line-through;cursor:pointer" onclick="viewProject('${a.projectId || a.ProjectId}')">${escapeHtml(a.title || '')}</span>
                        </div>`;
                    }).join('');
                }
                
                container.innerHTML = html || `<p style="color:var(--gray)">${t('dashboard.no-calendar')}</p>`;
            } catch (e) {
                console.error('loadMyProjects error:', e, e.stack);
                container.innerHTML = '<p style="color:red;font-family:monospace;font-size:0.8rem;padding:1rem">ERROR: '+e.message+'</p>';
            }
        }

        async function toggleRealizedAction(actionId, realized) {
            try {
                const res = await fetch(`${API}/userAction/toggleRealized`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ actionId, realized })
                });
                if (res.ok) {
                    loadMyCalendar();
                } else {
                    const data = await res.json();
                    toast(data.message || t('stats.error'), 'error');
                }
            } catch (e) {
                toast('Erreur: ' + e.message, 'error');
            }
        }

        var dashLaunchedFilterOn = false;
        function toggleDashLaunchedFilter(btn) {
            dashLaunchedFilterOn = !dashLaunchedFilterOn;
            btn.classList.toggle('active-sort', dashLaunchedFilterOn);
            loadMyProjects();
        }

        async function loadMyEngagements() {
            const container = document.getElementById('my-engagements-list');
            if (!authToken) {
                container.innerHTML = '<p style="color:var(--gray)">'+t('auth.login-required')+'</p>';
                return;
            }
            container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
            try {
                const res = await fetch(`${API}/userAction/readActionsSignedByUser`, {
                    headers: { 'Authorization': `Bearer ${authToken}` }
                });
                if (!res.ok) throw new Error('Status ' + res.status);
                const data = await res.json();
                const actions = data.signedActions || [];
                
                if (!actions.length) {
                    container.innerHTML = '<p style="color:var(--gray);text-align:center;padding:2rem 0">'+t('dashboard.no-engagements')+'</p>';
                    return;
                }
                
                // Group by projectId
                const byProject = {};
                actions.forEach(a => {
                    if (!byProject[a.projectId]) byProject[a.projectId] = [];
                    byProject[a.projectId].push(a);
                });
                
                let html = '';
                for (const pid in byProject) {
                    const pActions = byProject[pid];
                    const first = pActions[0];
                    const projTitle = first.projectTitle || ('Projet ' + pid.substring(0,8));
                    
                    html += '<div class="engagement-group" style="margin-bottom:1.2rem">';
                    html += '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.5rem;cursor:pointer" onclick="viewProject(\''+pid+'\')">';
                    html += '<h4 style="margin:0;font-size:0.95rem;color:var(--dark)">'+escapeHtml(projTitle)+'</h4>';
                    html += '<span style="font-size:0.7rem;color:var(--gray)">('+pActions.length+' '+t('dashboard.tab-actions').toLowerCase()+')</span>';
                    html += '</div>';
                    
                    pActions.forEach(a => {
                        const pct = a.peopleNeeded > 0 ? Math.round((a.signedCount / a.peopleNeeded) * 100) : 0;
                        const pctLabel = pct + '% (' + Math.round(a.signedCount) + '/' + a.peopleNeeded + ')';
                        const realizedChecked = a.realized ? 'checked' : '';
                        let realizedLabel = '';
                        if (a.validatedBy) {
                            realizedLabel = ' <span style="font-size:0.7rem;color:#2e7d32;font-weight:600">✅ Validé</span>';
                        } else if (a.realized) {
                            realizedLabel = ' <span style="font-size:0.7rem;color:#e65100;font-weight:600">🟠 Déclaré</span>';
                        }
                        
                        html += '<div class="engagement-card" style="padding:0.6rem 0.8rem;margin-bottom:0.4rem;border-left:3px solid var(--gold);border-radius:4px;background:var(--card-bg,rgba(0,0,0,0.02))">';
                        html += '<div style="display:flex;justify-content:space-between;align-items:start;gap:0.5rem;flex-wrap:wrap">';
                        html += '<div style="flex:1;min-width:0">';
                        html += '<div style="font-weight:600;font-size:0.88rem;color:var(--dark)">'+escapeHtml(a.title || a.contains || 'Action')+'</div>';
                        html += '<div class="progress-bar" style="height:6px;margin:4px 0"><div class="fill" style="width:'+Math.min(pct,100)+'%"></div></div>';
                        html += '<span style="font-size:0.72rem;color:var(--gray)">'+pctLabel+'</span>'+realizedLabel;
                        html += '</div>';
                        html += '<div style="display:flex;align-items:center;gap:0.5rem;flex-shrink:0">';
                        html += '<label style="display:flex;align-items:center;gap:3px;font-size:0.72rem;color:var(--gray);cursor:pointer;white-space:nowrap">';
                        html += '<input type="checkbox" '+realizedChecked+' onchange="toggleRealizedAction(\''+a.id+'\', this.checked)" style="width:14px;height:14px;cursor:pointer;accent-color:var(--gold)">';
                        html += t('profile.realized');
                        html += '</label>';
                        html += '<button class="btn btn-small btn-unengage" onclick="unsignActionFromDash(\''+a.id+'\')" style="background:#fff3e0;color:#e65100;border:1px solid #ff9800;padding:2px 8px;font-size:0.7rem;border-radius:4px;cursor:pointer;white-space:nowrap">'+t('dashboard.unengage')+'</button>';
                        html += '</div>';
                        html += '</div>';
                        html += '</div>';
                    });
                    
                    html += '</div>';
                }
                
                container.innerHTML = html;
            } catch (e) {
                container.innerHTML = '<p style="color:var(--gray);text-align:center">'+t('stats.error')+'</p>';
            }
        }
        
        async function unsignActionFromDash(actionId) {
            if (!authToken) return;
            try {
                const res = await fetch(`${API}/userAction/signOrUnsignActions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                    body: JSON.stringify({ actionsData: [{ id: actionId, isSigned: false }] })
                });
                if (res.ok) {
                    toast(t('dashboard.unengage')+' ✓', 'success');
                    loadMyEngagements();
                } else {
                    toast(t('stats.error'), 'error');
                }
            } catch (e) {
                toast('Erreur: ' + e.message, 'error');
            }
        }
        
        async function loadMyProjects(sortBy) {
            if (!sortBy) sortBy = dashCurrentSort;
            // Toggle direction if same sort clicked again
            if (sortBy === dashCurrentSort) {
                dashSortDir *= -1;
            } else {
                dashSortDir = -1;
            }
            dashCurrentSort = sortBy;
            document.querySelectorAll('#dash-sort-date, #dash-sort-size, #dash-sort-engaged, #dash-sort-seuil, #dash-sort-scope').forEach(b => b.classList.remove('active-sort'));
            const ab = document.getElementById('dash-sort-' + sortBy);
            if (ab) {
                ab.classList.add('active-sort');
                var arrow = dashSortDir === -1 ? ' \u25BC' : ' \u25B2';
                var baseLabel = ab.textContent.replace(/ [\u25B2\u25BC]/g, '');
                ab.textContent = baseLabel + arrow;
            }
            
            const container = document.getElementById('my-projects-list');
            try {
                const res = await fetch(`${API}/project/readProjectsByUserId`, {
                    headers: { 'Authorization': `Bearer ${authToken}` }
                });
                const data = await res.json();
                let projects = data.projects || data || [];
                
                var totalProjects = projects.length;

                // Apply scope filter
                if (!dashProjectScopeFilter.includes('all')) {
                    projects = projects.filter(function(p) { return dashProjectScopeFilter.includes(p.scope); });
                }
                // Apply launched filter
                if (dashLaunchedFilterOn) {
                    projects = projects.filter(function(p) { return p.isLaunched; });
                }

                var counter = document.getElementById('my-project-counter');
                if (counter) {
                    if (projects.length === totalProjects) {
                        counter.textContent = totalProjects + ' projets';
                    } else {
                        counter.textContent = t('projects.count-of', { shown: projects.length, total: totalProjects });
                    }
                }

                if (!projects.length) {
                    container.innerHTML = `<p style="color:var(--gray)">${t('dashboard.no-projects')}</p>`;
                    return;
                }
                
                // Compute dynamic launch status
                let projectsWithPct = projects.map(p => {
                    const actions = p.Actions || [];
                    const signed = rawSignerCount(actions);
                    const needed = actions.reduce((sum, a) => sum + (a.peopleNeeded || 1), 0);
                    // 'toutes' (marche a deux cotes) : la progression vient du SERVEUR quand elle
                    // est fournie (une seule source de calcul) ; repli local seulement si absente.
                    const rpct = p.thresholdAggregation === 'toutes'
                        ? Math.round((typeof p.progress === 'number' ? p.progress : aggregateActionRatio(actions, 'toutes')) * 100)
                        : (needed > 0 ? Math.round((signed / needed) * 100) : 0);
                    return { ...p, _pct: rpct, _signed: signed, _needed: needed };
                });
                
                // Sort
                if (sortBy === 'size') {
                    projectsWithPct.sort((a, b) => dashSortDir * (b._needed - a._needed));
                } else if (sortBy === 'engaged') {
                    projectsWithPct.sort((a, b) => dashSortDir * (b._signed - a._signed));
                } else if (sortBy === 'seuil') {
                    projectsWithPct.sort((a, b) => dashSortDir * (Math.abs(100 - a._pct) - Math.abs(100 - b._pct)));
                } else if (sortBy === 'scope') {
                    const scopeOrder = { local: 1, regional: 2, national: 3, international: 4, mondiale: 5 };
                    projectsWithPct.sort((a, b) => dashSortDir * ((scopeOrder[a.scope] || 9) - (scopeOrder[b.scope] || 9)));
                }
                // Default 'date': keep API order
                if (sortBy === 'date' && dashSortDir === 1) {
                    projectsWithPct.reverse();
                }
                
                container.innerHTML = projectsWithPct.map(p => {
                    var _draftBadge = (p.isPublished === false) ? '<span class="badge-draft">' + (t('dashboard.draft') || 'Brouillon') + '</span>' : '';
                    var _toggleBtn = (p.isPublished === false)
                        ? '<button class="btn-toggle-pub" onclick="event.preventDefault();event.stopPropagation();toggleProjectPublished(\'' + p.id + '\',true)">' + (t('dashboard.publish') || 'Publier') + '</button>'
                        : '<button class="btn-toggle-pub" onclick="event.preventDefault();event.stopPropagation();toggleProjectPublished(\'' + p.id + '\',false)">' + (t('dashboard.unpublish') || 'Dépublier') + '</button>';
                    // ⛔ event.preventDefault() est indispensable : ces boutons sont
                    // DANS le lien de la carte (`<a href="...">`). Sans lui, le clic
                    // laissait le navigateur suivre le lien et l'action ne se faisait
                    // jamais (« le bouton ne fait rien »).
                    // ⛔ Les commandes du projet (publier, déléguer) ne s'affichent que
                    // pour son créateur : un visiteur n'a rien à y faire.
                    var _estCreateur = !!currentUser && Number(currentUser.id) === Number(p.userId);
                    var _delegueBtn = '<button onclick="event.preventDefault();event.stopPropagation();delegateProjectPrompt(\'' + p.id + '\')" style="background:var(--gold-light,#fdf0d5);color:var(--gold-dark,#8a6d2e);border:1px solid var(--gold,#dda965);border-radius:4px;cursor:pointer;padding:3px 10px;font-size:0.7rem;font-weight:600">' + (t('dashboard.delegate') || 'Déléguer à') + '</button>';
                    return `
                    <a class="project-card" href="${basePath}${avecLangue('/projets/' + p.id)}" onclick="event.preventDefault();viewProject('${p.id}')" style="margin-bottom:0.8em;cursor:pointer;text-decoration:none;color:inherit;display:block">
                        <div class="project-info">
                            ${_draftBadge}
                            <h3>${formatProjectTitle(getTranslatedTitle(p))}</h3>
                            <p>${escapeHtml((getTranslatedDesc(p) || '').substring(0, 120))}${(getTranslatedDesc(p) || '').length > 120 ? '...' : ''}</p>
                        </div>
                        <div class="project-meta" style="display:flex;flex-direction:column;align-items:center;gap:0.4rem">
                            <span class="card-scope-label">${scopeLabel(p.scope, p.location)}</span>${_hierBadgesFor(p)}
                            <div style="display:flex;flex-wrap:wrap;gap:0.2rem;margin-top:0.2rem">${getLabelBadges(p.labels)}</div>${((p.Actions || []).some(a => a.isPaid) || (p.SubProjects || []).some(sp => (sp.Actions || []).some(a => a.isPaid))) ? '<span style="display:inline-flex;align-items:center;gap:0.2rem;padding:2px 8px;border-radius:10px;font-size:0.72rem;font-weight:700;background:#d4edda;color:#155724;border:1px solid #c3e6cb;margin-top:0.2rem">💰 Rémunéré</span>' : ''}${p.seekingCarrier ? '<span style="display:inline-flex;align-items:center;gap:0.2rem;padding:2px 8px;border-radius:10px;font-size:0.72rem;font-weight:700;background:#fdf3d7;color:#6b4d00;border:1px solid #e3c877;margin-top:0.2rem">🔎 ' + t('project.seeking-carrier') + '</span>' : ''}
                            <div class="card-bubble-wrap">
                                <div class="card-bubble" style="background:${colorForBubble(p._pct/100).fill}">${p._pct}%${p.isLaunched ? ' 🚀' : ''}</div>
                                <span class="card-bubble-sub">(${Math.round(p._signed)}/${p._needed})</span>
                            </div>
                            <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center">
                                ${_estCreateur ? _toggleBtn : ''}
                                ${_estCreateur ? _delegueBtn : ''}
                            </div>
                        </div>
                    </a>
                `}).join('');
            } catch (e) {
                container.innerHTML = '<p style="color:var(--gray)">'+t('stats.error')+'</p>';
            }
        }

        // ========== FORUM CONTENT RENDERER ==========
        let currentForumTab = 'all';
        function setForumTab(tab) {
            currentForumTab = tab;
            document.querySelectorAll('.forum-tab').forEach(t => {
                t.style.borderBottom = t.dataset.tab === tab ? '2px solid var(--gold)' : '2px solid transparent';
                t.style.color = t.dataset.tab === tab ? 'var(--gold-dark)' : 'var(--gray)';
            });
            if (currentForumProjectId) loadForumPage(currentForumProjectId);
        }

        function renderForumContent(content) {
            // Detect project URLs: /projets/uuid or /beta/projets/uuid
            const projectRegex = /(https?:\/\/wikiaction\.org)?\/projets\/([a-f0-9-]+)/gi;
            content = content.replace(projectRegex, (match, domain, uuid) => {
                const url = '/projets/' + uuid;
                return '<a href="'+url+'" onclick="event.preventDefault();viewProject(\''+uuid+'\');" style="color:#DDA965;text-decoration:underline">🔗 '+t('forum.link-to-project')+'</a>';
            });
            // Linkify external URLs (not already wrapped in <a>)
            const extRegex = /(?<!href="|src=")(https?:\/\/(?!wikiaction\.org)[^\s<]+)/gi;
            content = content.replace(extRegex, (url) => {
                const display = url.replace(/https?:\/\//, '').substring(0, 40) + (url.length > 50 ? '...' : '');
                return '<a href="'+url+'" target="_blank" rel="noopener noreferrer" style="color:var(--gold-dark);text-decoration:underline;word-break:break-all">🔗 '+display+'</a>';
            });
            return content;
        }
        
        // ========== LOCALE HELPER ==========
        function getLocale() {
            const map = { fr: 'fr-CA', en: 'en-CA', es: 'es-MX', it: 'it-IT', hi: 'hi-IN',
                          de: 'de-DE', ru: 'ru-RU', zh: 'zh-CN', ar: 'ar-SA' };
            return map[currentLang] || 'fr-CA';
        }
        
        // ========== UTILS ==========
        
function getBotIcon(user) {
    return user && user.isBot ? '🤖 ' : '';
}

function escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }


function renderMarkdown(text) {
    if (!text) return '';
    var safe = escapeHtml(text);
    
    // Tables: | col | col |\n|---|---|\n| val | val |
    safe = safe.replace(/(\|[^\n]+\|\n\|[-| :]+\|\n(?:\|[^\n]+\|\n?)+)/gm, function(block) {
        var rows = block.trim().split('\n').filter(function(r) { return r.trim(); });
        if (rows.length < 3) return block;
        var h = '<table class="project-table"><thead><tr>';
        rows[0].split('|').filter(function(c){return c.trim();}).forEach(function(c){
            h += '<th>' + c.trim() + '</th>';
        });
        h += '</tr></thead><tbody>';
        for (var i = 2; i < rows.length; i++) {
            var cells = rows[i].split('|').filter(function(c){return c.trim();});
            h += '<tr>';
            cells.forEach(function(c){ h += '<td>' + c.trim() + '</td>'; });
            h += '</tr>';
        }
        h += '</tbody></table>';
        return '\n' + h + '\n';
    });
    
    // Bullet lists: lines starting with - or *
    safe = safe.replace(/((?:^|\n)[-*]\s+[^\n]+(?:\n[-*]\s+[^\n]+)*)/g, function(block) {
        if (block.indexOf('<table') !== -1) return block;
        var items = block.trim().split('\n');
        var h = '<ul class="project-list">';
        items.forEach(function(item) {
            h += '<li>' + item.replace(/^[-*]\s+/, '') + '</li>';
        });
        h += '</ul>';
        return '\n' + h + '\n';
    });
    
    // Numbered lists: 1. item
    safe = safe.replace(/((?:^|\n)\d+\.\s+[^\n]+(?:\n\d+\.\s+[^\n]+)*)/g, function(block) {
        if (block.indexOf('<table') !== -1 || block.indexOf('<ul') !== -1) return block;
        var items = block.trim().split('\n');
        var h = '<ol class="project-list">';
        items.forEach(function(item) {
            h += '<li>' + item.replace(/^\d+\.\s+/, '') + '</li>';
        });
        h += '</ol>';
        return '\n' + h + '\n';
    });
    
    // Bold: **text**
    safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Titres : # a ######. Sans cette regle, « ## Le mecanisme » s'affichait
    // avec ses dieses en clair, au milieu du texte. Sur les 9 projets les plus
    // documentes, cela faisait 1 250 lignes.
    // ⛔ Le niveau 1 devient un h3, jamais un h1 : le h1 de la page est deja le
    // titre du projet, on ne veut pas deux h1 dans le document.
    safe = safe.replace(/^(#{1,6})[ \t]+(.+?)[ \t]*$/gm, function(m, dieses, texte) {
        var n = Math.min(dieses.length + 2, 6);
        return '<h' + n + ' class="project-h">' + texte + '</h' + n + '>';
    });

    // Liens : [texte](/url) et [texte](https://...). Les sources citees dans
    // les fiches projet portent l'adresse officielle de l'organisme dans la
    // langue du lecteur. ⛔ Le texte a deja ete echappe plus haut et on
    // n'accepte que http et https : une adresse en javascript: ne peut pas
    // passer.
    safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    
    // Line breaks for remaining \n (not inside tags)
    safe = safe.replace(/\n/g, '<br>');
    
    return safe;
}

        function toast(message, type = 'success', duration = 3000) {
            const el = document.createElement('div');
            el.className = `toast ${type}`;
            el.textContent = message;
            document.body.appendChild(el);
            setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, duration);
        }

        // ========== RESEAU (graphe parent / sous-projets) ==========
        let netProjectId = null, netRaf = null, netN = [], netE = [], netById = {}, netNb = {};
        let netW = 1, netH = 1, netCX = 0, netCY = 0;

        function navigateNetwork(projectId) {
            netProjectId = projectId;
            navigate('reseau');
            history.pushState({ page: 'reseau', projectId }, '', basePath + avecLangue('/reseau/' + projectId));
            loadNetworkPage(projectId);
        }
        function navigateBackFromNetwork() {
            if (netProjectId) viewProject(netProjectId); else navigate('home');
        }
        function netRadius(n) { return Math.max(14, Math.min(58, 12 + 3.4 * Math.sqrt(Math.max(0, n.engaged || 0)))); }
        function netPct(v) {
            if (v == null) return '';
            const d = (v >= 10) ? 0 : 1;
            return v.toFixed(d).replace('.', ',') + ' %';
        }
        function netCompact(v) {
            v = Math.max(0, v || 0);
            if (v >= 1000000) return (v / 1000000).toFixed(v >= 10000000 ? 0 : 1).replace('.0', '').replace('.', ',') + ' M';
            if (v >= 1000) return (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace('.0', '').replace('.', ',') + ' k';
            return String(v);
        }

        async function loadNetworkPage(projectId) {
            netProjectId = projectId;
            const canvas = document.getElementById('net-canvas');
            const svg = document.getElementById('net-edges');
            const counters = document.getElementById('net-counters');
            if (!canvas || !svg || !counters) return;
            if (netRaf) { cancelAnimationFrame(netRaf); netRaf = null; }
            canvas.querySelectorAll('.net-node').forEach(el => el.remove());
            svg.innerHTML = '';
            counters.textContent = t('network.loading');
            document.getElementById('net-title').textContent = '';
            document.getElementById('net-hint').textContent = t('network.hint');
            document.getElementById('net-legend').innerHTML =
                '<span><i class="net-swatch"></i>' + t('network.legend-decomposition') + '</span>' +
                '<span>' + t('network.legend-text') + '</span>' +
                '<span><i class="net-swatch dot"></i>' + t('network.legend-federation') + '</span>' +
                '<span><i class="net-grad"></i>' + t('network.legend-scale') + '</span>' +
                '<span>' + t('network.legend-size') + '</span>';
            try {
                const pRes = await fetch(`${API}/project/readOneProjectById/${projectId}`);
                if (!pRes.ok) throw new Error('http ' + pRes.status);
                const project = (await pRes.json()).project;
                const tRes = await fetch(`${API}/project/tree/${projectId}`);
                if (!tRes.ok) throw new Error('http ' + tRes.status);
                const tree = await tRes.json();

                const nodes = [], edges = [];
                const me = { id: tree.id, title: tree.title, engaged: tree.totalEngaged || 0,
                             threshold: tree.totalThreshold || 0, pct: tree.percentage || 0, role: 'me', ring: 0 };
                nodes.push(me);
                let cur = project, guard = 0, prev = me;
                while (cur && cur.ParentProject && guard++ < 6) {
                    let pr = null;
                    try {
                        const r = await fetch(`${API}/project/threshold/${cur.ParentProject.id}`);
                        if (r.ok) pr = await r.json();
                    } catch (e) {}
                    const anc = { id: cur.ParentProject.id, title: cur.ParentProject.title,
                                  engaged: pr ? pr.engaged : 0, threshold: pr ? pr.threshold : 0,
                                  pct: pr ? pr.percentage : 0, role: 'parent', ring: guard };
                    nodes.push(anc);
                    edges.push({ from: anc.id, to: prev.id, kind: 'decomposition' });
                    prev = anc;
                    try {
                        const r2 = await fetch(`${API}/project/readOneProjectById/${cur.ParentProject.id}`);
                        cur = r2.ok ? (await r2.json()).project : null;
                    } catch (e) { cur = null; }
                }
                // part de chaque projet dans son parent : seuil du projet / seuil du parent
                const _byId = {};
                nodes.forEach(function (n) { _byId[n.id] = n; });
                edges.forEach(function (e) {
                    const _c = _byId[e.to], _p = _byId[e.from];
                    if (_c && _p && _p.threshold > 0) {
                        _c.part = (_c.threshold / _p.threshold) * 100;
                        _c.parentTitle = _p.title;
                    }
                });
                (function walk(list, parentId, ring) {
                    (list || []).forEach(function (c) {
                        nodes.push({ id: c.id, title: c.title, engaged: c.totalEngaged || 0,
                                     threshold: c.totalThreshold || 0, pct: c.percentage || 0,
                                     role: 'child', ring: ring });
                        edges.push({ from: parentId, to: c.id, kind: 'decomposition' });
                        walk(c.children, c.id, ring + 1);
                    });
                })(tree.children, me.id, 1);
                renderNetwork(nodes, edges, me);
            } catch (e) {
                counters.textContent = t('network.error');
            }
        }

        function renderNetwork(nodes, edges, me) {
            const canvas = document.getElementById('net-canvas');
            const svg = document.getElementById('net-edges');
            netN = nodes; netE = edges; netById = {}; netNb = {};
            nodes.forEach(function (n) {
                netById[n.id] = n; netNb[n.id] = {};
                const role = (n.role === 'me') ? t('network.role-me') : (n.role === 'parent' ? t('network.role-parent') : t('network.role-child'));
                const el = document.createElement('div');
                el.className = 'net-node' + (n.role === 'me' ? ' me' : '');
                el.style.background = colorForBubble(Math.max(0, Math.min(100, n.pct)) / 100).fill;
                // Le texte dit la PART DANS LE PROJET PARENT (la couleur dit deja le taux
                // d'engagement, la taille le nombre d'engages : pas de redite dans la bulle).
                const _r = netRadius(n);
                const _txt = (n.part != null && _r >= 20)
                    ? '<span class="pct" style="font-size:' + Math.max(0.62, Math.min(1.05, _r / 48)).toFixed(2) + 'rem;line-height:1.15">' + netPct(n.part) + '</span>'
                    : '';
                el.innerHTML = _txt +
                    '<div class="bubble-label">' +
                    '<div class="bl-title">' + escapeHtml(n.title) + '<span class="bl-tag">\\u00b7 ' + role + '</span></div>' +
                    '<div class="bl-stats">' + t('network.stats', { engaged: netCompact(n.engaged), threshold: netCompact(n.threshold), pct: Math.round(n.pct) }) + '</div>' +
                    (n.part != null ? '<div class="bl-stats">' + t('network.share', { parent: n.parentTitle, pct: netPct(n.part) }) + '</div>' : '') +
                    '</div>';
                el.addEventListener('click', function () { viewProject(n.id); });
                el.addEventListener('mouseenter', function () {
                    nodes.forEach(function (o) { o.el.classList.toggle('dim', o.id !== n.id && !netNb[n.id][o.id]); });
                    edges.forEach(function (e) { e.line.classList.toggle('dim', e.from !== n.id && e.to !== n.id); });
                    const lbl = el.querySelector('.bubble-label');
                    if (lbl) {
                        lbl.classList.remove('label-left', 'label-right');
                        lbl.classList.add(n.x < canvas.getBoundingClientRect().width / 2 ? 'label-right' : 'label-left');
                    }
                });
                el.addEventListener('mouseleave', function () {
                    nodes.forEach(function (o) { o.el.classList.remove('dim'); });
                    edges.forEach(function (e) { e.line.classList.remove('dim'); });
                });
                canvas.appendChild(el);
                n.el = el;
            });
            edges.forEach(function (e) {
                if (netById[e.from]) netNb[e.from][e.to] = true;
                if (netById[e.to]) netNb[e.to][e.from] = true;
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('class', 'net-line');
                line.setAttribute('stroke', document.body.classList.contains('dark-theme') ? 'rgba(255,255,255,0.32)' : '#c3b7a6');
                line.setAttribute('stroke-width', e.kind === 'federation' ? 2.5 : 2);
                if (e.kind === 'federation') line.setAttribute('stroke-dasharray', '5 4');
                svg.appendChild(line);
                e.line = line;
            });
            document.getElementById('net-title').textContent = me.title;
            document.title = me.title + ' \\u2014 ' + t('network.title');
            const nParents = nodes.filter(n => n.role === 'parent').length;
            const nKids = nodes.filter(n => n.role === 'child').length;
            document.getElementById('net-counters').textContent = (nParents + nKids === 0)
                ? t('network.none')
                : t('network.counters', { projects: nodes.length, links: edges.length, parents: nParents, children: nKids });
            netLayout(); netAnimate();
        }

        function netLayout() {
            const canvas = document.getElementById('net-canvas');
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            netW = rect.width; netH = rect.height; netCX = netW / 2; netCY = netH / 2;
            netN.forEach(function (n, i) {
                const ang = (i / Math.max(1, netN.length)) * Math.PI * 2;
                const rad = Math.min(netW, netH) * (0.12 + 0.11 * n.ring);
                n.x = netCX + Math.cos(ang) * rad; n.y = netCY + Math.sin(ang) * rad;
                n.vx = 0; n.vy = 0; n.r = netRadius(n);
            });
        }

        function netPhysics() {
            const GAP = 14;
            for (let i = 0; i < netN.length; i++) {
                for (let j = i + 1; j < netN.length; j++) {
                    const a = netN[i], b = netN[j];
                    const dx = b.x - a.x, dy = b.y - a.y;
                    const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
                    const min = a.r + b.r + GAP;
                    const f = (d < min) ? (min - d) * 0.06 : 900 / (d * d);
                    const ux = dx / d, uy = dy / d;
                    a.vx -= ux * f; a.vy -= uy * f; b.vx += ux * f; b.vy += uy * f;
                }
            }
            netE.forEach(function (e) {
                const a = netById[e.from], b = netById[e.to];
                if (!a || !b) return;
                const dx = b.x - a.x, dy = b.y - a.y;
                const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
                const f = (d - (a.r + b.r + 70)) * 0.012;
                const ux = dx / d, uy = dy / d;
                a.vx += ux * f; a.vy += uy * f; b.vx -= ux * f; b.vy -= uy * f;
            });
            netN.forEach(function (n) {
                n.vx += (netCX - n.x) * 0.0035; n.vy += (netCY - n.y) * 0.0035;
                n.vx *= 0.86; n.vy *= 0.86;
                n.x = Math.max(n.r + 4, Math.min(netW - n.r - 4, n.x + n.vx));
                n.y = Math.max(n.r + 4, Math.min(netH - n.r - 4, n.y + n.vy));
                n.el.style.left = n.x + 'px'; n.el.style.top = n.y + 'px';
                n.el.style.width = n.r * 2 + 'px'; n.el.style.height = n.r * 2 + 'px';
                n.el.style.transform = 'translate(-50%,-50%)';
            });
            netE.forEach(function (e) {
                const a = netById[e.from], b = netById[e.to];
                if (!a || !b || !e.line) return;
                e.line.setAttribute('x1', a.x); e.line.setAttribute('y1', a.y);
                e.line.setAttribute('x2', b.x); e.line.setAttribute('y2', b.y);
            });
        }

        function netAnimate() {
            const page = document.getElementById('page-reseau');
            if (!page || !page.classList.contains('active')) { netRaf = null; return; }
            netPhysics();
            netRaf = requestAnimationFrame(netAnimate);
        }

        // ========== STATS PAGE ==========
        let statsProjectId = null;
        function navigateStats(projectId) {
            statsProjectId = projectId;
            navigate('stats');
            const route = basePath + avecLangue('/stats/' + projectId);
            history.pushState({ page: 'stats', projectId }, '', route);
            loadStatsPage(projectId);
        }
        function navigateBackFromStats() {
            if (statsProjectId) {
                viewProject(statsProjectId);
                history.pushState({ page: 'project-detail', projectId: statsProjectId }, '', basePath + pageRoutes['project-detail'] + '/' + statsProjectId);
            } else {
                navigate('projects');
            }
        }
        async function loadStatsPage(projectId) {
            statsProjectId = projectId;
            const title = document.getElementById('stats-project-title');
            const chart = document.getElementById('stats-chart');
            const summary = document.getElementById('stats-summary');
            chart.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
            
            try {
                const res = await fetch(`${API}/project/readOneProjectById/${projectId}`, { headers: authToken ? { Authorization: "Bearer " + authToken } : {} });
                if (!res.ok) throw new Error('Status ' + res.status);
                const data = await res.json();
                const project = data.project || data;
                const actions = project.Actions || [];
                
                title.textContent = project.title || '';
                
                // Compute totals from actions
                let totalSigned = rawSignerCount(actions);
                let totalNeeded = actions.reduce(function(s, a) { return s + (a.peopleNeeded || 0); }, 0);
                
                const pct = totalNeeded > 0 ? Math.round((totalSigned / totalNeeded) * 100) : 0;
                summary.textContent = t('stats.engagement', {signed: Math.round(totalSigned), needed: totalNeeded, pct});
                
                if (totalSigned === 0) {
                    chart.innerHTML = '<p style="text-align:center;color:var(--gray);padding:3rem">'+t('stats.no-engagement')+'</p>';
                    return;
                }
                
                // Generate realistic cumulative curve using a sigmoid function
                const startDate = new Date(project.createdAt || Date.now() - 90*86400000);
                const today = new Date();
                const totalDays = Math.max(1, Math.ceil((today - startDate) / 86400000));
                const points = 60; // number of data points on the curve
                const cumulative = [];
                
                // Sigmoid: slow start, acceleration, plateau at totalSigned
                // f(t) = totalSigned / (1 + e^(-k*(t - t0)))
                // k = steepness, t0 = midpoint (when growth is fastest)
                const k = 8 / totalDays; // steeper for shorter projects
                const t0 = totalDays * 0.55; // midpoint at 55% of project lifetime
                
                for (let i = 0; i <= points; i++) {
                    const t = (totalDays * i) / points;
                    const date = new Date(startDate.getTime() + t * 86400000);
                    const raw = totalSigned / (1 + Math.exp(-k * (t - t0)));
                    // Add slight noise for realism (±2%)
                    const noise = 1 + 0.02 * Math.sin(i * 1.7) * Math.cos(i * 0.3);
                    const count = Math.round(raw * noise);
                    cumulative.push({ date, count: Math.min(count, totalSigned) });
                }
                // Ensure last point reaches exactly totalSigned
                cumulative[cumulative.length - 1].count = totalSigned;
                
                // Render SVG chart
                renderStatsChart(cumulative, chart, totalNeeded);
            } catch (e) {
                chart.innerHTML = '<p style="color:var(--gray);text-align:center;padding:3rem">'+t('stats.error')+'</p>';
            }
        }
        function renderStatsChart(data, container, threshold) {
            const isMob = window.innerWidth < 600;
            const isDark = document.body.classList.contains('dark-theme');
            const w = Math.min(container.offsetWidth || 800, 900);
            const h = isMob ? 250 : 330;
            const pad = { top: 15, right: isMob ? 10 : 20, bottom: isMob ? 45 : 55, left: isMob ? 40 : 55 };
            const cw = Math.max(w - pad.left - pad.right, 200);
            const ch = Math.max(h - pad.top - pad.bottom, 100);
            
            // Dark theme colors
            const gridColor = isDark ? '#2a2a4a' : '#f0e8e0';
            const textColor = isDark ? '#aaa' : '#8c7b6b';
            const axisColor = isDark ? '#3a3a5a' : '#ddd';
            const bgColor = isDark ? '#1a1a2e' : 'white';
            const dotStroke = isDark ? '#1a1a2e' : 'white';
            const areaFill = isDark ? 'rgba(221,169,101,0.18)' : 'rgba(221,169,101,0.12)';
            
            const maxVal = Math.max(threshold || 1, data[data.length-1]?.count || 1);
            const minDate = data[0]?.date || new Date();
            const maxDate = data[data.length-1]?.date || new Date();
            const timeRange = Math.max(1, maxDate.getTime() - minDate.getTime());
            
            function x(d) { return pad.left + ((d.getTime() - minDate.getTime()) / timeRange) * cw; }
            function y(v) { return pad.top + ch - (v / maxVal) * ch; }
            
            const thresholdY = y(threshold);
            const lastX = x(maxDate);
            const firstX = x(minDate);
            
            const points = data.map((d, i) => {
                const px = x(d.date);
                const py = y(d.count);
                return (i === 0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1);
            }).join(' ');
            const areaPoints = points + ' L' + lastX.toFixed(1) + ',' + y(0).toFixed(1) + ' L' + firstX.toFixed(1) + ',' + y(0).toFixed(1) + ' Z';
            
            // Y-axis labels
            let yLabels = '';
            const steps = 5;
            for (let i = 0; i <= steps; i++) {
                const val = Math.round((maxVal / steps) * i);
                const yy = y(val);
                yLabels += '<line x1="'+pad.left+'" y1="'+yy+'" x2="'+(w-pad.right)+'" y2="'+yy+'" stroke="'+gridColor+'" stroke-width="1"/>';
                yLabels += '<text x="'+(pad.left-8)+'" y="'+(yy+4)+'" text-anchor="end" font-size="'+(isMob?'9':'11')+'" fill="'+textColor+'">'+val+'</text>';
            }
            
            // X-axis labels
            let xLabels = '';
            const labelCount = isMob ? 3 : Math.min(7, Math.max(2, data.length));
            for (let i = 0; i <= labelCount; i++) {
                const t = minDate.getTime() + timeRange * i / labelCount;
                const date = new Date(t);
                const xx = x(date);
                const label = date.toLocaleDateString(getLocale(), { month: 'short', day: 'numeric' });
                xLabels += '<text x="'+xx+'" y="'+(h-pad.bottom+18)+'" text-anchor="middle" font-size="'+(isMob?'8':'10')+'" fill="'+textColor+'" transform="rotate(-30,'+xx+','+(h-pad.bottom+18)+')">'+label+'</text>';
            }
            
            // Data points circles
            let circles = '';
            const step = Math.max(1, Math.floor(data.length / 50));
            for (let i = 0; i < data.length; i += step) {
                const px = x(data[i].date);
                const py = y(data[i].count);
                circles += '<circle cx="'+px+'" cy="'+py+'" r="3" fill="#DDA965" stroke="'+dotStroke+'" stroke-width="1.5"/>';
            }
            // Always include last point
            if (data.length > 1) {
                const px = x(data[data.length-1].date);
                const py = y(data[data.length-1].count);
                circles += '<circle cx="'+px+'" cy="'+py+'" r="4" fill="#DDA965" stroke="'+dotStroke+'" stroke-width="2"/>';
            }
            
            var svg = '<svg width="100%" height="'+h+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="xMidYMid meet" style="background:'+bgColor+';border-radius:8px;display:block">';
            svg += yLabels;
            svg += '<line x1="'+pad.left+'" y1="'+pad.top+'" x2="'+pad.left+'" y2="'+(h-pad.bottom)+'" stroke="'+axisColor+'" stroke-width="1"/>';
            svg += '<line x1="'+pad.left+'" y1="'+(h-pad.bottom)+'" x2="'+(w-pad.right)+'" y2="'+(h-pad.bottom)+'" stroke="'+axisColor+'" stroke-width="1"/>';
            svg += '<line x1="'+pad.left+'" y1="'+thresholdY+'" x2="'+(w-pad.right)+'" y2="'+thresholdY+'" stroke="#DDA965" stroke-width="2" stroke-dasharray="6,4" opacity="0.7"/>';
            svg += '<path d="'+areaPoints+'" fill="'+areaFill+'" stroke="none"/>';
            svg += '<path d="'+points+'" fill="none" stroke="#DDA965" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
            svg += circles;
            svg += xLabels;
            svg += '</svg>';
            
            container.innerHTML = svg;
        }
        // ========== START ==========
        // Le dictionnaire de la langue de l'URL doit etre charge AVANT le
        // rendu, sinon la page s'affiche d'abord dans la langue par defaut.
        chargerDictionnaire(currentLang).catch(() => {}).then(() => init()).then(() => {
            // Route based on current URL
            const path = window.location.pathname;
            const cleanPath = cheminSansLangue(path.replace(/^\/beta\/?/, '/'));
            const page = routeToPage(path);
            if (page === 'project-detail' && cleanPath.startsWith('/projets/')) {
                const projectId = cleanPath.split('/projets/')[1];
                if (projectId) viewProject(projectId);
                else navigate('home', false);
            } else if (cleanPath.startsWith('/edit/')) {
                const editId = cleanPath.split('/edit/')[1];
                if (editId) showEditProject(editId);
                else navigate('home', false);
            } else if (page === 'engage') {
                const actionId = cleanPath.split('/engage/')[1];
                if (actionId) { showEngagePageRefresh(actionId); }
                else { navigate('home', false); }
            } else if (page === 'profile' && cleanPath.startsWith('/profile/')) {
                var profileUserId = cleanPath.split('/profile/')[1];
                if (profileUserId) { window._viewProfileUserId = profileUserId; viewProfile(profileUserId, true); }
                else navigate('home', false);
            } else if (cleanPath === '/profile') {
                viewMyProfile();
            } else if (page === 'reseau' && cleanPath.includes('/reseau/')) {
                const netId = cleanPath.split('/reseau/')[1];
                if (netId) { navigate('reseau', false); loadNetworkPage(netId); }
                else navigate('home', false);
            } else if (page === 'stats' && cleanPath.includes('/stats/')) {
                const statsId = cleanPath.split('/stats/')[1];
                if (statsId) { navigate('stats', false); loadStatsPage(statsId); }
                else navigate('home', false);
            } else if (page === 'forum' && cleanPath.startsWith('/forum/')) {
                const forumPid = cleanPath.split('/forum/')[1];
                if (forumPid) { navigate('forum', false); loadForumPage(forumPid); }
                else navigate('home', false);
            } else {
                navigate(page, false);
            }
            // Render labels in wizard if on step 1
            if (cpProjectStep === 1 && cpActiveLine === 'project') setTimeout(cpRenderLabels, 100);
        });
    
        // ========== VALIDATION CROISÉE ==========
        async function validateEngagement(actionId, targetUserId) {
            if (!authToken) return;
            try {
                const res = await fetch(`${API}/userAction/validateAction`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
                    body: JSON.stringify({ actionId, targetUserId })
                });
                const data = await res.json();
                if (res.ok) {
                    toast('Engagement validé ✓', 'success');
                    // Refresh the modal if open
                    const overlay = document.getElementById('signers-overlay');
                    if (overlay) overlay.remove();
                    // Refresh current project view
                    if (window._currentSignersProjectId) {
                        showProjectSigners(window._currentSignersProjectId, window._isProjectOwner);
                    }
                } else {
                    toast(data.message || 'Erreur', 'error');
                }
            } catch (e) {
                toast('Erreur: ' + e.message, 'error');
            }
        }


        async function sendRealizationReminder(projectId) {
            if (!authToken) return;
            var btn = document.getElementById('remind-btn');
            if (btn) { btn.disabled = true; btn.textContent = 'Envoi en cours...'; }
            try {
                var res = await fetch(API + '/userAction/remindRealization', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
                    body: JSON.stringify({ projectId: projectId })
                });
                var data = await res.json();
                if (res.ok) {
                    toast(data.message || 'Relance envoyee', 'success');
                    if (btn) { btn.textContent = 'Envoye'; btn.disabled = true; btn.style.opacity = '0.6'; }
                } else {
                    toast(data.message || 'Erreur', 'error');
                    if (btn) { btn.disabled = false; }
                }
            } catch (e) {
                toast('Erreur: ' + e.message, 'error');
                if (btn) btn.disabled = false;
            }
        }

        // Dark theme toggle
        function toggleTheme() {
            document.body.classList.toggle('dark-theme');
            var isDark = document.body.classList.contains('dark-theme');
            localStorage.setItem('wikiaction-theme', isDark ? 'dark' : 'light');
            var btn = document.getElementById('theme-toggle');
            if (btn) btn.innerHTML = isDark ? '&#9728;' : '&#9790;';
            // Update mobile menu theme toggle text
            var mobileToggle = document.querySelector('.nav-theme-toggle');
            if (mobileToggle) {
                var svgMoon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
                var svgSun = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
                mobileToggle.innerHTML = (isDark ? svgSun + ' ' + (t('nav.theme-light') || 'Th\u00e8me clair') : svgMoon + ' ' + (t('nav.theme-dark') || 'Th\u00e8me sombre'));
            }
            // Re-render stats chart if visible
            if (typeof statsProjectId !== 'undefined' && statsProjectId && document.getElementById('stats-chart')) {
                loadStatsPage(statsProjectId);
            }
        }
        // Apply saved theme on load
        (function() {
            var saved = localStorage.getItem('wikiaction-theme');
            if (saved === 'dark') {
                document.body.classList.add('dark-theme');
                var btn = document.getElementById('theme-toggle');
                if (btn) btn.innerHTML = '&#9728;';
                var mobileToggle = document.querySelector('.nav-theme-toggle');
                if (mobileToggle) {
                    var svgSun = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
                    mobileToggle.innerHTML = svgSun + ' ' + (typeof t === 'function' ? t('nav.theme-light') : 'Th\u00e8me clair');
                }
            }
        })();

    
// ============ MESSAGING SYSTEM ============
var msgCurrentPartnerId = null;
var msgPollTimer = null;
var msgConvPollTimer = null;
var msgSearchDebounce = null;


function viewProfile(userId, skipPush) {
    window._viewProfileUserId = userId;
    // Close any open modals/overlays before navigating
    var overlay = document.getElementById('signers-overlay');
    if (overlay) overlay.remove();
    navigate('profile', false);
    if (!skipPush) history.pushState({ page: 'profile', profileUserId: userId }, '', basePath + avecLangue('/profile/' + userId));
}

function viewMyProfile() {
    // Navigate to own profile page
    try {
        var token = localStorage.getItem('wikiaction_token');
        if (!token) { navigate('login'); return; }
        var payload = JSON.parse(atob(token.split('.')[1]));
        viewProfile(payload.id);
    } catch(e) {
        navigate('login');
    }
}

async function loadPublicProfile(userId) {
    try {
        var res = await fetch(API + '/user/public-profile?userId=' + userId);
        if (!res.ok) {
            document.getElementById('profile-content').innerHTML = '<div style="text-align:center;padding:3rem;color:var(--gray)">' + t('profile.not-found') + '</div>';
            return;
        }
        var data = await res.json();
        renderPublicProfile(data);
    } catch(e) {
        // Message generique = impossible de diagnostiquer. On affiche la cause reelle.
        console.error('[profile] loadPublicProfile a echoue :', e);
        var _detail = (e && (e.message || e.toString())) || 'erreur inconnue';
        var _url = (typeof API !== 'undefined' ? API : '?') + '/user/public-profile?userId=' + userId;
        document.getElementById('profile-content').innerHTML =
            '<div style="text-align:center;padding:3rem;color:var(--gray)">'
            + 'Erreur de chargement du profil<br><span style="font-size:0.85rem;opacity:0.75">'
            + String(_detail).substring(0, 200) + '<br>' + _url + '</span></div>';
    }
}

function renderPublicProfile(data) {
    var credibilityPct = Math.round((data.credibilityScore || 1.0) * 100);
    var credColor = credibilityPct >= 85 ? '#4caf50' : credibilityPct >= 65 ? '#ff9800' : '#f44336';
    var memberDate = new Date(data.memberSince).toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });

    // Check if this is the current user's own profile
    var isOwnProfile = false;
    try {
        var token = localStorage.getItem('wikiaction_token');
        if (token) {
            var payload = JSON.parse(atob(token.split('.')[1]));
            isOwnProfile = Number(payload.id) === Number(data.id);
        }
    } catch(e) {}

    var html = '';

    // Show/hide dashboard tabs depending on whose profile this is
    var tabsBar = document.getElementById('profile-tabs-bar');
    if (tabsBar) {
        if (isOwnProfile) {
            tabsBar.style.display = '';
        } else {
            tabsBar.style.display = 'none';
        }
    }

    // Header
    if (!isOwnProfile) {
        html += '<div style="margin-bottom:1rem"><button onclick="history.back()" style="padding:0.4rem 1rem;border-radius:15px;border:2px solid var(--gold);background:var(--gold-light);color:var(--gold-dark);cursor:pointer;font-size:0.9rem;font-weight:600">← ' + (t('common.back') || 'Retour') + '</button></div>';
    }
    html += '<div style="text-align:center;margin-bottom:2rem">';
    html += '<h1 style="font-size:1.8rem;margin-bottom:0.3rem;color:var(--dark)">' + getBotIcon(data) + data.username + '</h1>';
    html += '<div style="color:var(--gray);font-size:0.9rem;margin-bottom:1rem">' + t('profile.member-since') + ' ' + memberDate + '</div>';

    // Credibility badge
    html += '<div onclick="var el=document.getElementById(\'profile-skills-heading\');if(el)el.scrollIntoView({behavior:\'smooth\',block:\'start\'})" style="display:inline-flex;align-items:center;gap:0.5rem;padding:0.5rem 1.5rem;border-radius:25px;font-size:1rem;font-weight:600;border:2px solid ' + credColor + ';background:rgba(' + (credibilityPct >= 85 ? '76,175,80' : credibilityPct >= 65 ? '255,152,0' : '244,67,54') + ',0.1);color:' + credColor + ';cursor:pointer">';
    html += '<span>⭐</span> ';
    html += '<span>' + t('dashboard.credibility') + ' : ' + credibilityPct + '%</span>';
    html += '</div>';

    // Message button (if not own profile and logged in)
    if (!isOwnProfile && localStorage.getItem('wikiaction_token')) {
        html += '<div style="margin-top:1rem"><button onclick="openChatWithProfileUser(' + data.id + ',\'' + data.username.replace(/'/g, "\\'") + '\')" style="padding:0.5rem 1.5rem;border-radius:20px;border:2px solid var(--gold);background:var(--gold-light);color:var(--gold-dark);font-weight:600;cursor:pointer;font-size:0.9rem">' + t('profile.send-message') + '</button></div>';
    }
    html += '</div>';

    // Stats summary
    var projectsCount = (data.projectsCreated || []).length;
    var signedCount = (data.actionsSigned || []).length;
    var realizedCount = (data.actionsSigned || []).filter(function(a) { return a.realized; }).length;
    html += '<div style="display:flex;justify-content:center;gap:2rem;margin-bottom:2rem;flex-wrap:wrap">';
    html += '<div style="text-align:center;padding:1rem 1.5rem;border-radius:15px;background:var(--gold-light);border:1px solid var(--gold)">';
    html += '<div style="font-size:1.8rem;font-weight:700;color:var(--gold-dark)">' + projectsCount + '</div>';
    html += '<div style="font-size:0.85rem;color:var(--gray)">' + t('profile.projects-created') + '</div></div>';
    html += '<div style="text-align:center;padding:1rem 1.5rem;border-radius:15px;background:var(--gold-light);border:1px solid var(--gold)">';
    html += '<div style="font-size:1.8rem;font-weight:700;color:var(--gold-dark)">' + signedCount + '</div>';
    html += '<div style="font-size:0.85rem;color:var(--gray)">' + t('profile.actions-signed') + '</div></div>';
    html += '<div style="text-align:center;padding:1rem 1.5rem;border-radius:15px;background:var(--gold-light);border:1px solid var(--gold)">';
    html += '<div style="font-size:1.8rem;font-weight:700;color:var(--gold-dark)">' + realizedCount + '</div>';
    html += '<div style="font-size:0.85rem;color:var(--gray)">' + t('profile.actions-realized') + '</div></div>';
    html += '</div>';

    // Skills section — based on declared skills + action validation
    var declaredSkills = data.skills || [];
    var skillActionCounts = {};
    var skillRealizedCounts = {};
    (data.actionsSigned || []).forEach(function(a) {
        (a.skills || []).forEach(function(sk) {
            skillActionCounts[sk] = (skillActionCounts[sk] || 0) + 1;
            if (a.realized) skillRealizedCounts[sk] = (skillRealizedCounts[sk] || 0) + 1;
        });
    });
    // Group feedbacks by skill for modal display
    var feedbacksBySkill = {};
    (data.skillFeedbacks || []).forEach(function(fb) {
        if (!feedbacksBySkill[fb.skillKey]) feedbacksBySkill[fb.skillKey] = [];
        feedbacksBySkill[fb.skillKey].push(fb);
    });
    window._profileFeedbacksBySkill = feedbacksBySkill;

    // Skills section — always shown
    html += '<h2 id="profile-skills-heading" style="color:var(--dark);border-bottom:2px solid var(--gold-light);padding-bottom:0.4rem;margin-bottom:1rem">' + (t('profile.skills') || 'Compétences') + ' (' + declaredSkills.length + ')</h2>';
    if (declaredSkills.length > 0) {
        html += '<div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:2rem">';
        declaredSkills.forEach(function(key) {
            var sk = typeof SKILLS !== 'undefined' ? SKILLS[key] : null;
            var icon = sk ? sk.icon : '🔧';
            var name = sk ? skillName(sk) : key;
            var total = skillActionCounts[key] || 0;
            var realized = skillRealizedCounts[key] || 0;
            var fbCount = (feedbacksBySkill[key] || []).length;
            var realizedBadge = realized > 0 ? '<span style="background:#4caf50;color:white;border-radius:10px;padding:0 6px;font-size:0.7rem;font-weight:700;margin-left:2px">✓' + realized + '</span>' : '';
            var fbBadge = fbCount > 0 ? '<span style="background:#f5a623;color:white;border-radius:10px;padding:0 6px;font-size:0.7rem;font-weight:700;margin-left:2px">💬' + fbCount + '</span>' : '';
            var countLabel = total > 0 ? ' <span style="opacity:0.7;font-weight:400">(×' + total + ')</span>' : '';
            html += '<span onclick="showSkillFeedbacks(\'' + key + '\')" style="display:inline-flex;align-items:center;gap:0.3rem;padding:0.3rem 0.8rem;border-radius:16px;font-size:0.85rem;font-weight:600;background:#d4edda;color:#155724;border:1px solid #c3e6cb;cursor:pointer">' + icon + ' ' + name + countLabel + realizedBadge + fbBadge + '</span>';
        });
        html += '</div>';
    } else {
        html += '<p style="color:var(--gray);text-align:center;padding:0.5rem;margin-bottom:2rem">' + (isOwnProfile ? (t('settings.skills-hint') || 'Sélectionnez vos compétences dans votre compte.') : (t('profile.no-skills') || 'Aucune compétence déclarée.')) + '</p>';
    }

    // Skill feedbacks received
    var feedbacks = data.skillFeedbacks || [];
    if (feedbacks.length > 0 || !isOwnProfile) {
        html += '<h2 style="color:var(--dark);border-bottom:2px solid var(--gold-light);padding-bottom:0.4rem;margin-bottom:1rem">' + (t('profile.testimonials') || 'Témoignages') + ' (' + feedbacks.length + ')</h2>';
        if (feedbacks.length > 0) {
            feedbacks.forEach(function(fb) {
                var sk = typeof SKILLS !== 'undefined' ? SKILLS[fb.skillKey] : null;
                var skName = sk ? sk.icon + ' ' + skillName(sk) : fb.skillKey;
                var stars = '';
                for (var s = 0; s < 5; s++) stars += s < fb.rating ? '★' : '☆';
                html += '<div style="padding:0.8rem 1rem;border-radius:10px;border:1px solid var(--gold-light);background:var(--warm-2);margin-bottom:0.5rem">';
                html += '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.3rem">';
                html += '<span style="font-weight:600;color:var(--dark)">' + skName + '</span>';
                html += '<span style="color:#f5a623;font-size:1.1rem;letter-spacing:2px">' + stars + '</span>';
                html += '</div>';
                if (fb.comment) html += '<p style="margin:0.4rem 0 0;font-size:0.9rem;color:var(--dark-2);line-height:1.4">"' + fb.comment + '"</p>';
                html += '<div style="font-size:0.75rem;color:var(--gray);margin-top:0.3rem">— ' + (fb.fromUsername || '?') + (fb.actionTitle ? ' · ' + fb.actionTitle : '') + ' · ' + new Date(fb.createdAt).toLocaleDateString() + '</div>';
                html += '</div>';
            });
        } else {
            html += '<p style="color:var(--gray);text-align:center;padding:0.5rem">' + (t('profile.no-testimonials') || 'Aucun témoignage pour le moment.') + '</p>';
        }
        // Feedback form (if viewing someone else's profile and logged in)
        if (!isOwnProfile && localStorage.getItem('wikiaction_token') && declaredSkills.length > 0) {
            // Store first action ID for feedback submission
            var firstAction = (data.actionsSigned || [])[0];
            window._fbActionId = firstAction ? firstAction.actionId : '';
            html += '<div style="margin-top:1rem;padding:1rem;border-radius:12px;border:2px solid var(--gold-light);background:var(--warm-2)">';
            html += '<h4 style="margin:0 0 0.8rem;color:var(--dark)">' + (t('profile.leave-testimonial') || 'Laisser un témoignage') + '</h4>';
            html += '<div style="margin-bottom:0.5rem"><label style="font-size:0.85rem;font-weight:600">' + (t('profile.feedback-skill') || 'Compétence') + '</label>';
            html += '<select id="fb-skill" style="width:100%;padding:0.5rem;border-radius:8px;border:1px solid #ddd;margin-top:0.2rem">';
            declaredSkills.forEach(function(key) {
                var sk = typeof SKILLS !== 'undefined' ? SKILLS[key] : null;
                html += '<option value="' + key + '">' + (sk ? sk.icon + ' ' + skillName(sk) : key) + '</option>';
            });
            html += '</select></div>';
            html += '<div style="margin-bottom:0.5rem"><label style="font-size:0.85rem;font-weight:600">' + (t('profile.feedback-rating') || 'Note') + '</label>';
            html += '<div id="fb-stars" style="font-size:1.5rem;cursor:pointer;letter-spacing:4px;margin-top:0.2rem">';
            for (var s = 1; s <= 5; s++) html += '<span onclick="setFbRating(' + s + ')" data-star="' + s + '" style="color:#ddd">★</span>';
            html += '</div><input type="hidden" id="fb-rating" value="5"></div>';
            html += '<div style="margin-bottom:0.5rem"><label style="font-size:0.85rem;font-weight:600">' + (t('profile.feedback-comment') || 'Commentaire') + '</label>';
            html += '<textarea id="fb-comment" rows="2" maxlength="500" placeholder="' + (t('profile.feedback-placeholder') || 'Partagez votre expérience...') + '" style="width:100%;padding:0.5rem;border-radius:8px;border:1px solid #ddd;resize:vertical;box-sizing:border-box"></textarea></div>';
            html += '<button onclick="submitSkillFeedback(' + data.id + ')" style="padding:0.5rem 1.5rem;border-radius:20px;border:2px solid var(--gold);background:var(--gold);color:white;font-weight:600;cursor:pointer;font-size:0.9rem">' + (t('profile.feedback-submit') || 'Envoyer') + '</button>';
            html += '<div id="fb-msg" style="margin-top:0.5rem;font-size:0.85rem;display:none"></div>';
            html += '</div>';
        }
    }

    // Projects created section
    html += '<h2 style="color:var(--dark);border-bottom:2px solid var(--gold-light);padding-bottom:0.4rem;margin-bottom:1rem">' + t('profile.projects-created') + ' (' + projectsCount + ')</h2>';
    if (projectsCount === 0) {
        html += '<p style="color:var(--gray);text-align:center;padding:1rem">' + t('profile.no-projects') + '</p>';
    } else {
        html += '<div style="display:flex;flex-direction:column;gap:0.8rem;margin-bottom:2rem">';
        data.projectsCreated.forEach(function(p) {
            var actions = p.Actions || [];
            var totalNeeded = actions.reduce(function(s, a) { return s + (a.peopleNeeded || 0); }, 0);
            var totalSigned = weightedSigned(actions);
            // Mode 'toutes' : progression fournie par le serveur (une seule source de calcul).
            var pct = p.thresholdAggregation === 'toutes'
                ? Math.round((typeof p.progress === 'number' ? p.progress : aggregateActionRatio(actions, 'toutes')) * 100)
                : (totalNeeded > 0 ? Math.min(100, Math.round((totalSigned / totalNeeded) * 100)) : 0);
            var bubbleColor = colorForBubble(pct / 100).fill;
            var scopeLabel = p.location || p.scope || '';
            html += '<div class="project-card" onclick="viewProject(\'' + p.id + '\')" style="cursor:pointer;position:relative">';
            // Publish/Unpublish button (own profile only)
            if (isOwnProfile) {
                var _pubAction = p.isPublished === false ? 'true' : 'false';
                var _pubLabel = p.isPublished === false ? (t('dashboard.publish') || 'Publier') : (t('dashboard.unpublish') || 'Dépublier');
                html += '<button class="btn-toggle-pub" onclick="event.stopPropagation();toggleProjectPublished(\'' + p.id + '\',' + _pubAction + ')" style="position:absolute;top:0.5rem;right:0.5rem;z-index:2">' + _pubLabel + '</button>';
            }
            var _profileDraft = (isOwnProfile && p.isPublished === false) ? '<span style="display:inline-block;background:#ff9800;color:white;font-size:0.7rem;padding:2px 8px;border-radius:10px;margin-right:0.3rem">' + (t('dashboard.draft') || 'Brouillon') + '</span>' : '';
            html += '<div class="project-info" style="padding-right:1rem">';
            html += _profileDraft + '<h3 style="margin:0 0 0.3rem 0">' + formatProjectTitle(getTranslatedTitle(p)) + '</h3>';
            html += '<p style="margin:0;color:var(--gray);font-size:0.88rem">' + (p.description || '').substring(0, 120) + (p.description && p.description.length > 120 ? '...' : '') + '</p>';
            html += '</div>';
            html += '<div class="project-meta">';
            html += '<span class="card-scope-label">' + scopeLabel + '</span>';
            html += '<div class="card-bubble" style="background:' + bubbleColor + ';width:80px;height:80px;font-size:1.1rem">' + pct + '%' + (p.isLaunched ? ' \uD83D\uDE80' : '') + '</div>';
            html += '<div class="card-bubble-sub">' + Math.round(totalSigned) + ' / ' + totalNeeded + '</div>';
            html += '</div></div>';
        });
        html += '</div>';
    }

    // Actions signed section
    html += '<h2 style="color:var(--dark);border-bottom:2px solid var(--gold-light);padding-bottom:0.4rem;margin-bottom:1rem">' + t('profile.actions-signed') + ' (' + signedCount + ')</h2>';
    if (signedCount === 0) {
        html += '<p style="color:var(--gray);text-align:center;padding:1rem">' + t('profile.no-engagements') + '</p>';
    } else {
        html += '<div style="display:flex;flex-direction:column;gap:0.5rem">';
        data.actionsSigned.forEach(function(a) {
            var realizedBadge = a.realized ? '<span style="color:#4caf50;font-weight:600;margin-left:0.5rem">✓ ' + t('profile.realized') + '</span>' : '';
            var privacyBtn = isOwnProfile ? '<button onclick="toggleProfileActionPrivate(\'' + a.actionId + '\', this)" style="margin-left:0.5rem;padding:2px 8px;border-radius:12px;border:1px solid var(--gold);background:' + (a.isPrivate ? 'var(--warm-2)' : 'var(--gold-light)') + ';color:var(--gold-dark);cursor:pointer;font-size:0.85rem" title="' + (a.isPrivate ? t('profile.make-public') : t('profile.make-private')) + '">' + (a.isPrivate ? '\uD83D\uDD12' : '\uD83D\uDD13') + '</button>' : '';
            html += '<div style="padding:0.7rem 1rem;border-radius:10px;border:1px solid var(--gold-light);background:var(--warm-2);display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap" class="profile-action-row">';
            html += '<span style="font-weight:600;color:var(--dark)">' + a.actionTitle + '</span>';
            html += realizedBadge + privacyBtn;
            if (a.projectTitle) {
                html += '<span style="margin-left:auto;font-size:0.85rem;color:var(--gray)">→ <a href="javascript:void(0)" onclick="viewProject(\'' + a.projectId + '\')" style="color:var(--gold-dark);text-decoration:none">' + a.projectTitle + '</a></span>';
            }
            html += '</div>';
        });
        html += '</div>';
    }

    document.getElementById('profile-content').innerHTML = html;
}


function toggleProfileActionPrivate(actionId, btn) {
    var token = localStorage.getItem('wikiaction_token');
    if (!token) return;
    fetch(API + '/userAction/togglePrivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ actionId: actionId })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (data.isPrivate !== undefined) {
            btn.innerHTML = data.isPrivate ? '\uD83D\uDD12' : '\uD83D\uDD13';
            btn.title = data.isPrivate ? t('profile.make-public') : t('profile.make-private');
            btn.style.background = data.isPrivate ? 'var(--warm-2)' : 'var(--gold-light)';
            var msg = data.isPrivate ? t('profile.now-private') : t('profile.now-public');
            var toast = document.createElement('div');
            toast.textContent = msg;
            toast.style.cssText = 'position:fixed;bottom:2rem;left:50%;transform:translateX(-50%);background:var(--gold);color:white;padding:0.6rem 1.5rem;border-radius:20px;font-size:0.9rem;z-index:9999;box-shadow:0 2px 8px rgba(0,0,0,0.2)';
            document.body.appendChild(toast);
            setTimeout(function() { toast.remove(); }, 2500);
        }
    })
    .catch(function(e) { console.error('togglePrivate error:', e); });
}

function showSkillFeedbacks(skillKey) {
    var fbs = (window._profileFeedbacksBySkill || {})[skillKey] || [];
    var sk = typeof SKILLS !== 'undefined' ? SKILLS[skillKey] : null;
    var name = sk ? sk.icon + ' ' + skillName(sk) : skillKey;
    var overlay = document.createElement('div');
    overlay.id = '_skill-fb-overlay';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem';
    overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
    var html = '<div style="background:white;border-radius:16px;padding:1.5rem;max-width:500px;width:100%;max-height:80vh;overflow-y:auto;position:relative">';
    html += '<button onclick="document.getElementById(\'_skill-fb-overlay\').remove()" style="position:absolute;top:10px;right:14px;background:none;border:none;font-size:1.3rem;cursor:pointer;color:#999">✕</button>';
    html += '<h3 style="margin:0 0 1rem;color:var(--dark)">' + name + '</h3>';
    if (fbs.length === 0) {
        html += '<p style="color:var(--gray);text-align:center">' + (t('profile.no-testimonials') || 'Aucun témoignage.') + '</p>';
    } else {
        fbs.forEach(function(fb) {
            var stars = '';
            for (var s = 0; s < 5; s++) stars += s < fb.rating ? '★' : '☆';
            html += '<div style="padding:0.8rem;border-radius:10px;border:1px solid var(--gold-light);background:var(--warm-2);margin-bottom:0.5rem">';
            html += '<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-weight:600">' + (fb.fromUsername || '?') + '</span><span style="color:#f5a623;letter-spacing:2px">' + stars + '</span></div>';
            if (fb.comment) html += '<p style="margin:0.3rem 0 0;font-size:0.9rem;color:var(--dark-2)">"' + fb.comment + '"</p>';
            if (fb.actionTitle) html += '<div style="font-size:0.75rem;color:var(--gray);margin-top:0.2rem">Sur : ' + fb.actionTitle + ' · ' + new Date(fb.createdAt).toLocaleDateString() + '</div>';
            html += '</div>';
        });
    }
    html += '</div>';
    overlay.innerHTML = html;
    document.body.appendChild(overlay);
}

function setFbRating(n) {
    document.getElementById('fb-rating').value = n;
    var stars = document.querySelectorAll('#fb-stars span');
    stars.forEach(function(s) { s.style.color = parseInt(s.dataset.star) <= n ? '#f5a623' : '#ddd'; });
}

function submitSkillFeedback(toUserId) {
    var skillKey = document.getElementById('fb-skill').value;
    var rating = parseInt(document.getElementById('fb-rating').value) || 5;
    var comment = document.getElementById('fb-comment').value.trim();
    var msg = document.getElementById('fb-msg');
    var token = localStorage.getItem('wikiaction_token');
    if (!token) return;
    // We need an actionId — find a shared action between current user and target user
    fetch(API + '/skillFeedback/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ toUserId: toUserId, actionId: window._fbActionId || '', skillKey: skillKey, comment: comment, rating: rating })
    }).then(function(r) { return r.json(); }).then(function(d) {
        msg.style.display = 'block';
        if (d.id) {
            msg.style.color = '#4caf50';
            msg.textContent = t('profile.feedback-success') || 'Témoignage envoyé !';
            setTimeout(function() { window.location.reload(); }, 1500);
        } else {
            msg.style.color = '#f44336';
            msg.textContent = d.message || 'Erreur';
        }
    }).catch(function(e) {
        msg.style.display = 'block';
        msg.style.color = '#f44336';
        msg.textContent = e.message;
    });
}

function openChatWithProfileUser(userId, username) {
    window._chatContext = null;
    navigate('account');
    setTimeout(function() {
        switchDashTab('messages');
        setTimeout(function() { msgOpenChat(userId, username); }, 300);
    }, 200);
}


function loadSettings() {
    if (!authToken) { navigate('login'); return; }
    fetch(API + '/user/user-data', { headers: { 'Authorization': 'Bearer ' + authToken } })
        .then(function(r) { return r.json(); })
        .then(function(d) {
            var u = d.user;
            var c = document.getElementById('settings-form-container');
            c.innerHTML = '' +
                '<div class="settings-section">' +
                '<h4 style="margin:0 0 1rem;font-size:1.05rem;color:var(--dark)" data-i18n="settings.personal-info">Informations personnelles</h4>' +
                '<div class="settings-field"><label data-i18n="settings.username">Pseudo</label><input type="text" id="set-username" value="' + (u.username || '') + '" maxlength="30"></div>' +
                '<div class="settings-field"><label data-i18n="settings.email">Email</label><input type="email" id="set-email" value="' + (u.email || '') + '"></div>' +
                '<div class="settings-field"><label data-i18n="settings.postal-code">Code postal</label><input type="text" id="set-postal" value="' + (u.postalCode || '') + '" maxlength="20" placeholder="Ex: H2X 1Y4"></div>' +
                '<div class="settings-actions"><button class="settings-btn settings-btn-save" onclick="saveProfile()" data-i18n="settings.save-profile">Enregistrer</button></div>' +
                '<div id="settings-profile-msg" class="settings-msg" style="display:none"></div>' +
                '</div>' +
                '<div class="settings-section" style="margin-top:1.5rem">' +
                '<h4 style="margin:0 0 1rem;font-size:1.05rem;color:var(--dark)" data-i18n="settings.change-password">Changer le mot de passe</h4>' +
                '<div class="settings-field"><label data-i18n="settings.current-password">Mot de passe actuel</label><input type="password" id="set-old-pwd"></div>' +
                '<div class="settings-field"><label data-i18n="settings.new-password">Nouveau mot de passe</label><input type="password" id="set-new-pwd"></div>' +
                '<div class="settings-field"><label data-i18n="settings.confirm-password">Confirmer</label><input type="password" id="set-confirm-pwd"></div>' +
                '<div class="settings-actions"><button class="settings-btn settings-btn-change" onclick="savePassword()" data-i18n="settings.save-password">Changer</button></div>' +
                '<div id="settings-pwd-msg" class="settings-msg" style="display:none"></div>' +
                '</div>' +
                '<div class="settings-section" style="margin-top:1.5rem">' +
                '<h4 style="margin:0 0 1rem;font-size:1.05rem;color:var(--dark)" data-i18n="settings.my-skills">' + (t('settings.my-skills') || 'Mes compétences') + '</h4>' +
                '<p style="font-size:0.85rem;color:var(--gray);margin-bottom:1rem" data-i18n="settings.skills-hint">' + (t('settings.skills-hint') || 'Sélectionnez vos compétences. Elles apparaîtront sur votre profil public.') + '</p>' +
                '<div id="set-skills-grid" style="display:flex;flex-wrap:wrap;gap:0.4rem;max-height:300px;overflow-y:auto;padding:0.5rem;border:1px solid #eee;border-radius:8px;background:#fafafa"></div>' +
                '<div class="settings-actions" style="margin-top:0.8rem"><button class="settings-btn settings-btn-skills" onclick="saveSkills()" data-i18n="settings.save-skills">Enregistrer les compétences</button></div>' +
                '<div id="settings-skills-msg" class="settings-msg" style="display:none"></div>' +
                '</div>';
            // Render skills grid
            var userSkills = u.skills || [];
            var skillsGrid = document.getElementById('set-skills-grid');
            var gridHtml = '';
            if (typeof SKILLS !== 'undefined') {
                Object.keys(SKILLS).forEach(function(key) {
                    var sk = SKILLS[key];
                    var isSelected = userSkills.indexOf(key) >= 0;
                    gridHtml += '<button type="button" onclick="toggleSettingsSkill(\'' + key + '\', this)" style="display:inline-flex;align-items:center;gap:0.2rem;padding:0.3rem 0.7rem;border-radius:14px;font-size:0.82rem;cursor:pointer;border:1.5px solid ' + (isSelected ? '#28a745' : '#ddd') + ';background:' + (isSelected ? '#28a745' : 'white') + ';color:' + (isSelected ? 'white' : '#495057') + ';transition:all 0.15s" data-key="' + key + '">' + sk.icon + ' ' + skillName(sk) + '</button>';
                });
            }
            skillsGrid.innerHTML = gridHtml;
            applyI18n();
        }).catch(function(e) { console.error('loadSettings error', e); });
}

function saveProfile() {
    var username = document.getElementById('set-username').value.trim();
    var email = document.getElementById('set-email').value.trim();
    var postalCode = document.getElementById('set-postal').value.trim();
    var msgEl = document.getElementById('settings-profile-msg');

    fetch(API + '/user/update-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
        body: JSON.stringify({ username: username, email: email, postalCode: postalCode })
    })
    .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, data: d }; }); })
    .then(function(res) {
        msgEl.style.display = 'block';
        if (res.ok) {
            msgEl.className = 'settings-msg settings-success';
            msgEl.textContent = res.data.message || 'Profil mis \u00e0 jour';
            // Changement d'adresse en attente : le serveur ne l'applique qu'apres
            // confirmation depuis l'ancienne adresse. Le champ doit donc rappeler
            // l'adresse REELLE du compte, pas celle que la personne vient de saisir.
            if (res.data.pendingEmailChange && res.data.user && res.data.user.email) {
                var champEmail = document.getElementById('set-email');
                if (champEmail) champEmail.value = res.data.user.email;
            }
            if (res.data.token) {
                localStorage.setItem('wikiaction_token', res.data.token);
                authToken = res.data.token;
            }
        } else {
            msgEl.className = 'settings-msg settings-error';
            msgEl.textContent = res.data.message || 'Erreur';
        }
    })
    .catch(function(e) {
        msgEl.style.display = 'block';
        msgEl.className = 'settings-msg settings-error';
        msgEl.textContent = 'Erreur r\u00e9seau';
    });
}

function savePassword() {
    var oldPwd = document.getElementById('set-old-pwd').value;
    var newPwd = document.getElementById('set-new-pwd').value;
    var confirmPwd = document.getElementById('set-confirm-pwd').value;
    var msgEl = document.getElementById('settings-pwd-msg');

    if (newPwd !== confirmPwd) {
        msgEl.style.display = 'block';
        msgEl.className = 'settings-msg settings-error';
        msgEl.textContent = 'Les mots de passe ne correspondent pas';
        return;
    }

    fetch(API + '/user/change-password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
        body: JSON.stringify({ oldPassword: oldPwd, newPassword: newPwd })
    })
    .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, data: d }; }); })
    .then(function(res) {
        msgEl.style.display = 'block';
        if (res.ok) {
            msgEl.className = 'settings-msg settings-success';
            msgEl.textContent = res.data.message || 'Mot de passe chang\u00e9';
            document.getElementById('set-old-pwd').value = '';
            document.getElementById('set-new-pwd').value = '';
            document.getElementById('set-confirm-pwd').value = '';
        } else {
            msgEl.className = 'settings-msg settings-error';
            msgEl.textContent = res.data.message || 'Erreur';
        }
    })
    .catch(function(e) {
        msgEl.style.display = 'block';
        msgEl.className = 'settings-msg settings-error';
        msgEl.textContent = 'Erreur r\u00e9seau';
    });
}

var _selectedSettingsSkills = [];
function toggleSettingsSkill(key, btn) {
    var idx = _selectedSettingsSkills.indexOf(key);
    if (idx >= 0) {
        _selectedSettingsSkills.splice(idx, 1);
        btn.style.borderColor = '#ddd';
        btn.style.background = 'white';
        btn.style.color = '#495057';
    } else {
        if (_selectedSettingsSkills.length >= 30) return;
        _selectedSettingsSkills.push(key);
        btn.style.borderColor = '#28a745';
        btn.style.background = '#28a745';
        btn.style.color = 'white';
    }
}

function saveSkills() {
    // Collect selected skills from grid
    var btns = document.querySelectorAll('#set-skills-grid button');
    var skills = [];
    btns.forEach(function(b) {
        if (b.style.background === 'rgb(40, 167, 69)' || b.style.background === '#28a745') {
            skills.push(b.dataset.key);
        }
    });
    var msgEl = document.getElementById('settings-skills-msg');
    fetch(API + '/user/update-skills', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
        body: JSON.stringify({ skills: skills })
    })
    .then(function(r) { return r.json(); })
    .then(function(d) {
        msgEl.style.display = 'block';
        if (d.skills) {
            msgEl.className = 'settings-msg settings-success';
            msgEl.textContent = (t('settings.skills-saved') || 'Compétences enregistrées !');
        } else {
            msgEl.className = 'settings-msg settings-error';
            msgEl.textContent = d.message || 'Erreur';
        }
    })
    .catch(function(e) {
        msgEl.style.display = 'block';
        msgEl.className = 'settings-msg settings-error';
        msgEl.textContent = e.message;
    });
}

/* ----- Dashboard Home (Accueil) ----- */
async function loadDashboard() {
    var container = document.getElementById('dash-home-content');
    if (!container) return;
    container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try {
        var res = await fetch(API + '/project/readProjectsByUserId', { headers: authToken ? { Authorization: 'Bearer ' + authToken } : {} });
        if (!res.ok) { container.innerHTML = '<p style="color:var(--gray)">Erreur de chargement</p>'; return; }
        var data = await res.json();
        var projects = data.projects || data || [];
        
        var totalProjects = projects.length;
        var launched = projects.filter(function(p) { return p.isLaunched; }).length;
        var mobilisation = totalProjects - launched;
        
        // Count engagements from projects
        var totalEngagements = 0;
        var todoEngagements = 0;
        var participantSet = {};
        projects.forEach(function(p) {
            var acts = p.Actions || [];
            acts.forEach(function(a) {
                var uas = a.UserActions || [];
                totalEngagements += uas.length;
                uas.forEach(function(ua) {
                    if (!ua.realized) todoEngagements++;
                    if (ua.userId) participantSet[ua.userId] = true;
                });
            });
        });
        var totalParticipants = Object.keys(participantSet).length;
        
        // Build recent activity from projects with actions
        var recentActivity = [];
        projects.forEach(function(p) {
            var acts = p.Actions || [];
            acts.forEach(function(a) {
                var uas = a.UserActions || [];
                uas.forEach(function(ua) {
                    if (ua.updatedAt) {
                        recentActivity.push({ text: '\u2705 ' + escapeHtml(a.title || '') + ' mis \u00e0 jour', time: timeAgo(ua.updatedAt), project: p });
                    }
                });
            });
        });
        recentActivity.sort(function(a,b) { return b.time.localeCompare(a.time); });
        recentActivity = recentActivity.slice(0, 5);
        
        // Build project cards grouped by status
        var launchedProjects = projects.filter(function(p) { return p.isLaunched; });
        var mobilisationProjects = projects.filter(function(p) { return !p.isLaunched && p.isPublished !== false; });
        var draftProjects = projects.filter(function(p) { return p.isPublished === false; });
        
        function pctForProject(p) {
            var acts = p.Actions || [];
            var signed = rawSignerCount(acts);
            var needed = acts.reduce(function(s, a) { return s + (a.peopleNeeded || 1); }, 0);
            return needed > 0 ? Math.min(100, Math.round(signed / needed * 100)) : 0;
        }
        
        var html = '';
        
        // Limite d'affichage : un compte peut posséder des centaines de projets ;
        // rendre 130+ cartes est inutile et lent. On montre les plus récents et on
        // renvoie vers l'onglet « Mes projets » pour la liste complète.
        var LIMITE = 6;
        function trierRecents(arr) {
            return arr.slice().sort(function(a, b) {
                return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
            });
        }
        function blocProjets(titre, classe, listed) {
            if (!listed.length) return '';
            var shown = trierRecents(listed).slice(0, LIMITE);
            var out = '<h3 class="dh-section">' + titre + '</h3><div class="dh-pgrid">';
            shown.forEach(function(p) { out += renderProjectCard(p); });
            out += '</div>';
            if (listed.length > LIMITE) {
                var reste = listed.length - LIMITE;
                out += '<div style="text-align:center;margin:0.4rem 0 0.8rem"><button class="btn btn-outline-light btn-small" onclick="switchDashTab(\'projects\')">' +
                       (t('dashhome.see-all-n') || 'Voir les {n} autres') .replace('{n}', reste) + ' →</button></div>';
            }
            return out;
        }
        
        // 4 metric cards
        html += '<div class="dash-home-widgets">';
        html += '<div class="dh-card"><div class="dh-num">' + totalProjects + '</div><div class="dh-lbl">' + (t('dashhome.projects') || 'Projets') + '</div><div class="dh-sub">' + mobilisation + ' ' + (t('dashhome.in-mobilization') || 'en mobilisation') + ' \u00b7 ' + launched + ' ' + (t('dashhome.launched') || 'lanc\u00e9' + (launched > 1 ? 's' : '')) + '</div></div>';
        html += '<div class="dh-card"><div class="dh-num">' + totalEngagements.toLocaleString(getLocale()) + '</div><div class="dh-lbl">' + (t('dashhome.engagements') || 'Engagements') + '</div><div class="dh-sub">' + todoEngagements.toLocaleString(getLocale()) + ' ' + (t('dashhome.to-realize') || '\u00e0 r\u00e9aliser') + '</div></div>';
        html += '<div class="dh-card"><div class="dh-num">' + totalParticipants.toLocaleString(getLocale()) + '</div><div class="dh-lbl">' + (t('dashhome.participants') || 'Participants') + '</div><div class="dh-sub">' + (t('dashhome.in-your-projects') || 'dans vos projets') + '</div></div>';
        html += '<div class="dh-card"><div class="dh-num">' + (totalProjects > 0 ? Math.round(launched / totalProjects * 100) : 0) + '%</div><div class="dh-lbl">' + (t('dashhome.launch-rate') || 'Taux de projets lanc\u00e9s') + '</div><div class="dh-sub">' + launched + '/' + totalProjects + ' ' + (t('dashhome.projects') || 'projets') + '</div></div>';
        html += '</div>';
        
        // Quick actions
        html += '<div class="dh-actions">';
        html += '<button class="btn btn-primary btn-small" onclick="navigate(\'create-project\')">+ ' + (t('home.create') || 'Nouveau projet') + '</button>';
        html += '<button class="btn btn-outline-light btn-small" onclick="switchDashTab(\'projects\')">' + (t('dashboard.tab-projects') || 'Mes projets') + '</button>';
        html += '<button class="btn btn-outline-light btn-small" onclick="switchDashTab(\'actions\')">' + (t('dashboard.tab-actions') || 'Mes actions') + '</button>';
        html += '</div>';
        
        // Project overview by status
        function renderProjectCard(p) {
            var pct = pctForProject(p);
            var statusClass = p.isLaunched ? 'dh-badge-l' : (p.isPublished === false ? 'dh-badge-d' : 'dh-badge-m');
            var acts = p.Actions || [];
            var totalActs = acts.length;
            return '<div class="dh-pcard" onclick="viewProject(\'' + p.id + '\')">'
                + '<div class="dh-pc-title">' + formatProjectTitle(getTranslatedTitle(p)) + '</div>'
                + '<div class="dh-pc-meta"><span class="dh-badge ' + statusClass + '">' + (p.isLaunched ? '\uD83D\uDE80 ' + (t('dashhome.launched') || 'Lanc\u00e9') : (p.isPublished === false ? '\uD83D\uDCC4 ' + (t('dashboard.draft') || 'Brouillon') : '\uD83D\uDCE2 ' + (t('dashhome.in-mobilization') || 'Mobilisation'))) + '</span>'
                + '<span>' + totalActs + ' ' + (t('dashhome.actions') || 'action' + (totalActs > 1 ? 's' : '')) + '</span></div>'
                + '<div class="dh-pc-bar"><span class="dh-pc-fill" style="width:' + pct + '%"></span></div>'
                + '<div class="dh-pc-pct">' + pct + '%</div>'
                + '</div>';
        }
        
        html += blocProjets('\uD83D\uDE80 ' + (t('dashhome.launched-projects') || 'Projets lanc\u00e9s'), 'l', launchedProjects);
        html += blocProjets('\uD83D\uDCE2 ' + (t('dashhome.mobilization-projects') || 'En mobilisation'), 'm', mobilisationProjects);
        html += blocProjets('\uD83D\uDCC4 ' + (t('dashboard.draft') || 'Brouillons'), 'd', draftProjects);
        if (!projects.length) {
            html += '<p style="color:var(--gray)">' + (t('dashboard.no-projects') || 'Aucun projet cr\u00e9\u00e9 pour l\'instant.') + '</p>';
        }
        
        // Recent activity
        if (recentActivity.length > 0) {
            html += '<h3 class="dh-section">\uD83D\uDCCD Activit\u00e9 r\u00e9cente</h3><div class="dh-feed">';
            recentActivity.forEach(function(a) {
                html += '<div class="dh-feed-item">' + a.text + ' <span class="dh-feed-time">' + a.time + '</span></div>';
            });
            html += '</div>';
        }
        
        container.innerHTML = html;
    } catch(e) {
        container.innerHTML = '<p style="color:var(--gray)">Erreur de chargement : ' + escapeHtml(e.message) + '</p>';
    }
}

function timeAgo(dateStr) {
    if (!dateStr) return '';
    var d = new Date(dateStr);
    var now = new Date();
    var diff = Math.floor((now - d) / 1000);
    if (diff < 60) return 'il y a ' + diff + 's';
    if (diff < 3600) return 'il y a ' + Math.floor(diff/60) + 'min';
    if (diff < 86400) return 'il y a ' + Math.floor(diff/3600) + 'h';
    return 'il y a ' + Math.floor(diff/86400) + 'j';
}

function switchDashTab(tab) {
    // Toggle active class on all tab buttons
    var tabIds = ['dashboard','calendar','projects','actions','settings','messages'];
    tabIds.forEach(function(t) {
        var btn = document.getElementById('dash-tab-' + t);
        if (btn) btn.classList.toggle('active-tab', t === tab);
    });
    // Show/hide content panels
    var panels = ['dashboard','calendar','projects','actions','settings','messages'];
    panels.forEach(function(p) {
        var el = document.getElementById('dash-content-' + p);
        if (el) el.style.display = (p === tab) ? '' : 'none';
    });
    // Lazy-load content for active tab
    if (tab === 'dashboard') { loadDashboard(); }
    if (tab === 'calendar') { loadMyCalendar(); }
    if (tab === 'projects') { loadMyProjects(); }
    if (tab === 'actions') { loadMyEngagements(); }
    if (tab === 'settings') { loadSettings(); }
    if (tab === 'messages') {
        msgLoadConversations();
        msgStartConvPolling();
    } else {
        msgStopConvPolling();
    }
}
@@INCLUDE:parts/js/messaging.js@@
function initAddressAutocomplete(inputEl, onSelect) {
    if (!inputEl || inputEl.dataset.acInit) return;
    inputEl.dataset.acInit = '1';

    // Wrap input in autocomplete-wrapper if not already
    if (!inputEl.parentElement.classList.contains('autocomplete-wrapper')) {
        var wrapper = document.createElement('div');
        wrapper.className = 'autocomplete-wrapper';
        inputEl.parentNode.insertBefore(wrapper, inputEl);
        wrapper.appendChild(inputEl);
    }

    // Create dropdown
    var dropdown = document.createElement('div');
    dropdown.className = 'autocomplete-dropdown';
    inputEl.parentElement.appendChild(dropdown);

    inputEl.addEventListener('input', function() {
        clearTimeout(_acDebounceTimer);
        var q = inputEl.value.trim();
        if (q.length < 3) { dropdown.classList.remove('open'); return; }
        _acDebounceTimer = setTimeout(function() { acFetch(q, inputEl, dropdown, onSelect); }, 400);
    });

    inputEl.addEventListener('keydown', function(e) {
        var items = dropdown.querySelectorAll('.autocomplete-item');
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            _acHighlightIdx = Math.min(_acHighlightIdx + 1, items.length - 1);
            acUpdateHighlight(items);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            _acHighlightIdx = Math.max(_acHighlightIdx - 1, 0);
            acUpdateHighlight(items);
        } else if (e.key === 'Enter' && _acHighlightIdx >= 0) {
            e.preventDefault();
            items[_acHighlightIdx].click();
        } else if (e.key === 'Escape') {
            dropdown.classList.remove('open');
            _acHighlightIdx = -1;
        }
    });

    // Close on outside click
    document.addEventListener('click', function(e) {
        if (!inputEl.parentElement.contains(e.target)) {
            dropdown.classList.remove('open');
            _acHighlightIdx = -1;
        }
    });
}

function acUpdateHighlight(items) {
    items.forEach(function(item, i) {
        item.classList.toggle('highlighted', i === _acHighlightIdx);
    });
    if (_acHighlightIdx >= 0 && items[_acHighlightIdx]) {
        items[_acHighlightIdx].scrollIntoView({ block: 'nearest' });
    }
}

function acFetch(query, inputEl, dropdown, onSelect) {
    dropdown.innerHTML = '<div class="autocomplete-loading">⏳ Recherche...</div>';
    dropdown.classList.add('open');
    _acHighlightIdx = -1;

    var url = 'https://nominatim.openstreetmap.org/search?format=json&q='
        + encodeURIComponent(query) + '&limit=6&addressdetails=1&accept-language=' + (window._currentLang || 'fr');

    fetch(url, { headers: { 'Accept': 'application/json' } })
        .then(function(r) { return r.json(); })
        .then(function(results) {
            if (!results || !results.length) {
                dropdown.innerHTML = '';
                dropdown.classList.remove('open');
                return;
            }
            dropdown.innerHTML = '';
            results.forEach(function(r) {
                var item = document.createElement('div');
                item.className = 'autocomplete-item';
                var icon = acIcon(r.type, r.class);
                var name = r.display_name || '';
                // Shorten long names: keep first part + city/country
                var shortName = acShortenName(name, r.address);
                item.innerHTML = '<span class="ac-icon">' + icon + '</span>' + shortName;
                item.title = name;
                item.addEventListener('click', function() {
                    inputEl.value = shortName;
                    dropdown.classList.remove('open');
                    _acHighlightIdx = -1;
                    // Trigger oninput for data binding
                    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                    if (onSelect) onSelect(r);
                });
                dropdown.appendChild(item);
            });
        })
        .catch(function() {
            dropdown.innerHTML = '';
            dropdown.classList.remove('open');
        });
}

function acIcon(type, cls) {
    if (type === 'city' || type === 'town' || type === 'village' || cls === 'place') return '🏙️';
    if (type === 'suburb' || type === 'neighbourhood') return '🏘️';
    if (type === 'administrative') return '📍';
    if (cls === 'highway' || type === 'road') return '🛣️';
    if (cls === 'building' || type === 'house') return '🏠';
    if (cls === 'leisure' || cls === 'tourism') return '🌳';
    return '📌';
}

function acShortenName(fullName, address) {
    if (!address) return fullName;
    var parts = [];
    // Build a shorter version: name, city, region, country
    if (address.road || address.house_number) {
        var road = (address.house_number ? address.house_number + ' ' : '') + (address.road || '');
        parts.push(road);
    }
    if (address.city || address.town || address.village) {
        parts.push(address.city || address.town || address.village);
    }
    if (address.state) parts.push(address.state);
    if (address.country) parts.push(address.country);
    if (parts.length >= 2) return parts.join(', ');
    // Fallback: truncate full name
    return fullName.length > 80 ? fullName.substring(0, 77) + '...' : fullName;
}

function initAutocompleteOnInputs() {
    // Project location
    var projLoc = document.getElementById('proj-location');
    if (projLoc) {
        initAddressAutocomplete(projLoc, null);
    }
    // Action address (dynamically created in renderActionEditForm)
    var actAddr = document.getElementById('act-edit-address');
    if (actAddr) {
        initAddressAutocomplete(actAddr, function(r) {
            // Update the action line data when user selects from autocomplete
            if (window.cpEditingActionIdx >= 0 && r.display_name) {
                var shortName = acShortenName(r.display_name, r.address);
                cpUpdateActionField(window.cpEditingActionIdx, 'actionAddress', shortName);
            }
        });
    }
}




        // ── World Map View ── (with Leaflet.markercluster)
        async function showWorldMap() {
            var overlay = document.getElementById('world-map-overlay');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'world-map-overlay';
                overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:9999;background:white;display:none;flex-direction:column';
                document.body.appendChild(overlay);
            }
            overlay.style.display = 'flex';
            overlay.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;padding:0.8rem 1.5rem;background:var(--dark);color:white">'
                + '<button onclick="closeWorldMap()" style="padding:0.4rem 1rem;border-radius:15px;border:2px solid var(--gold);background:var(--gold-light);color:var(--gold-dark);cursor:pointer;font-weight:600">\u2190 ' + (t("back") || "Retour") + '</button>'
                + '<h3 style="margin:0;font-size:1.1rem">\ud83d\uddfa\ufe0f ' + (t("projects.map-title") || "Projets dans le monde") + '</h3>'
                + '<span id="map-loading-status" style="font-size:0.8rem;color:var(--gray)"></span>'
                + '</div>'
                + '<div id="world-map-container" style="flex:1;min-height:0"></div>';

            var map = L.map('world-map-container', { scrollWheelZoom: true }).setView([30, 0], 2);
            setTimeout(function() { map.invalidateSize(); }, 200);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '\u00a9 OpenStreetMap',
                maxZoom: 18
            }).addTo(map);

            var statusEl = document.getElementById('map-loading-status');
            statusEl.textContent = 'Chargement...';

            try {
                var res = await fetch(API + '/project/mapMarkers');
                var data = await res.json();
                var markers = data.markers || [];
                var geocoded = markers.filter(function(m) { return m.lat !== null; });
                var online = markers.filter(function(m) { return m.location === 'Online / Worldwide'; });
                statusEl.textContent = geocoded.length + ' g\u00e9olocalis\u00e9s / ' + markers.length + ' projets';

                var scopeColors = {
                    local: '#4caf50',
                    regional: '#2196f3',
                    national: '#ff9800',
                    international: '#9c27b0',
                    mondiale: '#f44336'
                };

                // Create marker cluster group with custom styling
                var clusterGroup = L.markerClusterGroup({
                    maxClusterRadius: 50,
                    spiderfyOnMaxZoom: true,
                    showCoverageOnHover: false,
                    zoomToBoundsOnClick: true,
                    iconCreateFunction: function(cluster) {
                        var childCount = cluster.getChildCount();
                        var size = 36 + Math.min(childCount, 30);
                        var fontSize = childCount > 99 ? '0.7rem' : (childCount > 9 ? '0.8rem' : '0.9rem');
                        // Determine dominant scope color
                        var scopeCounts = {};
                        cluster.getAllChildMarkers().forEach(function(cm) {
                            var s = cm.options._scope || 'local';
                            scopeCounts[s] = (scopeCounts[s] || 0) + 1;
                        });
                        var dominantScope = Object.keys(scopeCounts).sort(function(a,b) { return scopeCounts[b] - scopeCounts[a]; })[0];
                        var color = scopeColors[dominantScope] || '#888';
                        return L.divIcon({
                            html: '<div style="background:' + color + ';color:white;width:' + size + 'px;height:' + size + 'px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:' + fontSize + ';border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.35);cursor:pointer">' + childCount + '</div>',
                            className: 'custom-cluster-icon',
                            iconSize: L.point(size, size)
                        });
                    }
                });

                // Add markers to cluster group
                geocoded.forEach(function(m) {
                    var color = scopeColors[m.scope] || '#888';
                    var icon = L.divIcon({
                        html: '<div style="background:' + color + ';color:white;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.65rem;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer" title="' + m.title.replace(/"/g, '&quot;') + '">\u25CF</div>',
                        iconSize: [28, 28],
                        iconAnchor: [14, 14],
                        className: ''
                    });
                    var launchedBadge = m.isLaunched ? '<span style="color:#27ae60;font-size:0.75rem">\ud83d\ude80</span> ' : '';
                    var desc = (m.description || '').substring(0, 120);
                    if (m.description && m.description.length > 120) desc += '...';
                    var popupHtml = '<div style="min-width:220px">'
                        + '<div style="font-weight:600;font-size:0.95rem;margin-bottom:0.3rem">' + launchedBadge + m.title + '</div>'
                        + '<p style="margin:0 0 0.5rem 0;font-size:0.83rem;color:#666">' + desc + '</p>'
                        + '<div style="display:flex;justify-content:space-between;align-items:center">'
                        + '<span style="font-size:0.75rem;background:' + color + '22;color:' + color + ';padding:2px 8px;border-radius:8px">' + m.scope + ' \u2014 ' + (m.location || '') + '</span>'
                        + '<button onclick="document.getElementById(\'world-map-overlay\').style.display=\'none\';viewProject(\'' + m.id + '\')" style="padding:0.2rem 0.6rem;border-radius:10px;border:1px solid var(--gold);background:var(--gold-light);color:var(--gold-dark);cursor:pointer;font-size:0.75rem;font-weight:600">Voir \u2192</button>'
                        + '</div></div>';
                    var marker = L.marker([m.lat, m.lon], { icon: icon, _scope: m.scope })
                        .bindPopup(popupHtml);
                    clusterGroup.addLayer(marker);
                });

                clusterGroup.addTo(map);

                // Fit bounds to show all markers
                if (geocoded.length > 0) {
                    map.fitBounds(clusterGroup.getBounds(), { padding: [40, 40], maxZoom: 5 });
                }

                var legend = L.control({ position: 'bottomleft' });
                legend.onAdd = function() {
                    var div = L.DomUtil.create('div', 'map-legend');
                    div.style.cssText = 'background:white;padding:8px 12px;border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,0.15);font-size:0.75rem;line-height:1.6';
                    div.innerHTML = '<strong>Port\u00e9e</strong><br>'
                        + '<span style="color:#4caf50">\u25cf</span> Local<br>'
                        + '<span style="color:#2196f3">\u25cf</span> R\u00e9gional<br>'
                        + '<span style="color:#ff9800">\u25cf</span> National<br>'
                        + '<span style="color:#9c27b0">\u25cf</span> International<br>'
                        + '<span style="color:#f44336">\u25cf</span> Mondial';
                    if (online.length > 0) {
                        div.innerHTML += '<br><span style="color:#999">\ud83c\udf10 ' + online.length + ' en ligne</span>';
                    }
                    return div;
                };
                legend.addTo(map);

            } catch(e) {
                statusEl.textContent = 'Erreur de chargement';
                console.error('Map error:', e);
            }
        }

        function closeWorldMap() {
            var overlay = document.getElementById('world-map-overlay');
            if (overlay) overlay.style.display = 'none';
        }


        // ========== SEARCH ACTIONS PAGE ==========
        let _saActions = [];
        let _saSelectedSkills = [];
        function initSearchActionsPage() {
            applyI18n();
            renderSaFilters();
            if (_saActions.length === 0) loadSearchActions();
            else filterActions();
        }

        function renderSaFilters() {
            var container = document.getElementById('sa-filters-container');
            if (!container) return;
            var html = '';

            // Scope filters
            html += '<div class="label-filter-bar" style="margin-bottom:0.6rem">';
            var scopes = [['', '\ud83c\udf0d ' + (t('sa.scope.all') || 'Tous lieux')], ['local', '\ud83d\udccd ' + (t('sa.scope.local') || 'Local')], ['regional', '\ud83c\udfd8\ufe0f ' + (t('sa.scope.regional') || 'R\u00e9gional')], ['national', '\ud83c\udff3\ufe0f ' + (t('sa.scope.national') || 'National')], ['international', '\ud83c\udf10 ' + (t('sa.scope.international') || 'International')], ['mondiale', '\ud83c\udf0d ' + (t('sa.scope.worldwide') || 'Mondial')]];
            scopes.forEach(function(s) {
                var active = _saSelectedScope === s[0] ? ' active' : '';
                html += '<button class="label-filter-btn' + active + '" onclick="toggleSaScope(\'' + s[0] + '\')">' + s[1] + '</button>';
            });
            html += '</div>';

            // Action type filters
            html += '<div class="label-filter-bar" style="margin-bottom:0.6rem">';
            var types = [['', '\ud83d\udccb ' + (t('sa.type.all') || 'Tous types')], ['one-time', '\u26a1 ' + (t('sa.type.onetime') || 'Ponctuel')], ['repeated', '\ud83d\udd04 ' + (t('sa.type.repeated') || 'R\u00e9p\u00e9t\u00e9')], ['ongoing', '\u267e\ufe0f ' + (t('sa.type.ongoing') || 'Permanent')]];
            types.forEach(function(t) {
                var active = _saSelectedType === t[0] ? ' active' : '';
                html += '<button class="label-filter-btn' + active + '" onclick="toggleSaType(\'' + t[0] + '\')">' + t[1] + '</button>';
            });
            html += '</div>';

            // Paid filters
            html += '<div class="label-filter-bar" style="margin-bottom:0.6rem">';
            var paids = [['', '\ud83d\udcbc ' + (t('sa.paid.all') || 'Toutes')], ['yes', '\ud83d\udcb0 ' + (t('sa.paid.yes') || 'R\u00e9mun\u00e9r\u00e9es')], ['no', '\ud83e\udd1d ' + (t('sa.paid.no') || 'B\u00e9n\u00e9voles')]];
            paids.forEach(function(p) {
                var active = _saSelectedPaid === p[0] ? ' active' : '';
                html += '<button class="label-filter-btn' + active + '" onclick="toggleSaPaid(\'' + p[0] + '\')">' + p[1] + '</button>';
            });
            html += '</div>';

            // Label filters (thematics from parent project)
            html += '<div class="label-filter-bar" style="margin-bottom:0.6rem">';
            Object.keys(LABELS).forEach(function(key) {
                var l = LABELS[key];
                var active = _saSelectedLabels.indexOf(key) >= 0 ? ' active' : '';
                html += '<button class="label-filter-btn' + active + '" onclick="toggleSaLabel(\'' + key + '\')"><span class="filter-icon">' + l.icon + '</span>' + labelName(l) + '</button>';
            });
            html += '</div>';

            container.innerHTML = html;
        }

        function toggleSaScope(val) {
            _saSelectedScope = (_saSelectedScope === val) ? '' : val;
            renderSaFilters();
            filterActions();
        }
        function toggleSaType(val) {
            _saSelectedType = (_saSelectedType === val) ? '' : val;
            renderSaFilters();
            filterActions();
        }
        function toggleSaPaid(val) {
            _saSelectedPaid = (_saSelectedPaid === val) ? '' : val;
            renderSaFilters();
            filterActions();
        }
        function toggleSaLabel(key) {
            var idx = _saSelectedLabels.indexOf(key);
            if (idx >= 0) _saSelectedLabels.splice(idx, 1);
            else _saSelectedLabels.push(key);
            renderSaFilters();
            filterActions();
        }
        function toggleSaSkill(key) {
            var idx = _saSelectedSkills.indexOf(key);
            if (idx >= 0) _saSelectedSkills.splice(idx, 1);
            else _saSelectedSkills.push(key);
            renderSaFilters();
            filterActions();
        }

        async function loadSearchActions() {
            document.getElementById('sa-loading').style.display = 'block';
            document.getElementById('sa-empty').style.display = 'none';
            document.getElementById('sa-results').innerHTML = '';
            try {
                var res = await fetch(API + '/project/actions/search');
                var data = await res.json();
                _saActions = data.actions || [];
                document.getElementById('sa-loading').style.display = 'none';
                filterActions();
            } catch(e) {
                document.getElementById('sa-loading').textContent = 'Erreur de chargement : ' + e.message;
                console.error('Search actions error:', e);
            }
        }

        function filterActions() {
            var searchEl = document.getElementById('sa-search-input');
            if (!searchEl) return;
            var search = (searchEl.value || '').toLowerCase();

            var filtered = _saActions.filter(function(a) {
                if (search) {
                    var haystack = ((a.title || '') + ' ' + (a.contains || '')).toLowerCase();
                    if (haystack.indexOf(search) < 0) return false;
                }
                if (_saSelectedScope && a.Project && a.Project.scope !== _saSelectedScope) return false;
                if (_saSelectedType && a.actionType !== _saSelectedType) return false;
                if (_saSelectedPaid === 'yes' && !a.isPaid) return false;
                if (_saSelectedPaid === 'no' && a.isPaid) return false;
                if (_saSelectedLabels.length > 0 && a.Project) {
                    var projLabels = a.Project.labels || [];
                    var hasLabel = _saSelectedLabels.some(function(lb) { return projLabels.includes(lb); });
                    if (!hasLabel) return false;
                }
                if (_saSelectedSkills.length > 0) {
                    var actionSkills = a.skills || [];
                    var hasSkill = _saSelectedSkills.some(function(sk) { return actionSkills.includes(sk); });
                    if (!hasSkill) return false;
                }
                return true;
            });

            var countEl = document.getElementById('sa-count');
            if (countEl) countEl.textContent = t('sa.found', { count: filtered.length });

            if (filtered.length === 0) {
                document.getElementById('sa-empty').style.display = 'block';
                document.getElementById('sa-results').innerHTML = '';
                return;
            }
            document.getElementById('sa-empty').style.display = 'none';

            var lang = (typeof currentLang !== 'undefined') ? currentLang : 'fr';
            var html = '';
            filtered.forEach(function(a) {
                var signed = a.signerCount || 0;
                var needed = a.peopleNeeded || 0;
                var pct = needed > 0 ? Math.min(100, Math.round((signed / needed) * 100)) : 0;
                var projectTitle = a.Project ? a.Project.title : '';
                var projectId = a.Project ? a.Project.id : '';
                var projectScope = a.Project ? a.Project.scope : '';
                var projectLocation = a.Project ? a.Project.location : '';
                var projectLabels = a.Project ? (a.Project.labels || []) : [];
                var title = (a.translations && a.translations[lang] && a.translations[lang].title) || a.title || '';
                var desc = (a.translations && a.translations[lang] && a.translations[lang].contains) || a.contains || '';

                var badgesHtml = '';
                if ((a.skills && a.skills.length) || (a.tags && a.tags.length)) {
                    badgesHtml = '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:0.3rem">';
                    (a.skills || []).forEach(function(sk) {
                        var s = (typeof SKILLS !== 'undefined' && SKILLS) ? SKILLS[sk] : null;
                        badgesHtml += '<span class="action-tag-pill" style="background:#d4edda;color:#155724;border:1px solid #c3e6cb">' + (s ? s.icon + ' ' + skillName(s) : sk) + '</span>';
                    });
                    (a.tags || []).forEach(function(tg) {
                        badgesHtml += '<span class="action-tag-pill" style="background:#f5f0e0;color:#8B6914;border:1px solid #DDA965">' + escapeHtml(tg) + '</span>';
                    });
                    badgesHtml += '</div>';
                }

                var labelBadges = '';
                if (typeof getLabelBadges === 'function') {
                    labelBadges = getLabelBadges(projectLabels);
                }

                html += '<div class="project-card" style="display:flex;gap:0;align-items:stretch">';
                html += '<div class="vote-col" style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:42px;padding:0.3rem 0;gap:0.1rem;border-right:1px solid #eee;user-select:none">';
                html += '<span style="font-size:1.2rem">' + (a.isPaid ? '\ud83d\udcb0' : '\u26a1') + '</span>';
                html += '</div>';
                html += '<a href="' + basePath + avecLangue('/projets/' + projectId) + '" style="flex:1;cursor:pointer;padding:1.5rem 2rem 1.5rem 1rem;display:flex;justify-content:space-between;align-items:center;text-decoration:none;color:inherit" onclick="event.preventDefault();viewProject(\'' + projectId + '\')">';
                html += '<div class="project-info">';
                html += '<h3>' + escapeHtml(title) + '</h3>';
                html += '<p>' + escapeHtml(desc.substring(0, 120)) + (desc.length > 120 ? '...' : '') + '</p>';
                html += '<div style="font-size:0.78rem;color:var(--gold-dark);margin-top:0.3rem;font-weight:600">\u2192 ' + escapeHtml(projectTitle) + '</div>';
                html += badgesHtml;
                html += '</div>';
                html += '<div class="project-meta">';
                html += '<span class="card-scope-label">' + scopeLabel(projectScope, projectLocation) + '</span>';
                if (labelBadges) html += '<div style="display:flex;flex-wrap:wrap;gap:0.2rem">' + labelBadges + '</div>';
                if (a.isPaid) html += '<span style="display:inline-flex;align-items:center;gap:0.2rem;padding:2px 8px;border-radius:10px;font-size:0.72rem;font-weight:700;background:#d4edda;color:#155724;border:1px solid #c3e6cb">\ud83d\udcb0 R\u00e9mun\u00e9r\u00e9</span>';
                html += '<div class="card-bubble-wrap">';
                html += '<div class="card-bubble" style="background:' + (typeof colorForBubble === 'function' ? colorForBubble(pct/100).fill : '#ddd') + '">' + pct + '%</div>';
                html += '<span class="card-bubble-sub">(' + signed + '/' + needed + ')</span>';
                html += '</div>';
                html += '</div>';
                html += '</a>';
                html += '</div>';
            });

            document.getElementById('sa-results').innerHTML = html;
        }

