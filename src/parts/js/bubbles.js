
                function initBubbles() {
                    const container = window._bubbleCible || document.getElementById('bubble-container');
                    if (!container) return;
                    // Vitrine fermee : on ne charge meme pas les donnees du graphique
                    // (l'API repondrait 401). Le bloc d'accueil de remplacement est
                    // affiche par appliquerVitrine().
                    if (typeof vitrineAutorise === 'function' && !vitrineAutorise()) {
                        container.innerHTML = '';
                        return;
                    }
                    container.innerHTML = '';
                    loadBubbleProjects();
                }

                function colorForBubble(pct) {
                    // Palette: #728E9E(0%) → #8F879B(25%) → #B07D81(50%) → #D19F73(75%) → #E8C78B(100%)
                    var r = Math.max(0, Math.min(1, pct));
                    var stops = [
                        { pos: 0,    hex: '#728E9E', h: 201, s: 19, l: 53 },
                        { pos: 0.25, hex: '#8F879B', h: 264, s: 9,  l: 57 },
                        { pos: 0.50, hex: '#B07D81', h: 355, s: 24, l: 59 },
                        { pos: 0.75, hex: '#D19F73', h: 28,  s: 50, l: 64 },
                        { pos: 1.0,  hex: '#E8C78B', h: 39,  s: 63, l: 73 }
                    ];
                    // Find which segment we're in
                    var i = 0;
                    while (i < stops.length - 2 && stops[i+1].pos <= r) i++;
                    var a = stops[i], b = stops[i+1];
                    var t = (r - a.pos) / (b.pos - a.pos);
                    // Shortest path for hue (wrap around)
                    var dh = b.h - a.h;
                    if (dh > 180) dh -= 360;
                    else if (dh < -180) dh += 360;
                    var h = a.h + t * dh;
                    var s = a.s + t * (b.s - a.s);
                    var l = a.l + t * (b.l - a.l);
                    var fill = 'hsl('+Math.round(h)+','+Math.round(s)+'%,'+Math.round(l)+'%)';
                    var light = 'hsl('+Math.round(h)+','+Math.round(Math.max(0,s-5))+'%,'+Math.round(Math.min(100,l+8))+'%)';
                    var core = 'hsl('+Math.round(h)+','+Math.round(Math.min(100,s+5))+'%,'+Math.round(Math.max(0,l-10))+'%)';
                    return { fill: fill, light: light, core: core };
                }

                async function loadBubbleProjects() {
     const container = window._bubbleCible || document.getElementById('bubble-container');
                    if (!container) return;
            
                    try {
                        const res = await fetch(`${API}/project/bubbleData`, entetesSite());
                        const data = await res.json();
                        const projects = (data.allProjects || data.projects || data || []).filter(function(p) { return p.isPublished !== false; });

                        // Hierarchie : le seuil d'un projet PARENT vit dans ses sous-projets,
                        // pas dans ses propres actions (il n'en a souvent aucune). bubbleData
                        // est plat, on reconstitue l'arbre depuis parentProjectId puis on
                        // agrege la branche — meme regle que la liste des projets
                        // (getRollupThreshold, core.js). Sans ca, un parent sans action
                        // sortait a `needed: 0` et la bulle affichait « 0 / 0 ».
                        _buildProjectIndex(projects);
                        projects.forEach(function(p) { p.SubProjects = []; });
                        projects.forEach(function(p) {
                            var parent = p.parentProjectId && _projIndex[p.parentProjectId];
                            if (parent) parent.SubProjects.push({ id: p.id });
                        });
                
                        // Filter by scope (multi-select)
                        const filteredProjects = bubbleScopeFilter.includes('all') ? projects : projects.filter(p => bubbleScopeFilter.includes(p.scope));

                        // ⛔ UNE SEULE BULLE PAR BRANCHE — pas de double comptage.
                        // Le seuil d'un projet parent est DEJA la somme de ses sous-projets
                        // (getRollupThreshold, juste en dessous). Afficher en plus chaque
                        // sous-projet comme bulle a part entiere comptait donc deux fois la
                        // meme mobilisation sur l'accueil (mesure du 25 sept 2026 : 111 projets
                        // publies dont 63 sous-projets, jusqu'a 11 enfants sous un meme parent).
                        // ⛔ AUCUNE EXCEPTION POUR LES ORPHELINS. La regle precedente gardait
                        // l'enfant dont le parent n'est pas publie « pour qu'aucun projet ne
                        // disparaisse du graphique » : ces enfants s'affichaient donc comme des
                        // projets a part entiere (« Reboiser 15%... », « Restaurer le pH marin »)
                        // alors qu'ils font partie d'un projet plus grand. Le graphique ne montre
                        // plus que les racines ; un sous-projet ne s'atteint que par son parent,
                        // par lien direct ou par partage.
                        const branchRoots = filteredProjects.filter(function(p) {
                            return !p.parentProjectId;
                        });

                        const stats = branchRoots.map(p => {
                            // Seuil de la BRANCHE (propre + sous-projets) : un parent ne
                            // porte pas ses propres actions, son seuil vit en dessous.
                            const roll = getRollupThreshold(p);
                            const signers = roll.signers || 0;
                            const needed = roll.needed || 0;
                            const hasBranch = p.SubProjects.length > 0;
                            // 'toutes' (marche a deux cotes) : le serveur envoie `progress`
                            // (min des ratios) et signers/needed = le cote bloquant. Ce
                            // chiffre ne decrit que les actions PROPRES : sur un projet
                            // parent on garde le ratio de la branche. Defaut 'somme' :
                            // aucun projet existant ne change d'affichage.
                            const ratio = (!hasBranch && typeof p.progress === 'number')
                                ? p.progress
                                : (needed > 0 ? Math.min(1, signers / needed) : 0.5);
                            return { id: p.id, title: getTranslatedTitle(p), signers, needed, ratio, createdAt: p.createdAt || p.created_at || '' };
                        });
                
                        // Filter: show only projects in mobilization phase (ratio < 1)
                        const unlaunched = stats.filter(s => s.ratio < 1);
                        const _isMob = window.innerWidth <= 1500;
                        const MAX_BUBBLES = _isMob ? 12 : 21;
                        const LATEST_N = Math.round(MAX_BUBBLES * 11 / 21);
                        const NEAR_N = Math.round(MAX_BUBBLES * 16 / 21);
                        const selected = new Set();
                        const result = [];
                        const activePool = unlaunched;
                
                        [...activePool].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, LATEST_N).forEach(p => {
                            if (!selected.has(p.id)) { selected.add(p.id); result.push({...p, tag: "latest"}); }
                        });
                
                        const nearPool = activePool.filter(p => !selected.has(p.id));
                        [...nearPool].sort((a, b) => {
                            const da = a.ratio >= 1 ? 999 : Math.abs(1 - a.ratio);
                            const db = b.ratio >= 1 ? 999 : Math.abs(1 - b.ratio);
                            return da - db;
                        }).forEach(p => {
                            if (result.length < NEAR_N && !selected.has(p.id)) { selected.add(p.id); result.push({...p, tag: "near"}); }
                        });
                
                        const topPool = activePool.filter(p => !selected.has(p.id));
                        [...topPool].sort((a, b) => b.signers - a.signers).forEach(p => {
                            if (result.length < MAX_BUBBLES && !selected.has(p.id)) { selected.add(p.id); result.push({...p, tag: "top"}); }
                        });
                
                        for (let i = result.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            [result[i], result[j]] = [result[j], result[i]];
                        }
                        bubbleProjects = result;
                
                        const isMobile = _isMob; const MIN_R = 8, MAX_R = isMobile ? 55 : 110;

                        // Echelle d'origine : racine carree des engages, normalisee sur le plus
                        // engage DU FILTRE (c'est ce qui donnait des bulles lisibles et variees
                        // dans chaque filtre — « comme avant »).
                        // ⛔ Le plancher de 35 % ne sert QUE si AUCUN projet du filtre n'a
                        // d'engagement : sans lui, toutes les bulles tombent au minimum et
                        // l'accueil a l'air casse dans ce cas precis (signale).
                        // ⛔ Il ne doit JAMAIS s'appliquer aux engagements : applique aux engages,
                        // il gonflait un projet a 1 participant de 9 px a 44 px
                        // (« pourquoi des bulles aussi grosses pour un participant ? »,
                        // signale sur capture — 39 projets sur 111 ont 2 engages ou moins).
                        const PART_MINI = 0.35;
                        const aucunEngageDansLeFiltre = Math.max(0, ...bubbleProjects.map(p => p.signers || 0)) <= 0;
                        const maxRef = aucunEngageDansLeFiltre
                            ? Math.max(1, ...bubbleProjects.map(p => p.needed || 0))
                            : Math.max(1, ...bubbleProjects.map(p => p.signers || 0));

                        bubbleProjects = bubbleProjects.map(p => {
                            const valeur = aucunEngageDansLeFiltre ? (p.needed || 0) : (p.signers || 0);
                            const part = aucunEngageDansLeFiltre ? PART_MINI : 0;
                            p.r = MIN_R + (MAX_R - MIN_R) * (part + (1 - part) * Math.sqrt(Math.max(0, valeur) / maxRef));
                            return p;
                        });
                
                        // Create DOM elements
                        container.innerHTML = '';
                        const cw = container.offsetWidth || 800;
                        const ch = container.offsetHeight || 500;
                        const cx = cw / 2, cy = ch / 2;
                
                        let angle = 0, spiralR = 0;
                        const angleStep = Math.PI * (3 - Math.sqrt(5));
                
                        bubbleProjects.forEach((p, i) => {
                            let x = cx, y = cy;
                            if (i > 0) {
                                spiralR += (p.r + (bubbleProjects[i-1]?.r || p.r)) * (isMobile ? 0.55 : 0.35);
                                angle += angleStep;
                                // Adapt spread to container shape
                                var xSpread = cw > ch ? 3.0 : (cw / Math.max(ch, 1) < 0.7 ? 1.2 : 1.8);
                                var ySpread = cw > ch ? 0.35 : (cw / Math.max(ch, 1) < 0.7 ? 0.8 : 0.55);
                                // Mobile: invert to vertical oval
                                if (isMobile && cw < ch) { var _tmp = xSpread; xSpread = ySpread * 0.5; ySpread = _tmp * 3.0; }
                                x = cx + Math.cos(angle) * spiralR * xSpread;
                                y = cy + Math.sin(angle) * spiralR * ySpread;
                            }
                            p.x = Math.max(p.r, Math.min(cw - p.r, x)); p.y = Math.max(p.r, Math.min(ch - p.r, y));
                            p.vx = Math.random() * 0.3 - 0.15;
                            p.vy = Math.random() * 0.3 - 0.15;
                    
                            const colors = colorForBubble(p.ratio);
                            const d = p.r * 2;
                            const el = document.createElement('a');
                            el.className = 'bubble';
                            el.id = `bubble-${i}`;
                            if (p.id) el.href = basePath + avecLangue('/projets/' + p.id);
                            el.style.cssText = `left:${x - p.r}px;top:${y - p.r}px;width:${d}px;height:${d}px;background:${colors.fill};text-decoration:none;color:inherit;`;
                            el.onclick = (e) => { e.preventDefault(); if (p.id) viewProject(p.id); };
                            el.onmouseenter = function() {
                                if ('ontouchstart' in window) return;
                                var lbl = this.querySelector('.bubble-label');
                                if (!lbl) return;
                                var container = document.getElementById('bubble-container');
                                if (!container) return;
                                var cw = container.offsetWidth;
                                var bubbleCenterX = this.offsetLeft + this.offsetWidth / 2;
                                lbl.classList.remove('label-left', 'label-right');
                                if (bubbleCenterX < cw / 2) {
                                    lbl.classList.add('label-right');
                                } else {
                                    lbl.classList.add('label-left');
                                }
                                lbl.style.display = 'block';
                                // Le cote theorique ne suffit pas : un libelle large peut
                                // quand meme sortir de l'ecran. On mesure et on corrige.
                                var _lr = lbl.getBoundingClientRect();
                                if (_lr.left < 8) {
                                    lbl.classList.remove('label-left');
                                    lbl.classList.add('label-right');
                                } else if (_lr.right > window.innerWidth - 8) {
                                    lbl.classList.remove('label-right');
                                    lbl.classList.add('label-left');
                                }
                            };
                            el.onmouseleave = function() {
                                if ('ontouchstart' in window) return;
                                var lbl = this.querySelector('.bubble-label');
                                if (lbl) {
                                    lbl.style.display = 'none';
                                    lbl.classList.remove('label-left', 'label-right');
                                }
                            };
                            // Mobile touch: long press shows fixed toast at bottom, tap navigates
                            (function(bubbleEl, projId) {
                                var _touchTimer = null;
                                var _touchMoved = false;
                                var _toastShown = false;
                                bubbleEl.addEventListener('touchstart', function(e) {
                                    _touchMoved = false;
                                    _toastShown = false;
                                    _touchTimer = setTimeout(function() {
                                        if (_touchMoved) return;
                                        _toastShown = true;
                                        var old = document.getElementById('_bubble-toast');
                                        if (old) old.remove();
                                        var isDark = document.body.classList.contains('dark-theme');
                                        var toast = document.createElement('div');
                                        toast.id = '_bubble-toast';
                                        toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:9999;border-radius:12px;padding:12px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.3);max-width:85vw;text-align:center;font-size:0.85rem;cursor:pointer;'
                                            + 'background:' + (isDark ? 'rgba(30,30,60,0.96)' : 'rgba(255,255,255,0.96)') + ';'
                                            + 'color:' + (isDark ? '#e0e0e0' : '#2c1f0e') + ';'
                                            + 'border:1px solid ' + (isDark ? '#444' : '#ddd') + ';';
                                        var titleEl = bubbleEl.querySelector('.bl-title');
                                        var statsEl = bubbleEl.querySelector('.bl-stats');
                                        toast.textContent = '';
                                        var d1 = document.createElement('div');
                                        d1.style.cssText = 'font-weight:600;margin-bottom:4px;color:' + (isDark ? '#fff' : '#2c1f0e');
                                        d1.textContent = titleEl ? titleEl.textContent : '';
                                        var d2 = document.createElement('div');
                                        d2.style.cssText = 'font-size:0.8rem;opacity:0.7;color:' + (isDark ? '#ccc' : 'rgba(44,31,14,0.7)');
                                        d2.textContent = statsEl ? statsEl.textContent : '';
                                        toast.appendChild(d1);
                                        toast.appendChild(d2);
                                        toast.addEventListener('click', function(e) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            toast.remove();
                                            if (projId) viewProject(projId);
                                        });
                                        document.body.appendChild(toast);
                                        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 4000);
                                    }, 400);
                                }, { passive: true });
                                bubbleEl.addEventListener('touchmove', function() { _touchMoved = true; clearTimeout(_touchTimer); });
                                bubbleEl.addEventListener('touchend', function(e) {
                                    clearTimeout(_touchTimer);
                                    if (_toastShown) { e.preventDefault(); e.stopPropagation(); }
                                }, { passive: false });
                            })(el, p.id);
                    
                            // Label
                            const label = document.createElement('div');
                            label.className = 'bubble-label';
                            label.innerHTML = `<div class="bl-title">${escapeHtml(p.title)} <span class="bl-tag">${p.tag === 'latest' ? '🆕' : p.tag === 'near' ? '🎯' : '🔥'}</span></div><div class="bl-stats">${Math.round(p.signers)} / ${p.needed} ${t('home.bubble-engaged')}`;
                            el.appendChild(label);
                    
                            container.appendChild(el);
                            p.el = el;
                        });
                
                        animateBubbles();
                    } catch (e) {
                        console.log('Bubble load error:', e);
                    }
                }

                function animateBubbles() {
                    const container = document.getElementById('bubble-container');
                    if (!container) return;
                    const w = container.offsetWidth;
                    const h = container.offsetHeight;
                    const cx = w / 2, cy = h / 2;
                    const _mob = window.innerWidth <= 1500;
                    const GAP = _mob ? 6 : 15;
                    const gPullX = _mob ? 0.00003 : 0.000002;
                    const gPullY = _mob ? 0.000001 : 0.000025;
            
                    for (const b of bubbleProjects) {
                        b.vx += (cx - b.x) * gPullX;
                        b.vy += (cy - b.y) * gPullY;
                        const spd = Math.sqrt(b.vx*b.vx + b.vy*b.vy);
                        if (spd > 0.15) { b.vx *= 0.15/spd; b.vy *= 0.15/spd; }
                        b.x += b.vx; b.y += b.vy;
                        if (b.x - b.r < 0) { b.x = b.r; b.vx *= -1; }
                        if (b.x + b.r > w) { b.x = w - b.r; b.vx *= -1; }
                        if (b.y - b.r < 0) { b.y = b.r; b.vy *= -1; }
                        if (b.y + b.r > h) { b.y = h - b.r; b.vy *= -1; }
                    }
            
                    for (let i = 0; i < bubbleProjects.length; i++) {
                        for (let j = i + 1; j < bubbleProjects.length; j++) {
                            const a = bubbleProjects[i], b = bubbleProjects[j];
                            const dx = a.x - b.x, dy = a.y - b.y;
                            const dist = Math.sqrt(dx*dx + dy*dy);
                            const minDist = a.r + b.r + GAP;
                            if (dist < minDist && dist > 0.01) {
                                const overlap = (minDist - dist) / 2;
                                const nx = dx / dist, ny = dy / dist;
                                a.x += nx * overlap; a.y += ny * overlap;
                                b.x -= nx * overlap; b.y -= ny * overlap;
                            }
                        }
                    }
            
                    for (const b of bubbleProjects) {
                        b.x = Math.max(b.r, Math.min(w - b.r, b.x));
                        b.y = Math.max(b.r, Math.min(h - b.r, b.y));
                        if (b.el) {
                            b.el.style.left = (b.x - b.r) + 'px';
                            b.el.style.top = (b.y - b.r) + 'px';
                        }
                    }
            
                    bubbleAnimId = requestAnimationFrame(animateBubbles);
                }


        // ========== PROJECT SIGNERS MODAL ==========
