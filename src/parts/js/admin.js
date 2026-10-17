
        // ---------- Pages internes chargees a la demande ----------
        // Le tableau de bord (/admin) et « Comment le site est construit »
        // (/admin/stack) ne sont PLUS dans le HTML public : leur texte n'a
        // aucune raison d'etre servi a tous les visiteurs ni d'etre indexe.
        // Il est recupere a l'ouverture de la route, puis garde en memoire.
        var _pageInterneCache = {};
        var PAGES_INTERNES = { 'admin': 'pages/admin.html', 'admin-stack': 'pages/admin-stack.html' };
        var PAGES_INTERNES_TEMOIN = { 'admin': 'adm-wrap', 'admin-stack': 'st-wrap' };

        function pageInterneCharger(cle, conteneurId, rendre) {
            var el = document.getElementById(conteneurId);
            if (!el || !PAGES_INTERNES[cle]) return;
            var etat = el.getAttribute('data-page-interne');
            if (etat === 'chargee') { rendre(); return; }
            if (etat === 'chargement') return;
            el.setAttribute('data-page-interne', 'chargement');
            var _b = (typeof basePath !== 'undefined' && basePath) || '';
            var poser = function (texte) {
                el.innerHTML = texte;
                el.setAttribute('data-page-interne', 'chargee');
                rendre();
            };
            if (_pageInterneCache[cle]) { poser(_pageInterneCache[cle]); return; }
            fetch(_b + '/' + PAGES_INTERNES[cle], { credentials: 'omit' })
                .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
                .then(function (t) {
                    // Garde-fou : ne jamais injecter autre chose que la page attendue
                    // (une coquille SPA servie par le fallback ne doit pas passer).
                    if (t.indexOf(PAGES_INTERNES_TEMOIN[cle]) === -1) throw new Error('contenu inattendu');
                    _pageInterneCache[cle] = t;
                    poser(t);
                })
                .catch(function (e) {
                    el.removeAttribute('data-page-interne');
                    el.innerHTML = '<div style="max-width:760px;margin:2rem auto;padding:0 1.5rem">' +
                        '<h1 style="font-size:22px">Contenu indisponible</h1>' +
                        '<p style="color:var(--gray)">Cette page interne n\'a pas pu etre chargee (' +
                        admEsc(e && e.message ? e.message : e) + ').</p></div>';
                });
        }

        function admKey() { try { return localStorage.getItem(ADM_STORAGE_KEY) || ''; } catch (e) { return ''; } }
        function admEsc(s) {
            return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
            });
        }
        function admN(v) { try { return Number(v || 0).toLocaleString('fr-CA'); } catch (e) { return String(v || 0); } }
        function admDate(v) {
            if (!v) return '—';
            try { return new Date(v).toLocaleString('fr-CA', { dateStyle: 'medium', timeStyle: 'short' }); }
            catch (e) { return String(v).slice(0, 16).replace('T', ' '); }
        }
        function admCard(n, l) { return '<div class="adm-card"><div class="n">' + admEsc(n) + '</div><div class="l">' + admEsc(l) + '</div></div>'; }
        function admNavigateur(ua) {
            if (!ua) return '—';
            var s = String(ua);
            var nav = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox'
                : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'autre';
            var os = /Windows/.test(s) ? 'Windows' : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Android/.test(s) ? 'Android'
                : /iPhone|iPad/.test(s) ? 'iOS' : /Linux/.test(s) ? 'Linux' : '?';
            return nav + ' / ' + os + (/Mobi|Android|iPhone|iPad/.test(s) ? ' (mobile)' : '');
        }

        function admOuvrir() {
            var inp = document.getElementById('adm-key-input');
            var err = document.getElementById('adm-gate-err');
            var v = inp ? String(inp.value || '').trim() : '';
            if (!v) { if (err) err.textContent = 'Entre la clé.'; return; }
            try { localStorage.setItem(ADM_STORAGE_KEY, v); } catch (e) {}
            if (err) err.textContent = '';
            initAdminPage();
        }

        function admOublier() {
            try { localStorage.removeItem(ADM_STORAGE_KEY); } catch (e) {}
            var g = document.getElementById('adm-gate'), c = document.getElementById('adm-content');
            if (g) g.style.display = 'block';
            if (c) c.style.display = 'none';
        }

        // ---------- Interrupteur « vitrine publique » ----------
        // Un seul bouton, dans le tableau de bord, qui commande d'un coup le
        // graphique d'accueil, la liste des projets, la recherche et le contenu du
        // sitemap. L'etat vit en base (table Settings, cote backend) : la bascule
        // est immediate, sans redeploiement.
        function admVitrineRendre(v) {
            var zone = document.getElementById('adm-vitrine');
            if (!zone) return;
            var ouvert = !v || v.vitrine_publique !== false;
            var quand = (v && v.maj_le) ? admDate(v.maj_le) : null;
            var cadre = 'padding:16px;border-radius:10px;border:2px solid ' + (ouvert ? 'var(--gold)' : '#e74c3c') +
                        ';background:' + (ouvert ? 'var(--warm-2)' : '#fdecea');
            zone.innerHTML =
                '<div style="' + cadre + '">' +
                '<div style="margin-bottom:12px">' +
                (ouvert
                    ? 'Vitrine <strong>ouverte</strong> : le graphique d\'accueil, la liste des projets et la recherche sont publics.'
                    : 'Vitrine <strong>fermée</strong> : le graphique d\'accueil, la liste des projets et la recherche ne sont plus publics, et le sitemap cesse de publier les fiches projet. Un visiteur qui arrive par un lien partagé ne voit que son projet.') +
                '</div>' +
                '<button class="adm-btn" id="adm-vitrine-btn">' + (ouvert ? 'Fermer la vitrine' : 'Ouvrir la vitrine') + '</button>' +
                // Apercu visiteur : indispensable pour verifier le resultat, la cle
                // d'administration donnant par ailleurs la vue complete.
                '<button class="adm-btn" id="adm-apercu-btn" style="margin-left:10px;background:' +
                    (apercuVisiteurActif() ? '#27ae60' : '#8c7b6b') + '">' +
                    (apercuVisiteurActif() ? 'Revenir à la vue complète' : 'Voir comme un visiteur') + '</button>' +
                // Deux raccourcis pour verifier ce que voit un visiteur, sans
                // quitter le tableau de bord. Ouverts dans un nouvel onglet : la
                // cle d'administration y est deja presente, donc ces deux pages
                // s'affichent en entier meme vitrine fermee.
                '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">' +
                '<a class="adm-btn" style="text-decoration:none" target="_blank" rel="noopener" href="' + basePath + avecLangue('/') + '">Voir la page d\'accueil</a>' +
                '<a class="adm-btn" style="text-decoration:none" target="_blank" rel="noopener" href="' + basePath + avecLangue('/projects') + '">Rechercher un projet</a>' +
                '</div>' +
                '<div style="font-size:12px;color:var(--gray);margin-top:10px">' +
                (quand ? 'Dernière bascule : ' + admEsc(quand) + (v.maj_par ? ' (' + admEsc(v.maj_par) + ')' : '')
                       : 'Aucune bascule enregistrée : la vitrine est ouverte depuis la mise en service.') +
                '</div>' +
                '<div id="adm-vitrine-err" class="adm-err"></div>' +
                '</div>';
            var b = document.getElementById('adm-vitrine-btn');
            if (b) b.addEventListener('click', function () { admVitrineBasculer(!ouvert, b); });
            var ap = document.getElementById('adm-apercu-btn');
            if (ap) ap.addEventListener('click', function () { basculerApercuVisiteur(!apercuVisiteurActif()); });
        }

        function admVitrineBasculer(valeur, bouton) {
            if (!valeur) {
                var ok = window.confirm('Fermer la vitrine publique ?\n\nLe graphique d\'accueil, la liste des projets et la recherche ne seront plus publics. Les moteurs de recherche cesseront de recevoir les fiches projet.');
                if (!ok) return;
            }
            var err = document.getElementById('adm-vitrine-err');
            if (err) err.textContent = '';
            if (bouton) { bouton.disabled = true; bouton.textContent = 'Bascule…'; }
            fetch(API + '/admin/settings', {
                method: 'PATCH',
                headers: { 'x-admin-key': admKey(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ vitrine_publique: valeur })
            })
                .then(function (r) {
                    return r.json().then(function (d) { return { code: r.status, d: d }; });
                })
                .then(function (res) {
                    if (res.code !== 200) throw new Error((res.d && res.d.error) || ('HTTP ' + res.code));
                    admVitrineRendre(res.d);
                    // L'interface suit tout de suite, sans recharger la page.
                    if (typeof vitrineOuverte !== 'undefined') vitrineOuverte = res.d.vitrine_publique !== false;
                    if (typeof appliquerVitrine === 'function') appliquerVitrine();
                })
                .catch(function (e) {
                    var zone = document.getElementById('adm-vitrine-err');
                    if (zone) zone.textContent = 'Bascule impossible : ' + (e && e.message ? e.message : e);
                    if (bouton) { bouton.disabled = false; bouton.textContent = valeur ? 'Ouvrir la vitrine' : 'Fermer la vitrine'; }
                });
        }

        // ---------- Apercu interne (graphique + recherche) ----------
        // ⛔ Ces deux blocs doivent marcher VITRINE FERMEE : la cle est donc
        // envoyee explicitement (window._apiAdminToujours), sans quoi les routes
        // repondent 401 et les blocs restent vides.
        async function admApercuInterne() {
            window._apiAdminToujours = true;
            try {
                var zone = document.getElementById('adm-apercu-graphique');
                if (zone) {
                    zone.innerHTML = '<div class="adm-foot" style="padding:10px">chargement…</div>';
                    window._bubbleCible = zone;
                    if (typeof loadBubbleProjects === 'function') await loadBubbleProjects();
                }
            } catch (e) {
                var z = document.getElementById('adm-apercu-graphique');
                if (z) z.innerHTML = '<div class="adm-foot" style="padding:10px">graphique indisponible : ' + admEsc(e && e.message ? e.message : e) + '</div>';
            } finally {
                window._bubbleCible = null;
            }
            try {
                var r = await fetch(API + '/project/actions/search', entetesSite());
                var d = await r.json();
                window._admActions = d.actions || [];
                admActionsRendre('');
                var f = document.getElementById('adm-filtre-actions');
                if (f && !f._admBound) {
                    f._admBound = true;
                    f.addEventListener('input', function () { admActionsRendre(f.value); });
                }
            } catch (e) {
                var l = document.getElementById('adm-actions-liste');
                if (l) l.innerHTML = '<div class="adm-foot">liste indisponible : ' + admEsc(e && e.message ? e.message : e) + '</div>';
            }
            window._apiAdminToujours = false;
        }

        function admActionsRendre(filtre) {
            var zone = document.getElementById('adm-actions-liste');
            if (!zone) return;
            var f = String(filtre || '').toLowerCase();
            var toutes = window._admActions || [];
            var liste = toutes.filter(function (a) {
                if (!f) return true;
                var projet = a.Project ? (a.Project.title || '') : '';
                return ((a.title || '') + ' ' + projet + ' ' + (a.contains || '')).toLowerCase().indexOf(f) >= 0;
            });
            var lignes = liste.slice(0, 150).map(function (a) {
                var projet = a.Project ? (a.Project.title || '') : '';
                var seuil = admN(a.signerCount || 0) + ' / ' + admN(a.peopleNeeded || 0);
                return '<tr><td>' + admEsc(projet) + '</td><td>' + admEsc(a.title) + '</td><td>' + admEsc(seuil) + '</td></tr>';
            }).join('');
            zone.innerHTML =
                '<div class="adm-foot">' + admEsc(admN(liste.length)) + ' action(s)' +
                (liste.length > 150 ? ' — les 150 premières sont affichées, affine le filtre' : '') + '</div>' +
                '<table><thead><tr><th>Projet</th><th>Action</th><th>Engagés / seuil</th></tr></thead><tbody>' +
                (lignes || '<tr><td colspan="3">Aucune action.</td></tr>') + '</tbody></table>';
        }

        function initAdminPage() {
            // page interne : on demande aux moteurs de recherche de l'ignorer
            try {
                if (window.location.pathname.indexOf('/admin') === 0 && !document.querySelector('meta[name="robots"][data-admin]')) {
                    var m = document.createElement('meta');
                    m.setAttribute('name', 'robots');
                    m.setAttribute('content', 'noindex, nofollow');
                    m.setAttribute('data-admin', '1');
                    document.head.appendChild(m);
                }
            } catch (e) {}
            pageInterneCharger('admin', 'page-admin', initAdminPageRendre);
        }

        function initAdminPageRendre() {
            var gate = document.getElementById('adm-gate');
            var content = document.getElementById('adm-content');
            var key = admKey();
            if (!gate || !content) return;
            // boutons (une seule fois)
            var openBtn = document.getElementById('adm-open-btn');
            if (openBtn && !openBtn._admBound) { openBtn._admBound = true; openBtn.addEventListener('click', admOuvrir); }
            var inp = document.getElementById('adm-key-input');
            if (inp && !inp._admBound) {
                inp._admBound = true;
                inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') admOuvrir(); });
            }
            var fg = document.getElementById('adm-forget-btn');
            if (fg && !fg._admBound) { fg._admBound = true; fg.addEventListener('click', admOublier); }

            if (!key) { gate.style.display = 'block'; content.style.display = 'none'; return; }
            gate.style.display = 'none';
            content.style.display = 'block';

            var h = { 'x-admin-key': key };
            Promise.all([
                fetch(API + '/admin/overview', { headers: h }).then(function (r) { return r.status === 401 ? { _refus: true } : r.json(); }),
                fetch(API + '/admin/real-users', { headers: h }).then(function (r) { return r.status === 401 ? { _refus: true, utilisateurs: [] } : r.json(); }),
                fetch(API + '/admin/ips', { headers: h }).then(function (r) { return r.status === 401 ? { _refus: true, adresses: [] } : r.json(); }),
                fetch(API + '/admin/bots', { headers: h }).then(function (r) { return r.status === 401 ? { _refus: true, bots: [] } : r.json(); }),
                fetch(API + '/admin/settings', { headers: h }).then(function (r) { return r.status === 401 ? { _refus: true } : r.json(); })
            ]).then(function (res) {
                var o = res[0], u = res[1], ip = res[2], bo = res[3];
                if (o && o._refus) {
                    try { localStorage.removeItem(ADM_STORAGE_KEY); } catch (e) {}
                    gate.style.display = 'block';
                    content.style.display = 'none';
                    var err = document.getElementById('adm-gate-err');
                    if (err) err.textContent = 'Clé refusée par le serveur.';
                    return;
                }
                var c = '';
                c += admCard(admN(o.comptes.reels), 'comptes réels');
                c += admCard(admN(o.comptes.marques_bot), 'comptes marqués bot');
                c += admCard(admN(o.connexions.sept_derniers_jours), 'connexions · 7 jours');
                c += admCard(admN(o.comptes.total), 'comptes au total');
                c += admCard(admN(o.projets.publies) + ' / ' + admN(o.projets.total), 'projets publiés');
                c += admCard(admN(o.projets.lances), 'projets lancés');
                c += admCard(admN(o.engagements.valides) + ' / ' + admN(o.engagements.total), 'engagements validés');
                c += admCard(admN(o.actions.seuils_incoherents) + ' / ' + admN(o.actions.total), 'seuils à revoir');
                document.getElementById('adm-cards').innerHTML = c;
                admVitrineRendre(res[4]);
                admApercuInterne();

                var lignes = (u.utilisateurs || []).map(function (x) {
                    var idDet = 'adm-det-' + x.id;
                    var liste = x.connexions || [];
                    var det = liste.map(function (k) {
                        return '<tr><td>' + admEsc(admDate(k.quand)) + '</td><td>' + admEsc(k.ip || '—') +
                            '</td><td>' + admEsc(k.methode || '—') + '</td><td>' + admEsc(admNavigateur(k.navigateur)) + '</td></tr>';
                    }).join('');
                    var bouton = liste.length
                        ? '<a href="#" class="adm-lien" data-cible="' + idDet + '">voir les ' + liste.length + '</a>'
                        : '<span style="color:var(--gray)">aucune pour l\'instant</span>';
                    return '<tr><td>' + admEsc(x.nom) + (x.marque_bot ? ' <span class="adm-tag">bot</span>' : '') +
                        '</td><td>' + admEsc(x.email) + '</td><td>' + admEsc(admDate(x.inscrit_le)) +
                        '</td><td>' + admEsc(x.code_postal || '—') + '</td><td>' + admEsc(x.langue || '—') +
                        '</td><td>' + (x.credibilite === null || x.credibilite === undefined ? '—' : admEsc(Number(x.credibilite).toFixed(2))) +
                        '</td><td>' + admEsc(admN(x.projets)) + ' projet(s) · ' + admEsc(admN(x.engagements)) + ' engagement(s)' +
                        (x.equipe ? ' <span class="adm-tag">équipe</span>' : '') +
                        '</td><td>' + bouton + '</td></tr>' +
                        '<tr class="adm-det" id="' + idDet + '" style="display:none"><td colspan="8">' +
                        (det ? '<table style="margin:4px 0"><thead><tr><th>Connexion</th><th>Adresse IP</th><th>Moyen</th><th>Appareil</th></tr></thead><tbody>' + det + '</tbody></table>'
                             : '<span style="color:var(--gray)">Aucune connexion enregistrée. Le suivi commence à la mise en service de cette page : l\'historique antérieur n\'existe pas.</span>') +
                        '</td></tr>';
                }).join('');
                document.getElementById('adm-users').innerHTML =
                    '<table><thead><tr><th>Nom</th><th>Courriel</th><th>Inscrit le</th><th>Code postal</th><th>Langue</th><th>Crédibilité</th><th>Activité</th><th>Connexions</th></tr></thead><tbody>' +
                    (lignes || '<tr><td colspan="8">Aucun compte réel pour le moment.</td></tr>') + '</tbody></table>';

                Array.prototype.forEach.call(document.querySelectorAll('#adm-users .adm-lien'), function (a) {
                    a.addEventListener('click', function (ev) {
                        ev.preventDefault();
                        var ligne = document.getElementById(a.getAttribute('data-cible'));
                        if (ligne) ligne.style.display = (ligne.style.display === 'none' ? 'table-row' : 'none');
                    });
                });

                var lignesIp = (ip.adresses || []).map(function (a) {
                    var ou = a.local ? 'Réseau local'
                        : ([a.ville, a.region, a.pays].filter(Boolean).join(' / ')
                           || (a.inconnue ? 'non localisée' : '—'));
                    return '<tr><td>' + admEsc(a.ip) + '</td><td>' + admEsc(ou) + '</td><td>' + admEsc(admN(a.connexions)) +
                        '</td><td>' + admEsc(a.membres_noms || '—') + '</td><td>' + admEsc(admDate(a.premier)) +
                        '</td><td>' + admEsc(admDate(a.dernier)) + '</td></tr>';
                }).join('');
                document.getElementById('adm-ips').innerHTML =
                    '<table><thead><tr><th>Adresse IP</th><th>Localisation (approximative)</th><th>Connexions</th><th>Membre(s)</th><th>Première</th><th>Dernière</th></tr></thead><tbody>' +
                    (lignesIp || '<tr><td colspan="6">Aucune connexion enregistrée pour le moment.</td></tr>') + '</tbody></table>';

                var lignesBot = (bo.bots || []).map(function (b) {
                    return '<tr><td>' + admEsc(b.nom) + '</td><td>' + admEsc(b.email) + '</td><td>' +
                        (b.credibilite === null || b.credibilite === undefined ? '—' : admEsc(Number(b.credibilite).toFixed(2))) +
                        '</td><td>' + admEsc(admDate(b.inscrit_le)) + '</td><td>' + admEsc(admN(b.projets)) +
                        '</td><td>' + admEsc(admN(b.engagements)) + '</td></tr>';
                }).join('');
                document.getElementById('adm-bots').innerHTML =
                    '<table><thead><tr><th>Nom affiché</th><th>Courriel</th><th>Crédibilité</th><th>Inscrit le</th><th>Projets</th><th>Engagements</th></tr></thead><tbody>' +
                    (lignesBot || '<tr><td colspan="6">Aucun compte marqué bot.</td></tr>') + '</tbody></table>' +
                    '<div class="adm-foot">Ces comptes portent le marqueur « bot » en base ; ils servent à peupler la plateforme et restent distincts des vrais inscrits.</div>';

                var bouton = document.getElementById('adm-bots-toggle');
                if (bouton && !bouton._admBound) {
                    bouton._admBound = true;
                    bouton.addEventListener('click', function () {
                        var zone = document.getElementById('adm-bots');
                        var ouvert = zone.style.display !== 'none';
                        zone.style.display = ouvert ? 'none' : 'block';
                        bouton.textContent = ouvert ? 'afficher la liste' : 'masquer la liste';
                    });
                }

                document.getElementById('adm-more').innerHTML =
                    '<table><tbody>' +
                    '<tr><th>Connexions enregistrées</th><td>' + admEsc(admN(o.connexions.total)) + ' au total · ' +
                        admEsc(admN(o.connexions.sept_derniers_jours)) + ' sur 7 jours · ' +
                        admEsc(admN(o.connexions.membres_distincts)) + ' membre(s) distinct(s) · ' +
                        admEsc(admN(o.connexions.ips_distinctes)) + ' adresse(s) IP</td></tr>' +
                    '<tr><th>Comptes marqués bot</th><td>' + admEsc(admN(o.comptes.marques_bot)) + ' (dont ' +
                        admEsc(admN(o.comptes.bots_dans_jeu_de_donnees)) + ' dans le jeu de données, ' +
                        admEsc(admN(o.comptes.bots_hors_jeu_de_donnees)) + ' hors jeu de données)</td></tr>' +
                    '<tr><th>Comptes réels sans activité</th><td>' + admEsc(admN(o.comptes.reels_sans_activite)) +
                        ' (ni projet ni engagement — à surveiller, sans conclusion possible)</td></tr>' +
                    '<tr><th>Comptes réels à crédibilité basse</th><td>' + admEsc(admN(o.comptes.reels_credibilite_basse)) + '</td></tr>' +
                    '<tr><th>Projets avec parent</th><td>' + admEsc(admN(o.projets.avec_parent)) + '</td></tr>' +
                    '<tr><th>Actions</th><td>' + admEsc(admN(o.actions.total)) + '</td></tr>' +
                    '<tr><th>Engagements réalisés</th><td>' + admEsc(admN(o.engagements.realises)) + '</td></tr>' +
                    '<tr><th>Comptes générés (jeu de données)</th><td>' + admEsc(admN(o.comptes.generes)) + '</td></tr>' +
                    '<tr><th>Dernier inscrit réel</th><td>' +
                        (o.dernier_inscrit_reel ? admEsc(o.dernier_inscrit_reel.nom) + ' — ' + admEsc(o.dernier_inscrit_reel.email) + ' (' + admEsc(admDate(o.dernier_inscrit_reel.inscrit_le)) + ')' : '—') +
                    '</td></tr></tbody></table>';

                document.getElementById('adm-foot').textContent = 'Données lues à ' + admDate(o.genere_le) + '.';
            }).catch(function (e) {
                document.getElementById('adm-cards').innerHTML = '<div class="adm-card"><div class="n">!</div><div class="l">lecture impossible</div></div>';
                document.getElementById('adm-foot').textContent = 'Erreur de lecture : ' + e;
            });
        }

        // ---------- Comment le site est construit (/admin/stack) ----------
        var ST_DONNEES = null;
