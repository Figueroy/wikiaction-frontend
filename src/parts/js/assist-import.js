        /* ---------------------------------------------------------------
           Assistance a la creation de projet.

           Principe : la personne decrit son idee en une phrase, Wikiaction
           prepare une consigne a coller dans l'assistant qu'elle utilise deja
           (ChatGPT, Claude, Gemini, Mistral...), elle rapporte la reponse, et le
           formulaire est prerempli. Elle relit ensuite chaque etape.

           Pourquoi ainsi, et pas un modele integre : aucun appel reseau, aucune
           cle, aucun cout d'inference, aucune dependance a un fournisseur. La
           fonction survit donc a la disparition du fondateur comme a celle d'une
           API, ce qui est exactement ce qu'on cherche pour un outil destine a
           durer.

           Regle non negociable : un brouillon est TOUJOURS relu champ par champ
           avant d'entrer dans le formulaire. Un nombre de personnes invente par
           un modele ne doit jamais devenir un seuil sans qu'un humain l'ait vu.
           --------------------------------------------------------------- */
        (function () {
            var MAX_TEXTE = 5000;   // au-dela, ce n'est plus un brouillon
            var MAX_ACTIONS = 20;
            var MODELE = {
                titre: '', probleme: '', solution: '', justification: '',
                actions: [{ titre: '', description: '', personnes: null }]
            };
            var CHAMPS = ['titre', 'probleme', 'solution', 'justification'];
            var CIBLES = ['proj-title', 'proj-description', 'proj-solution', 'proj-mobilization'];
            var CLE_CHAMP = ['assist.f-title', 'assist.f-problem', 'assist.f-solution', 'assist.f-threshold'];
            var EXEMPLE = {
                titre: 'Une permanence de réparation le samedi',
                probleme: 'Des voisins ont des objets à réparer mais aucun lieu ni outil partagé.',
                solution: 'Ouvrir une permanence de réparation un samedi par mois, en binôme.',
                justification: 'Hypothèse à vérifier : deux binômes suffisent pour se relayer sans s\'épuiser.',
                actions: [{
                    titre: 'Tenir la permanence de réparation',
                    description: 'Accueillir les voisins et les aider à réparer leurs objets, à deux.',
                    personnes: 4
                }]
            };

            function el(id) { return document.getElementById('assist-' + id); }
            function dire(msg) { var z = el('status'); if (z) z.textContent = msg || ''; }

            function texte(v) {
                if (typeof v !== 'string' || !v.trim() || v.length > MAX_TEXTE || /[<>]/.test(v)) {
                    throw new Error(t('assist.bad-text'));
                }
                return v.trim();
            }

            function verifierBrouillon(p) {
                if (!p || !Array.isArray(p.actions) || !p.actions.length || p.actions.length > MAX_ACTIONS) {
                    throw new Error(t('assist.bad-count'));
                }
                var propre = {};
                CHAMPS.forEach(function (k) { propre[k] = texte(p[k]); });
                propre.actions = p.actions.map(function (a) {
                    var n = a ? a.personnes : null;
                    if (n !== null && (typeof n !== 'number' || !isFinite(n) || n < 1 || Math.floor(n) !== n)) {
                        throw new Error(t('assist.bad-people'));
                    }
                    return { titre: texte(a.titre), description: texte(a.description), personnes: n };
                });
                return propre;
            }

            function lireJson(brut) {
                var s = String(brut || '').trim().replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '');
                try { return JSON.parse(s); }
                catch (e) { throw new Error(t('assist.bad-json')); }
            }

            /* Un champ visible par valeur du brouillon, modifiable avant l'insertion. */
            function champ(etiquette, valeur, type) {
                var boite = document.createElement('label');
                boite.className = 'assist-field';
                var nom = document.createElement('span');
                nom.textContent = etiquette;
                var entree = document.createElement(type === 'long' ? 'textarea' : 'input');
                if (type === 'nombre') { entree.type = 'number'; entree.min = '1'; entree.placeholder = '?'; }
                entree.value = valeur === null || valeur === undefined ? '' : valeur;
                boite.appendChild(nom);
                boite.appendChild(entree);
                el('fields').appendChild(boite);
                return function () {
                    if (type === 'nombre') return entree.value === '' ? null : Number(entree.value);
                    return entree.value;
                };
            }

            var relire = null;

            function afficherRevue(p) {
                el('fields').textContent = '';
                var lireChamps = CHAMPS.map(function (k, i) {
                    return champ(t(CLE_CHAMP[i]), p[k], i === 0 ? 'court' : 'long');
                });
                var lireActions = p.actions.map(function (a, i) {
                    return [
                        champ(t('assist.f-action', { n: i + 1 }), a.titre, 'court'),
                        champ(t('assist.f-desc'), a.description, 'long'),
                        champ(t('assist.f-people'), a.personnes, 'nombre')
                    ];
                });
                relire = function () {
                    return verifierBrouillon({
                        titre: lireChamps[0](), probleme: lireChamps[1](),
                        solution: lireChamps[2](), justification: lireChamps[3](),
                        actions: lireActions.map(function (g) {
                            return { titre: g[0](), description: g[1](), personnes: g[2]() };
                        })
                    });
                };
                el('review-zone').hidden = false;
                var premier = el('fields').querySelector('input, textarea');
                if (premier) premier.focus();
            }

            /* Insere le brouillon relu dans le formulaire existant, sans publier. */
            function appliquer(p) {
                if (window._cpEditingProjectId || (typeof cpActionLines !== 'undefined' && cpActionLines.length)) {
                    toast(t('assist.busy'), 'error');
                    return;
                }
                var occupe = CIBLES.some(function (id) {
                    var z = document.getElementById(id);
                    return z && z.value.trim();
                });
                if (occupe) { toast(t('assist.busy'), 'error'); return; }

                CIBLES.forEach(function (id, i) {
                    var z = document.getElementById(id);
                    if (z) z.value = p[CHAMPS[i]];
                });
                if (typeof cpAddActionLine === 'function') {
                    p.actions.forEach(function (a) {
                        cpAddActionLine();
                        var ligne = cpActionLines[cpActionLines.length - 1];
                        ligne.title = a.titre;
                        ligne.desc = a.description;
                        ligne.peopleNeeded = a.personnes === null ? 0 : a.personnes;
                    });
                }
                if (typeof cpGoToProjectStep === 'function') cpGoToProjectStep(1);
                if (typeof cpRefreshCounters === 'function') cpRefreshCounters();
                var bloc = document.getElementById('assist-import');
                if (bloc) bloc.open = false;
                toast(t('assist.applied'), 'success');
            }

            function brancher() {
                var bloc = document.getElementById('assist-import');
                if (!bloc || bloc.dataset.branche) return;
                bloc.dataset.branche = '1';

                var copier = el('copy');
                if (copier) copier.addEventListener('click', function () {
                    var idee = el('idea').value.trim();
                    if (!idee) { el('idea').focus(); dire(t('assist.need-idea')); return; }
                    var sortie = el('prompt');
                    sortie.value = t('assist.prompt', { modele: JSON.stringify(MODELE), idee: idee });
                    sortie.hidden = false;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(sortie.value).then(function () {
                            dire(t('assist.copied'));
                        }).catch(function () {
                            sortie.select(); dire(t('assist.copy-manual'));
                        });
                    } else {
                        sortie.select(); dire(t('assist.copy-manual'));
                    }
                });

                var exemple = el('example');
                if (exemple) exemple.addEventListener('click', function () {
                    var reponse = el('answer');
                    if (reponse.value.trim() && !window.confirm(t('assist.example-confirm'))) return;
                    reponse.value = JSON.stringify(EXEMPLE, null, 2);
                    el('review').click();
                });

                var revue = el('review');
                if (revue) revue.addEventListener('click', function () {
                    el('review-zone').hidden = true;
                    dire('');
                    try { afficherRevue(verifierBrouillon(lireJson(el('answer').value))); }
                    catch (e) { dire(e.message); }
                });

                var reponse2 = el('answer');
                if (reponse2) reponse2.addEventListener('input', function () {
                    el('review-zone').hidden = true; dire('');
                });

                var appliquerBtn = el('apply');
                if (appliquerBtn) appliquerBtn.addEventListener('click', function () {
                    try { appliquer(relire()); } catch (e) { dire(e.message); }
                });

                /* Le bloc n'a de sens que pour un NOUVEAU projet : en modification,
                   il disparait. On l'evalue a l'entree dans la page plutot que
                   d'accrocher les endroits qui basculent le mode edition. */
                var page = document.getElementById('page-create-project');
                if (page) ['focusin', 'click'].forEach(function (evt) {
                    page.addEventListener(evt, function () { bloc.hidden = !!window._cpEditingProjectId; });
                });
            }

            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher);
            else brancher();
        })();
