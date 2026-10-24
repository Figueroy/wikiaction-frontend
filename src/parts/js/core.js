    function checkMobile() {
        if (window.innerWidth <= 1500) document.body.classList.add('is-mobile');
        else document.body.classList.remove('is-mobile');
    }
    checkMobile();
    window.addEventListener('resize', checkMobile);
})();

// Close hamburger menu when clicking outside
document.addEventListener('click', function(e) {
    var navLinks = document.getElementById('nav-links');
    var navRight = document.querySelector('.nav-right');
    var hamburger = document.querySelector('.hamburger');
    if (!navLinks || !navLinks.classList.contains('open')) return;
    if (hamburger && hamburger.contains(e.target)) return;
    if (navLinks.contains(e.target)) return;
    if (navRight && navRight.contains(e.target)) return;
    navLinks.classList.remove('open');
    if (navRight) navRight.classList.remove('open');
});

        // ========== PWA SERVICE WORKER ==========
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                // updateViaCache 'none' : le script du worker ne doit jamais etre lu
                // depuis le cache HTTP. La zone Cloudflare reecrit l'en-tete de
                // /sw.js en max-age=14400 (TTL navigateur de la zone), donc sans
                // cette option une correction du worker pourrait mettre 4 h a
                // atteindre les visiteurs deja abonnes.
                navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
            });
        }

        // ========== STATE ==========
        var basePath = window.location.pathname.startsWith('/beta/') ? '/beta' : '';
        // ========== I18N ==========
        // ⚠️ Liste pilotee par src/languages.json, injectee au build.
        // Ajouter une langue = editer ce fichier + son dictionnaire : zero code.
        const LANGUAGES = ___LANGUES___;
        // Langues qui se lisent de droite a gauche. Sert a poser `dir="rtl"` sur
        // le document : tout le reste de la mise en page suit ce sens.
        const LANGUES_RTL = ['ar'];
        const LANGUE_DEFAUT = ___LANGUE_DEFAUT___;

        // ---------- Langues dans l'URL (Phase 4) ----------
        // La langue est le premier segment du chemin : /fr/projets/xxx. Elle
        // devient donc indexable, partageable et conservable en favori, ce que
        // ne permettait pas un reglage localStorage.
        function langueDuChemin(path) {
            var seg = String(path || '').replace(/^\/beta/, '').split('/')[1] || '';
            return LANGUAGES.indexOf(seg) !== -1 ? seg : null;
        }
        function cheminSansLangue(path) {
            var p = String(path || '/').replace(/^\/beta/, '') || '/';
            var seg = p.split('/')[1] || '';
            if (LANGUAGES.indexOf(seg) === -1) return p;
            var reste = '/' + p.split('/').slice(2).join('/');
            return (reste === '/' || reste === '') ? '/' : reste.replace(/\/$/, '') || '/';
        }
        function avecLangue(path, lang) {
            var l = lang || currentLang || LANGUE_DEFAUT;
            var p = String(path || '/');
            if (p.charAt(0) !== '/') p = '/' + p;
            return p === '/' ? '/' + l + '/' : '/' + l + p;
        }

        // ---------- Dictionnaires a la demande (poids) ----------
        // Les langues autres que la langue par defaut ne sont PLUS dans le fichier
        // servi : elles sont chargees au besoin. Mesure : 25% du poids transfere
        // en moins. Le francais reste embarque car c'est le repli de `t()`.
        const DICT_URLS = ___DICT_URLS___;
        const DICTS_EN_ECHEC = {};
        window.__DICT_URLS = DICT_URLS;

        // Appele par le fichier de dictionnaire lui-meme (/i18n/<lang>.<empreinte>.js).
        window.__enregistrerDictionnaire = function (lang, dict) {
            if (!lang || !dict) return;
            TRANSLATIONS[lang] = dict;
        };

        function chargerDictionnaire(lang) {
            return new Promise(function (ok, ko) {
                if (lang === LANGUE_DEFAUT || TRANSLATIONS[lang]) return ok();
                var url = DICT_URLS[lang];
                if (!url) return ko(new Error('dictionnaire non declare : ' + lang));
                // ⛔ On ne pose PAS de <script src> directement. Si l'URL renvoyait
                // autre chose que du JavaScript (le repli SPA repondait 200 en
                // text/html), le navigateur declenchait quand meme `onload` et `t()`
                // retombait sur le francais SANS AUCUN SIGNE VISIBLE. On lit donc la
                // reponse, on refuse tout ce qui n'est pas du JavaScript, et on
                // verifie que le dictionnaire s'est bien enregistre.
                fetch(url, { credentials: 'omit' })
                    .then(function (rep) {
                        var type = rep.headers.get('content-type') || '';
                        if (!rep.ok) throw new Error('HTTP ' + rep.status);
                        if (type.indexOf('javascript') === -1) throw new Error('type recu : ' + (type || 'inconnu'));
                        return rep.text();
                    })
                    .then(function (code) {
                        var s = document.createElement('script');
                        s.textContent = code;
                        document.head.appendChild(s);
                        // Un fichier JavaScript valide qui n'enregistre rien est un echec aussi.
                        if (!TRANSLATIONS[lang]) throw new Error('dictionnaire non enregistre');
                        ok();
                    })
                    .catch(function (e) {
                        DICTS_EN_ECHEC[lang] = true;
                        ko(new Error('dictionnaire ' + lang + ' refuse (' + e.message + ')'));
                    });
            });
        }

        // ---------- Normalisation de toute ecriture d'URL (Phase 4) ----------
        // ~20 endroits du code construisent une adresse a la main. Plutot que de
        // les corriger un par un (et d'en oublier au prochain ajout), on
        // intercepte les deux seules portes de sortie : pushState et
        // replaceState. Une adresse sans langue y recoit celle en cours.
        (function normaliserEcrituresUrl() {
            function corriger(url) {
                if (typeof url !== 'string' || url.charAt(0) !== '/') return url;
                if (!langueDuChemin(url)) return avecLangue(cheminSansLangue(url), currentLang);
                return url;
            }
            ['pushState', 'replaceState'].forEach(function (nom) {
                var origine = history[nom].bind(history);
                history[nom] = function (etat, titre, url) {
                    var r = (url === undefined) ? origine(etat, titre) : origine(etat, titre, corriger(url));
                    // Les metadonnees SEO suivent l'adresse reellement ecrite :
                    // sans ca, le canonical d'une fiche projet restait celui de la
                    // liste (Google n'indexait alors pas la fiche).
                    try { seoUpdateCanonical(); } catch (e) {}
                    return r;
                };
            });
        })();
@@INCLUDE:parts/i18n.js@@@@INCLUDE:parts/js/locations.js@@
        // Langue : le chemin prime (URL partageable), puis le choix memorise,
        // puis la langue par defaut.
        let currentLang = langueDuChemin(window.location.pathname)
            || localStorage.getItem('wikiaction_lang') || LANGUE_DEFAUT;
        function t(key, vars = {}) {
            let text = TRANSLATIONS[currentLang]?.[key] || TRANSLATIONS['fr']?.[key] || key;
            for (const [k, v] of Object.entries(vars)) {
                text = text.replace('{' + k + '}', v);
            }
            return text;
        }
        function switchLang(lang) {
            if (!LANGUAGES.includes(lang)) return;
            // La langue choisie n'est peut-etre pas encore chargee (elle n'est plus
            // embarquee) : on la charge, puis on reprend le changement. En cas
            // d'echec on continue quand meme : `t()` retombe sur le francais.
            if (!TRANSLATIONS[lang] && !DICTS_EN_ECHEC[lang]) {
                currentLang = lang;
                localStorage.setItem('wikiaction_lang', lang);
                chargerDictionnaire(lang).then(function () {
                    switchLang(lang);
                }).catch(function () {
                    switchLang(lang);
                });
                return;
            }
            currentLang = lang;
            localStorage.setItem('wikiaction_lang', lang);
            // La langue vit dans l'URL : on la remplace sans recharger la page,
            // pour que l'adresse reste partageable dans la langue choisie.
            try {
                var _base = (typeof basePath !== 'undefined' && basePath) || '';
                history.replaceState(history.state || {}, '',
                    _base + avecLangue(cheminSansLangue(window.location.pathname), lang));
            } catch (e) {}
            // Update dropdown
            document.querySelectorAll('.lang-select').forEach(s => s.value = lang); // sync all selects
            // Update mobile select option labels with translated language names
            var mobileSelect = document.getElementById('lang-select-mobile');
            if (mobileSelect) {
                mobileSelect.querySelectorAll('option').forEach(function(opt) {
                    var code = opt.value;
                    var translated = t('lang.' + code);
                    if (translated) opt.textContent = translated;
                });
            }
            const sel = document.querySelector('.lang-select');
            if (sel) sel.value = lang;
            // Refresh page content
            const path = window.location.pathname;
            const page = routeToPage(path);
            if (page === 'home') { initBubbles(); }
            else if (page === 'project-detail') {
                const pid = path.split('/projets/')[1];
                if (pid) viewProject(pid);
            }
            else if (page === 'about') { /* static page, no action needed */ }
            else if (page === 'forum') {
                const pid = path.split('/forum/')[1];
                if (pid) loadForumPage(pid);
            }
            else if (page === 'about') { window.scrollTo(0, 0); }
            if (page === 'reseau') {
                const rpid = path.split('/reseau/')[1];
                if (rpid) loadNetworkPage(rpid);
            }
            if (page === 'stats') {
                const pid = path.split('/stats/')[1];
                if (pid) loadStatsPage(pid);
            }
            else { navigate(page, false); }
            // L'assistant de creation garde son etat : on le re-rend dans la nouvelle
            // langue (etiquettes thematiques, pays, compteurs, questions).
            try {
                var _grid = document.getElementById('cp-labels-grid');
                if (_grid) _grid.innerHTML = '';
                var _cg = document.getElementById('cp-country-grid');
                if (_cg) _cg.innerHTML = '';
                if (typeof cpRenderLabels === 'function') cpRenderLabels();
                if (document.getElementById('page-create-project') &&
                    document.getElementById('page-create-project').classList.contains('active') &&
                    typeof cpRenderCurrentView === 'function') cpRenderCurrentView();
            } catch (e) {}
            // Update nav text
            // Update all data-i18n elements
            document.querySelectorAll('[data-i18n]').forEach(el => {
                const key = el.getAttribute('data-i18n');
                if (key) { el.innerHTML = t(key); }
            });
            document.querySelectorAll('[data-i18n-html]').forEach(el => {
                const key = el.getAttribute('data-i18n-html');
                if (key) { el.innerHTML = t(key); }
            });
            document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
                const key = el.getAttribute('data-i18n-placeholder');
                if (key && TRANSLATIONS[currentLang]?.[key]) {
                    el.placeholder = t(key);
                }
            });
            // Update nav text
            const ls = document.getElementById('lang-select');
            if (ls) ls.value = lang;
            document.querySelectorAll('.lang-select').forEach(s => s.value = lang);
            // Translate all nav links
            const navIds = {
                
                'nav-login': 'nav.login',
                'nav-about': 'nav.about',
                'nav-signup': 'nav.signup',
                'nav-account': 'nav.dashboard',
                'nav-create': 'nav.add-project',
                'nav-logout': 'nav.logout',
                'nav-search': 'home.search'
            };
            for (const [id, key] of Object.entries(navIds)) {
                const el = document.getElementById(id);
                if (el) el.textContent = t(key);
            }
            // Update ALL data-i18n elements globally
            setTimeout(() => {
                document.querySelectorAll('[data-i18n]').forEach(el => {
                    const key = el.getAttribute('data-i18n');
                    if (key && TRANSLATIONS[currentLang]?.[key]) {
                        el.innerHTML = t(key);
                    }
                });
                document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
                    const key = el.getAttribute('data-i18n-placeholder');
                    if (key && TRANSLATIONS[currentLang]?.[key]) {
                        el.placeholder = t(key);
                    }
                });
                document.querySelectorAll('[data-i18n-html]').forEach(el => {
                    const key = el.getAttribute('data-i18n-html');
                    if (key && TRANSLATIONS[currentLang]?.[key]) el.innerHTML = t(key);
                });
            }, 100);
        }

        // Wikipedia-style language globe dropdown functions
        function toggleLangDropdown(type) {
            const dropdown = document.getElementById('lang-dropdown-' + type);
            const btn = dropdown?.previousElementSibling;
            if (!dropdown) return;
            const isOpen = dropdown.classList.contains('open');
            closeLangDropdowns();
            if (!isOpen) {
                // Position dropdown dynamically on mobile
                if (type === 'mobile' && btn) {
                    const rect = btn.getBoundingClientRect();
                    dropdown.style.position = 'fixed';
                    dropdown.style.top = (rect.bottom + 8) + 'px';
                    dropdown.style.left = '1rem';
                    dropdown.style.right = '1rem';
                    dropdown.style.width = 'auto';
                    dropdown.style.zIndex = '10000';
                }
                dropdown.classList.add('open');
                if (btn) btn.setAttribute('aria-expanded', 'true');
                // Mark active language
                dropdown.querySelectorAll('button').forEach(b => {
                    b.classList.toggle('active-lang', b.dataset.lang === currentLang);
                });
            }
        }

        function closeLangDropdowns() {
            document.querySelectorAll('.wiki-lang-dropdown').forEach(d => d.classList.remove('open'));
            document.querySelectorAll('.wiki-lang-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
        }

        function markActiveLang() {
            document.querySelectorAll('.wiki-lang-dropdown button').forEach(b => {
                b.classList.toggle('active-lang', b.dataset.lang === currentLang);
            });
        }
        if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
            document.querySelectorAll('.wiki-lang-wrap').forEach(w => {
                w.addEventListener('mouseenter', markActiveLang);
                w.addEventListener('mouseleave', closeLangDropdowns);
            });
        }
        window.addEventListener('load', markActiveLang);

        // Close dropdown when clicking outside
        document.addEventListener('click', function(e) {
            if (!e.target.closest('.wiki-lang-wrap')) {
                closeLangDropdowns();
            }
        });
        const API = (window.location.hostname === 'wikiaction.org' || window.location.hostname === 'www.wikiaction.org' || window.location.hostname.includes('pages.dev')) ? 'https://wikiaction-backend-production.up.railway.app' : window.location.origin + basePath;
        let currentUser = null;
        let authToken = localStorage.getItem('wikiaction_token');

        // ========== CREDIBILITY SCORE ==========
        // ⛔ Plafond d'affichage des donnees de TEST.
        // Toutes les personnes engagees de cette base sont des comptes de test
        // (@wikiaction.org) : sur le site public, une action ne doit jamais
        // afficher plus de 3 % de son seuil, sinon la jauge laisse croire a une
        // mobilisation reelle et le projet parait declenche.
        // Le beta (staging / *.pages.dev / localhost) garde les chiffres reels :
        // les deux servent la MEME base, la regle est donc un plafond d'affichage,
        // pas une suppression de donnees.
        // INTERRUPTEUR : mettre 0 pour revenir au comportement d'avant.
        const PLAFOND_TEST_SEUIL = 0.03;
        const PLAFOND_TEST_ACTIF = (function() {
            var h = (window.location.hostname || '');
            if (!h) return false;                      // hors navigateur : aucune raison de plafonner
            if (h.indexOf('pages.dev') >= 0) return false;   // beta / preversions
            if (h.indexOf('staging') >= 0 || h.indexOf('beta') >= 0) return false;
            if (h === 'localhost' || h === '127.0.0.1') return false;
            return PLAFOND_TEST_SEUIL > 0;
        })();
        // Plafonne un nombre d'engages au seuil de l'action. Le seuil est dans
        // l'unite de l'action quand il y en a une (arbres, tonnes...).
        function plafondTest(n, needed) {
            if (!PLAFOND_TEST_ACTIF) return n;
            var seuil = needed || 0;
            if (seuil <= 0) return n;
            return Math.min(n, Math.floor(PLAFOND_TEST_SEUIL * seuil));
        }

        function weightedSigned(actions) {
            return (actions || []).reduce(function(sum, a) {
                return sum + (a.UserActions || []).reduce(function(s, ua) {
                    return s + ((ua.User && ua.User.credibilityScore) || 1);
                }, 0);
            }, 0);
        }
        function rawSignerCount(actions) {
            return (actions || []).reduce(function(sum, a) {
                if (!a.UserActions || a.UserActions.length === 0) return sum;
                if (a.engagementUnit) {
                    return sum + plafondTest(a.UserActions.reduce(function(s, ua) { return s + (ua.quantity || 1); }, 0), a.peopleNeeded);
                }
                return sum + plafondTest(a.UserActions.length, a.peopleNeeded);
            }, 0);
        }

        // ========== VITRINE PUBLIQUE ==========
        // Etat lu au demarrage sur le backend (/settings/public). Quand la vitrine
        // est fermee, le site ne montre ni le graphique d'accueil, ni la recherche,
        // ni la liste des projets : un visiteur qui arrive par un lien partage voit
        // son projet et rien d'autre. La cle d'administration presente dans
        // localStorage rend la vue complete, comme avant.
        //
        // Le verrou reel est cote API (les routes exposees repondent 401). Ici on
        // evite seulement d'afficher des liens qui ne meneraient nulle part.
        var vitrineOuverte = true;
        var vitrineConnue = false;

        // Apercu « comme un visiteur » : la cle d'administration rend la vue
        // complete, donc celui qui vient de basculer ne peut PAS voir le resultat
        // dans son propre navigateur. Ce drapeau, pose depuis le tableau de bord,
        // force la vue visiteur sans retirer la cle (le tableau de bord continue
        // de fonctionner : il lit la cle directement, pas par estAdminLocal()).
        var APERCU_VISITEUR_KEY = 'wikiaction_apercu_visiteur';

        function apercuVisiteurActif() {
            try { return localStorage.getItem(APERCU_VISITEUR_KEY) === '1'; } catch (e) { return false; }
        }

        function basculerApercuVisiteur(actif) {
            try {
                if (actif) localStorage.setItem(APERCU_VISITEUR_KEY, '1');
                else localStorage.removeItem(APERCU_VISITEUR_KEY);
            } catch (e) {}
            window.location.reload();
        }

        function estAdminLocal() {
            if (apercuVisiteurActif()) return false;
            try { return !!localStorage.getItem(ADM_STORAGE_KEY); } catch (e) { return false; }
        }

        function vitrineAutorise() {
            return vitrineOuverte || estAdminLocal();
        }

        // ⛔ En-tetes des appels qui exposent l'ensemble du site (graphique,
        // liste, carte, recherche). Quand une cle d'administration est presente,
        // on l'envoie : sans cela, un administrateur qui ferme la vitrine ne voit
        // plus le graphique NI la recherche dans son propre navigateur, parce que
        // ces routes repondent 401. Le cadre s'affichait, les donnees non.
        // `window._apiAdminToujours` force l'envoi (blocs internes du tableau de
        // bord, qui doivent marcher meme en apercu visiteur).
        function entetesSite() {
            var k = '';
            try { k = localStorage.getItem(ADM_STORAGE_KEY) || ''; } catch (e) { k = ''; }
            if (!k) return {};
            if (window._apiAdminToujours) return { headers: { 'x-admin-key': k } };
            return estAdminLocal() ? { headers: { 'x-admin-key': k } } : {};
        }

        async function chargerReglages() {
            try {
                const res = await fetch(`${API}/settings/public`, { cache: 'no-store' });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const d = await res.json();
                vitrineOuverte = d.vitrine_publique !== false;
            } catch (e) {
                // Backend injoignable : on garde l'affichage complet. Le verrou
                // reel est cote API, donc rien ne fuit ; afficher une page vide
                // pour une panne reseau serait pire.
                vitrineOuverte = true;
            }
            vitrineConnue = true;
        }

        // Elements reserves a la vitrine ouverte (graphique, recherche, liste) et
        // bloc de remplacement de l'accueil quand elle est fermee.
        var VITRINE_ELEMENTS = ['home-hook', 'bubble-hero', 'home-scopes', 'nav-search',
                                'nav-search-mobile', 'nav-explorer-mobile', 'nav-about'];
        var VITRINE_BLOC_FERME = 'home-vitrine-fermee';

        function appliquerVitrine() {
            var complet = vitrineAutorise();
            VITRINE_ELEMENTS.forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.style.display = complet ? '' : 'none';
            });
            var bloc = document.getElementById(VITRINE_BLOC_FERME);
            if (bloc) bloc.style.display = complet ? 'none' : '';
            if (!complet) rendreModeEmploi();
        }

        // Mode d'emploi de la page d'accueil quand la vitrine est fermee.
        // ⛔ Compose UNIQUEMENT de textes deja traduits (about.*, home.*) : le
        // site vit en 9 langues et un texte nouveau obligerait a le traduire
        // huit fois. Les etapes contiennent du <strong>, d'ou innerHTML.
        function rendreModeEmploi() {
            var zone = document.getElementById(VITRINE_BLOC_FERME);
            if (!zone) return;
            if (zone.getAttribute('data-langue') === currentLang) return;
            var etapes = ['about.step1', 'about.step2', 'about.step3', 'about.step4']
                .map(function (c) { return '<li style="margin-bottom:0.45rem">' + t(c) + '</li>'; })
                .join('');
            var bloc = function (titre, texte) {
                return '<h2 style="font-size:1.15rem;margin:1.7rem 0 0.4rem 0">' + t(titre) + '</h2>' +
                       '<p style="margin:0;color:var(--dark-2)">' + t(texte) + '</p>';
            };
            zone.innerHTML =
                '<div class="section" style="max-width:760px;margin:0 auto;padding-top:2rem;padding-bottom:1.5rem">' +
                    '<h1 style="font-size:2rem;margin-bottom:0.5rem">Wikiaction</h1>' +
                    '<p style="margin:0;color:var(--gray)">' + t('about.subtitle') + '</p>' +
                    bloc('about.n-what', 'about.n-what-desc') +
                    '<h2 style="font-size:1.15rem;margin:1.7rem 0 0.2rem 0">' + t('home.how-title') + '</h2>' +
                    '<p style="margin:0 0 0.7rem 0;color:var(--gray)">' + t('home.how-subtitle') + '</p>' +
                    '<ol style="margin:0 0 0 1.3rem;padding:0;color:var(--dark-2)">' + etapes + '</ol>' +
                    bloc('about.n-threshold', 'about.n-threshold-desc') +
                '</div>';
            zone.setAttribute('data-langue', currentLang);
        }

        // ========== INIT ==========
        async function init() {
            console.log('[AUTH] init() start, authToken:', authToken ? 'present (' + authToken.substring(0,20) + '...)' : 'null');
            // Etat de la vitrine AVANT tout affichage : on ne charge pas le
            // graphique si elle est fermee (l'API repondrait 401).
            await chargerReglages();
            appliquerVitrine();
            initBubbles(); // start bubble chart on load
            if (authToken) {
                try {
                    const res = await fetch(`${API}/user/user-data`, {
                        headers: { 'Authorization': `Bearer ${authToken}` }
                    });
                    console.log('[AUTH] user-data fetch status:', res.status);
                    if (res.ok) {
                        const data = await res.json();
                        currentUser = data.user || data;
                        console.log('[AUTH] currentUser set:', currentUser.email);
                        updateNav();
                    } else if (res.status === 401) {
                        logout();
                    }
                    // Network errors (timeout, offline) → keep token, don't logout
                } catch (e) {
                    // Network error → keep token, don't logout
                }
            }
            // Sync language dropdown
            const sel = document.getElementById('lang-select');
            if (sel) sel.value = currentLang;
            document.querySelectorAll('.lang-select').forEach(s => s.value = currentLang);
            var _ms = document.getElementById('lang-select-mobile');
            if (_ms) { _ms.querySelectorAll('option').forEach(function(opt) { var tr = t('lang.' + opt.value); if (tr) opt.textContent = tr; }); }
            updateNav();
            // Apply translations to static HTML elements
            document.querySelectorAll('[data-i18n]').forEach(el => {
                const key = el.getAttribute('data-i18n');
                if (key) { el.innerHTML = t(key); }
            });
            document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
                const key = el.getAttribute('data-i18n-placeholder');
                if (key && TRANSLATIONS[currentLang]?.[key]) {
                    el.placeholder = t(key);
                }
            });
            document.querySelectorAll('[data-i18n-html]').forEach(el => {
                const key = el.getAttribute('data-i18n-html');
                if (key && TRANSLATIONS[currentLang]?.[key]) el.innerHTML = t(key);
            });
                // Refresh wizard dynamic text if on create-project page
                if (document.getElementById('page-create-project')?.classList.contains('active') && typeof cpUpdateNav === 'function') {
                    cpUpdateNav();
            cpUpdateTranslationFields();
                    // Re-render action line labels and metro tags
                    if (typeof cpRenderCurrentView === 'function') cpRenderCurrentView();
                }
        }

        function updateNav() {
            const loggedIn = !!currentUser;
            document.getElementById('nav-login').style.display = loggedIn ? 'none' : '';
            document.getElementById('nav-signup').style.display = loggedIn ? 'none' : '';
            document.getElementById('nav-logout').style.display = loggedIn ? '' : 'none';
            document.getElementById('nav-create').style.display = ''; // always visible — createOrLogin() handles redirect
            document.getElementById('nav-account').style.display = loggedIn ? '' : 'none';
            // La connexion peut changer le droit de voir la vitrine (cle admin),
            // donc on reapplique l'etat ici aussi.
            if (typeof appliquerVitrine === 'function') appliquerVitrine();
        }

        function translateLocation(loc) {
            // Libellé géographique (Projects.location) dans la langue courante.
            // Le dictionnaire LOCATION_TRANSLATIONS vit dans parts/js/locations.js.
            if (!loc) return '';
            var m = (typeof LOCATION_TRANSLATIONS !== 'undefined' && LOCATION_TRANSLATIONS[loc]) || null;
            var v = m && m[currentLang];
            return (v && v !== '') ? v : loc;
        }

        // Nom d'un pays dans la langue courante. La liste _cpCountries ne contient
        // que des noms francais ; Intl.DisplayNames les traduit sans dictionnaire.
        function nomPays(code, secours) {
            try {
                if (typeof Intl !== 'undefined' && Intl.DisplayNames) {
                    var n = new Intl.DisplayNames([getLocale()], { type: 'region' }).of(code);
                    if (n && n !== code) return n;
                }
            } catch (e) {}
            return secours || code;
        }

        function scopeLabel(scope, location) {
            // Certains projets portent une portée historique au feminin
            // ('internationale', 'nationale') : on la normalise.
            var s = (scope === 'internationale') ? 'international' : (scope === 'nationale') ? 'national' : scope;
            if (s === 'mondiale') return (typeof t === 'function' ? t('sa.scope.worldwide') : 'Worldwide');
            if (s === 'international') return (typeof t === 'function' ? t('sa.scope.international') : 'International');
            if (location) return translateLocation(location);
            var key = { local: 'sa.scope.local', regional: 'sa.scope.regional', national: 'sa.scope.national' }[s];
            return key ? (typeof t === 'function' ? t(key) : (s || '')) : (s || '');
        }

        function applyI18n() {
            document.querySelectorAll('[data-i18n]').forEach(el => {
                const key = el.getAttribute('data-i18n');
                if (key) el.textContent = t(key);
            });
            // Blocs riches (CGU, mentions avec <strong>/<a>) : la valeur est du HTML.
            document.querySelectorAll('[data-i18n-html]').forEach(el => {
                const key = el.getAttribute('data-i18n-html');
                if (key) el.innerHTML = t(key);
            });
            document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
                const key = el.getAttribute('data-i18n-placeholder');
                if (key) el.placeholder = t(key);
            });
        }
        
        // ========== NAVIGATION ==========
        const pageRoutes = {
            'home': '/',
            'projects': '/projects',
            'project-detail': '/projets',
            'create-project': '/create-project',
            'login': '/login',
            'signup': '/signup',
            'engage': '/engage',
            'account': '/account',
            'forum': '/forum',
            'about': '/about',
            'engage': '/engage',
            'profile': '/profile',
            'stats': '/stats',
            'reseau': '/reseau',
            'conditions': '/conditions',
            'admin': '/admin',
            'admin-stack': '/admin/stack',
        };

        // ---------- Tableau de bord interne (/admin) ----------
        var ADM_STORAGE_KEY = 'wikiaction_admin_key';
@@INCLUDE:parts/js/admin.js@@
        function stFiche(s) {
            return '<h2 style="margin-top:0">' + admEsc(s.icone) + ' ' + admEsc(s.nom) + '</h2>' +
                '<h3>' + t('help.what-for') + '</h3><p>' + admEsc(s.role) + '</p>' +
                '<h3>' + t('help.why-account') + '</h3><p>' + admEsc(s.pourquoi_compte) + '</p>' +
                '<h3>' + t('help.cost') + '</h3><p><strong>' + admEsc(s.cout) + '</strong></p>' +
                (s.detail ? '<h3>' + t('help.detail') + '</h3><p>' + admEsc(s.detail) + '</p>' : '') +
                (s.lien ? '<p style="margin-top:14px"><a href="' + admEsc(s.lien) + '" target="_blank" rel="noopener">Ouvrir l\'espace ' + admEsc(s.nom) + ' →</a></p>' : '');
        }

        function stAfficher(id) {
            if (!ST_DONNEES) return;
            var s = null;
            for (var i = 0; i < ST_DONNEES.services.length; i++) {
                if (ST_DONNEES.services[i].id === id) { s = ST_DONNEES.services[i]; }
            }
            if (!s) return;
            Array.prototype.forEach.call(document.querySelectorAll('#st-cartes .st-carte'), function (c) {
                c.classList.toggle('actif', c.getAttribute('data-id') === id);
            });
            var f = document.getElementById('st-fiche');
            f.innerHTML = stFiche(s);
            f.style.display = 'block';
        }

        function stRendre(d) {
            ST_DONNEES = d;
            document.getElementById('st-resume').textContent = d.resume;

            document.getElementById('st-cartes').innerHTML = d.services.map(function (s) {
                var payant = /payant/i.test(s.cout);
                return '<button class="st-carte" data-id="' + admEsc(s.id) + '">' +
                    '<div class="st-ico">' + admEsc(s.icone) + '</div>' +
                    '<div class="st-nom">' + admEsc(s.nom) + '</div>' +
                    '<div class="st-cat">' + admEsc(s.categorie) + '</div>' +
                    '<span class="st-badge ' + (payant ? 'st-payant' : 'st-gratuit') + '">' + admEsc(s.cout) + '</span>' +
                    '</button>';
            }).join('');
            Array.prototype.forEach.call(document.querySelectorAll('#st-cartes .st-carte'), function (c) {
                c.addEventListener('click', function () { stAfficher(c.getAttribute('data-id')); });
            });

            document.getElementById('st-flux').innerHTML = d.flux.map(function (f) {
                return '<div class="st-ligne"><span class="st-de">' + admEsc(f.de) + '</span>' +
                    '<span class="st-fleche">→</span><span class="st-de">' + admEsc(f.vers) + '</span>' +
                    '<span style="flex:1">' + admEsc(f.quoi) + '</span></div>';
            }).join('');

            document.getElementById('st-couts').innerHTML =
                '<div class="st-bloc"><h3 style="margin-top:0">Gratuit</h3><ul>' +
                    d.couts.gratuits.map(function (x) { return '<li>' + admEsc(x) + '</li>'; }).join('') + '</ul></div>' +
                '<div class="st-bloc"><h3 style="margin-top:0">Payant</h3><ul>' +
                    d.couts.payants.map(function (x) { return '<li>' + admEsc(x) + '</li>'; }).join('') + '</ul>' +
                    '<p style="color:var(--gray);font-size:13px;margin-top:10px">' + admEsc(d.couts.note) + '</p></div>';

            document.getElementById('st-pannes').innerHTML = d.si_tombe.map(function (p) {
                return '<div class="st-panne"><strong>' + admEsc(p.service) + '</strong> — ' + admEsc(p.consequence) + '</div>';
            }).join('');

            stAfficher(d.services[1] ? d.services[1].id : d.services[0].id);
        }

        function initAdminStackPage() {
            try {
                if (window.location.pathname.indexOf('/admin') === 0 && !document.querySelector('meta[name="robots"][data-admin]')) {
                    var m = document.createElement('meta');
                    m.setAttribute('name', 'robots');
                    m.setAttribute('content', 'noindex, nofollow');
                    m.setAttribute('data-admin', '1');
                    document.head.appendChild(m);
                }
            } catch (e) {}
            pageInterneCharger('admin-stack', 'page-admin-stack', initAdminStackPageRendre);
        }

        function initAdminStackPageRendre() {
            var cle = admKey();
            if (!cle) {
                document.getElementById('st-resume').innerHTML =
                    t('msg.need-admin-key');
                return;
            }
            fetch(API + '/admin/stack', { headers: { 'x-admin-key': cle } })
                .then(function (r) { return r.status === 401 ? { _refus: true } : r.json(); })
                .then(function (d) {
                    if (d._refus) {
                        document.getElementById('st-resume').innerHTML =
                            t('msg.bad-admin-key');
                        return;
                    }
                    stRendre(d);
                })
                .catch(function (e) {
                    document.getElementById('st-resume').textContent = 'Lecture impossible : ' + e;
                });
        }

        function navigate(page, pushState = true) {
            // Vitrine fermee : la liste des projets et la recherche n'existent pas
            // pour un visiteur (y compris s'il tape l'adresse directement). On le
            // ramene a l'accueil plutot que d'afficher une page vide ou cassee.
            if ((page === 'projects' || page === 'search-actions') && typeof vitrineAutorise === 'function' && !vitrineAutorise()) {
                page = 'home';
            }
            document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
            const el = document.getElementById(`page-${page}`);
            if (el) el.classList.add('active');
            // Update URL in address bar
            if (pushState) {
                const base = (typeof basePath !== 'undefined' && basePath) || '';
                const route = base + avecLangue(pageRoutes[page] || ('/' + page));
                history.pushState({ page }, '', route);
            }
            seoUpdateCanonical();
            seoSetNoindex(false);
            if (page === 'projects') loadProjects();
            if (page === 'search-actions') initSearchActionsPage();
            if (page === 'home') { appliquerVitrine(); initBubbles(); window.scrollTo(0, 0); }
            if (page === 'projects') window.scrollTo(0, 0);
            if (page === 'account') loadAccount();
            if (page === 'admin') { initAdminPage(); window.scrollTo(0, 0); }
            if (page === 'admin-stack') { initAdminStackPage(); window.scrollTo(0, 0); }
            if (page === 'profile') { var _profileUserId = window._viewProfileUserId; if (_profileUserId) loadPublicProfile(_profileUserId); else viewMyProfile(); }
            // Update unread messages badge on any page load
            if (localStorage.getItem('wikiaction_token')) { msgUpdateUnreadBadge(); }
            if (page === 'signup' || page === 'login' || page === 'create-project' || page === 'create-action' || page === 'engage' || page === 'conditions' || page === 'about' || page === 'projects' || page === 'account') { applyI18n(); window.scrollTo(0, 0); }
            if (page === 'create-project') { buildMetroLines(); cpRenderCurrentView(); 
                // Show/hide parent banner
                var banner = document.getElementById('cp-parent-banner');
                if (banner) banner.style.display = window._cpParentProjectId ? 'block' : 'none';
            }
            // Close hamburger menu
            const nl = document.getElementById('nav-links'); if (nl) nl.classList.remove('open');
            const nr = document.querySelector('.nav-right'); if (nr) nr.classList.remove('open');
        }

        // Handle browser back/forward buttons
        window.addEventListener('popstate', (e) => {
            const path = window.location.pathname;
            const cleanPath = cheminSansLangue(path.replace(/^\/beta\/?/, '/'));
            const page = e.state?.page || routeToPage(path);
            if (page === 'project-detail' && (e.state?.projectId || cleanPath.startsWith('/projets/'))) {
                const projectId = e.state?.projectId || cleanPath.split('/projets/')[1];
                if (projectId) { viewProject(projectId); return; }
            }
            if (page === 'forum' && (e.state?.projectId || cleanPath.startsWith('/forum/'))) {
                const projectId = e.state?.projectId || cleanPath.split('/forum/')[1];
                if (projectId) { loadForumPage(projectId); return; }
            }
            if (page === 'stats' && (e.state?.projectId || cleanPath.startsWith('/stats/'))) {
                const projectId = e.state?.projectId || cleanPath.split('/stats/')[1];
                if (projectId) { loadStatsPage(projectId); return; }
            }
            if (page === 'reseau' && (e.state?.projectId || cleanPath.startsWith('/reseau/'))) {
                const projectId = e.state?.projectId || cleanPath.split('/reseau/')[1];
                if (projectId) { loadNetworkPage(projectId); return; }
            }
            if (page === 'engage' && (e.state?.actionId || cleanPath.startsWith('/engage/'))) {
                const actionId = e.state?.actionId || cleanPath.split('/engage/')[1];
                if (actionId) {
                    if (e.state?.actionTitle && e.state?.projectId) {
                        showEngagePage(actionId, e.state.actionTitle, e.state.projectId);
                    } else {
                        showEngagePageRefresh(actionId);
                    }
                    return;
                }
            }
            if (page === 'profile' && (e.state?.profileUserId || cleanPath.startsWith('/profile/'))) {
                var profileUserId = e.state?.profileUserId || cleanPath.split('/profile/')[1];
                if (profileUserId) { window._viewProfileUserId = profileUserId; viewProfile(profileUserId, true); return; }
            }
            if (page === 'create-project' && (e.state?.editProjectId || cleanPath.startsWith('/edit/'))) {
                const editId = e.state?.editProjectId || cleanPath.split('/edit/')[1];
                if (editId) { showEditProject(editId); return; }
            }
            navigate(page, false);
        });

        function formatDate(dateStr) {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return d.toLocaleDateString(getLocale(), {month:'short', day:'numeric'});
        }
        function seoUpdateCanonical() {
            try {
                var p = window.location.pathname.replace(/^\/beta\/?/, '/') || '/';
                var href = window.location.origin + p;
                var l = document.querySelector('link[rel="canonical"]');
                if (!l) {
                    l = document.createElement('link');
                    l.setAttribute('rel', 'canonical');
                    document.head.appendChild(l);
                }
                l.setAttribute('href', href);
                var og = document.querySelector('meta[property="og:url"]');
                if (og) og.setAttribute('content', href);
                // Langue du document + hreflang : c'est ce qui permet a Google de
                // servir la bonne version selon la langue de la recherche.
                document.documentElement.setAttribute('lang', currentLang);
                // Sens de lecture. L'arabe se lit de droite a gauche : sans `dir`,
                // le texte, les colonnes et les alignements restent a l'envers.
                document.documentElement.setAttribute(
                    'dir', LANGUES_RTL.indexOf(currentLang) !== -1 ? 'rtl' : 'ltr');
                // Titre et description de l'onglet, dans la langue choisie.
                // Les fiches projet portent leur propre titre, pose par le
                // middleware : on ne l'ecrase pas, sinon on perdrait le titre
                // propre au projet et la fiche perdrait son referencement.
                if (!/\/projets\//.test(window.location.pathname)) {
                    var titreTraduit = t('meta.title');
                    if (titreTraduit && titreTraduit !== 'meta.title') {
                        document.title = titreTraduit;
                    }
                    var metaDesc = document.querySelector('meta[name="description"]');
                    var descTraduite = t('meta.description');
                    if (metaDesc && descTraduite && descTraduite !== 'meta.description') {
                        metaDesc.setAttribute('content', descTraduite);
                    }
                }
                var chemin = cheminSansLangue(window.location.pathname);
                LANGUAGES.concat(['x-default']).forEach(function (lg) {
                    var code = (lg === 'x-default') ? LANGUE_DEFAUT : lg;
                    var sel = 'link[rel="alternate"][hreflang="' + lg + '"]';
                    var a = document.querySelector(sel);
                    if (!a) {
                        a = document.createElement('link');
                        a.setAttribute('rel', 'alternate');
                        a.setAttribute('hreflang', lg);
                        document.head.appendChild(a);
                    }
                    a.setAttribute('href', window.location.origin + avecLangue(chemin, code));
                });
            } catch (e) {}
        }

        function seoSetNoindex(on) {
            try {
                var m = document.querySelector('meta[name="robots"][data-unknown-route]');
                if (on && !m) {
                    m = document.createElement('meta');
                    m.setAttribute('name', 'robots');
                    m.setAttribute('content', 'noindex, nofollow');
                    m.setAttribute('data-unknown-route', '1');
                    document.head.appendChild(m);
                } else if (!on && m && m.parentNode) {
                    m.parentNode.removeChild(m);
                }
            } catch (e) {}
        }

        function routeToPage(path) {
            path = path.replace(/^\/beta\/?/, '/');
            var _langChemin = langueDuChemin(path);
            if (_langChemin) {
                currentLang = _langChemin;
                path = cheminSansLangue(path);
            } else {
                // Ancienne adresse sans langue : on se cale sur la langue par
                // defaut, exactement comme la redirection 301 du serveur. Meme
                // adresse => meme contenu pour tout le monde (pas de contenu qui
                // change selon le visiteur, ce que Google penalise).
                currentLang = currentLang || LANGUE_DEFAUT;
                try {
                    var _base = (typeof basePath !== 'undefined' && basePath) || '';
                    history.replaceState(history.state || {}, '',
                        _base + avecLangue(cheminSansLangue(path), LANGUE_DEFAUT));
                } catch (e) {}
            }
            path;
            seoUpdateCanonical();
            seoSetNoindex(false);
            if (path === '/' || path === '') return 'home';
            if (path === '/projects') return 'projects';
            if (path.startsWith('/projets/')) { return 'project-detail'; }
            if (path === '/projets') return 'project-detail';
            if (path === '/create-project') return 'create-project';
            if (path.startsWith('/edit/')) return 'create-project';
            if (path === '/login') return 'login';
            if (path === '/signup') return 'signup';
            if (path === '/engage') return 'engage';
            if (path.startsWith('/engage/')) return 'engage';
            if (path === '/account') return 'account';
            if (path.startsWith('/forum/')) return 'forum';
            if (path === '/forum') return 'forum';
            if (path.startsWith('/stats/')) return 'stats';
            if (path === '/about') return 'about';
            if (path === '/conditions') return 'conditions';
            if (path === '/search-actions') return 'search-actions';
            if (path.startsWith('/profile/')) return 'profile';
            if (path === '/profile') return 'profile';
            if (path === '/stats') return 'stats';
            if (path.startsWith('/reseau/')) return 'reseau';
            if (path === '/reseau') return 'reseau';
            if (path === '/admin/stack') return 'admin-stack';
            if (path === '/admin') return 'admin';
            seoSetNoindex(true);
            return 'home';
        }

                var dashProjectScopeFilter = ['all'];
                var dashCurrentSort = 'date';
                var projectScopeFilter = ['all'];
        var projectSortDir = -1; // -1 = desc, 1 = asc

        function setProjectScopeFilter(scope) {
            if (scope === 'all') {
                projectScopeFilter = ['all'];
            } else {
                var idx = projectScopeFilter.indexOf(scope);
                if (idx > -1) projectScopeFilter.splice(idx, 1);
                else projectScopeFilter.push(scope);
                var allIdx = projectScopeFilter.indexOf('all');
                if (allIdx > -1 && projectScopeFilter.length > 1) projectScopeFilter.splice(allIdx, 1);
                if (projectScopeFilter.length === 0) projectScopeFilter = ['all'];
            }
            var scopes = ['all','local','regional','national','international','mondiale'];
            scopes.forEach(function(s) {
                var btn = document.getElementById('proj-scope-' + s);
                if (btn) {
                    if (projectScopeFilter.indexOf(s) > -1) btn.classList.add('active-scope');
                    else btn.classList.remove('active-scope');
                }
            });
            loadProjects(currentSort);
        }

        function setDashProjectScopeFilter(scope) {
            if (scope === 'all') {
                dashProjectScopeFilter = ['all'];
            } else {
                var idx = dashProjectScopeFilter.indexOf(scope);
                if (idx > -1) dashProjectScopeFilter.splice(idx, 1);
                else dashProjectScopeFilter.push(scope);
                var allIdx = dashProjectScopeFilter.indexOf('all');
                if (allIdx > -1 && dashProjectScopeFilter.length > 1) dashProjectScopeFilter.splice(allIdx, 1);
                if (dashProjectScopeFilter.length === 0) dashProjectScopeFilter = ['all'];
            }
            ['all','local','regional','national','international','mondiale'].forEach(function(s) {
                var btn = document.getElementById('dash-scope-' + s);
                if (btn) {
                    if (dashProjectScopeFilter.indexOf(s) > -1) btn.classList.add('active-scope');
                    else btn.classList.remove('active-scope');
                }
            });
            loadMyProjects();
        }

        var launchedFilterOn = false;
        function toggleLaunchedFilter(btn) {
            launchedFilterOn = !launchedFilterOn;
            btn.classList.toggle('active-sort', launchedFilterOn);
            loadProjects(currentSort);
        }

        // -- Hierarchie parent / sous-projets ---------------------------------
        var showSubProjects = false;
        var _projIndex = {};
        var _hierTotal = { roots: 0, subs: 0 };

        function _buildProjectIndex(projects) {
            _projIndex = {};
            (projects || []).forEach(function(p) { _projIndex[p.id] = p; });
            return _projIndex;
        }
        // Chaine d'ancetres [racine, ..., parent immediat] (n'inclut pas le projet)
        function getAncestorChain(project) {
            var chain = [], cur = project, guard = 0;
            while (cur && cur.ParentProject && guard++ < 10) {
                var par = _projIndex[cur.ParentProject.id] || { id: cur.ParentProject.id, title: cur.ParentProject.title };
                chain.unshift(par);
                cur = _projIndex[cur.ParentProject.id];
            }
            return chain;
        }
        // Seuil effectif = seuil propre + somme recursive des sous-projets
        function getRollupThreshold(project, _seen) {
            _seen = _seen || {};
            if (!project || _seen[project.id]) return { needed: 0, signers: 0 };
            _seen[project.id] = 1;
            var needed = project.needed || 0, signers = project.signers || 0;
            (project.SubProjects || []).forEach(function(sp) {
                var child = _projIndex[sp.id];
                if (child) { var r = getRollupThreshold(child, _seen); needed += r.needed; signers += r.signers; }
            });
            return { needed: needed, signers: plafondTest(signers, needed) };
        }
        // Ratio d'engagement d'un projet, selon son mode d'agregation du seuil.
        //  'somme' (defaut, historique) : engages / seuil, seuils additionnes.
        //  'toutes' (marche a deux cotes) : min des ratios des actions qui attendent le
        //  seuil — un cote vide met le projet a 0 % au lieu de 100 %. Le serveur envoie
        //  `progress` pour ces projets ; entre un projet et ses sous-projets on retient
        //  le plus contraignant.
        function projectRatio(project, _seen) {
            if (!project) return 0;
            if (project.thresholdAggregation === 'toutes') {
                _seen = _seen || {};
                if (_seen[project.id]) return 1;
                _seen[project.id] = 1;
                var own = typeof project.progress === 'number'
                    ? project.progress
                    : (function() { var n = project.needed || 0, s = project.signers || 0; return n > 0 ? Math.min(1, s / n) : 0; })();
                if (PLAFOND_TEST_ACTIF && own > PLAFOND_TEST_SEUIL) own = PLAFOND_TEST_SEUIL;
                var ratios = [own];
                (project.SubProjects || []).forEach(function(sp) {
                    var child = _projIndex[sp.id];
                    if (child) ratios.push(projectRatio(child, _seen));
                });
                return Math.min.apply(null, ratios);
            }
            var roll = getRollupThreshold(project);
            return roll.needed > 0 ? Math.min(1, roll.signers / roll.needed) : 0;
        }
        // Meme regle que le backend (utils/projectThreshold.aggregateRows), cote client.
        //  'somme'  : engages / seuils additionnes.
        //  'toutes' : min des ratios des actions qui attendent le seuil, chacun plafonne a 1
        //             (marche a deux cotes : 300 hotes + 0 voyageur = 0 %).
        // Sert quand le serveur n'envoie pas `progress` (dashboard, profil public).
        function aggregateActionRatio(actions, mode) {
            var rows = (actions || []).filter(function(a) { return (a.peopleNeeded || 0) > 0; });
            if (mode !== 'toutes') {
                var sumNeeded = rows.reduce(function(s, a) { return s + (a.peopleNeeded || 0); }, 0);
                return sumNeeded > 0 ? Math.min(1, rawSignerCount(rows) / sumNeeded) : 0;
            }
            var sides = rows.filter(function(a) { return !(a.actB4Threshold === '1' || a.actB4Threshold === 'active'); });
            if (!sides.length) sides = rows;
            if (!sides.length) return 0;
            return Math.min.apply(null, sides.map(function(a) {
                var n = a.peopleNeeded || 0;
                return n > 0 ? Math.min(1, getActionSignedCount(a) / n) : 1;
            }));
        }
        function countDescendants(project, _seen) {
            _seen = _seen || {};
            if (!project || _seen[project.id]) return 0;
            _seen[project.id] = 1;
            var n = 0;
            (project.SubProjects || []).forEach(function(sp) {
                n += 1;
                var child = _projIndex[sp.id];
                if (child) n += countDescendants(child, _seen);
            });
            return n;
        }
        function _hierBadgeStyle(bg, fg, br) {
            return 'display:inline-flex;align-items:center;gap:0.2rem;padding:2px 8px;border-radius:10px;font-size:0.68rem;font-weight:600;background:' + bg + ';color:' + fg + ';border:1px solid ' + br + ';margin-top:0.2rem';
        }
        // Badges de hierarchie d'une carte : chaine d'ancetres + nb de sous-projets
        function _hierBadgesFor(p) {
            var chain = getAncestorChain(p);
            var out = '';
            if (chain.length) {
                var names = chain.map(function(a) { return getTranslatedTitle(a); }).join(' > ');
                out += '<span style="' + _hierBadgeStyle('#e3f2fd', '#1565c0', '#bbdefb') + '" title="' + escapeHtml(names) + '">' + t('projects.subproject-of') + chain.map(function(a) { return escapeHtml(getTranslatedTitle(a)); }).join(' \u203a ') + '</span>';
            }
            var n = countDescendants(p);
            if (n > 0) {
                out += '<span style="' + _hierBadgeStyle('#f3e5f5', '#6a1b9a', '#e1bee7') + '">\ud83d\udccb ' + t('projects.subprojects-count', { n: n }) + '</span>';
            }
            return out;
        }
        function toggleSubProjectsFilter(btn) {
            showSubProjects = !showSubProjects;
            btn.classList.toggle('active-sort', showSubProjects);
            loadProjects(currentSort);
        }
        function _hierCounterText(shownRoots) {
            var txt = t('projects.count', { count: shownRoots });
            if (_hierTotal.subs > 0) txt += ' ' + t('projects.subprojects-extra', { n: _hierTotal.subs });
            return txt;
        }
        function _hideEngageHierarchy() {
            var el = document.getElementById('engage-hier-banner');
            if (el) { el.style.display = 'none'; el.innerHTML = ''; }
        }
        function filterProjects() {
            const q = document.getElementById('project-search').value.toLowerCase();
            var visible = 0;
            var total = 0;
            document.querySelectorAll('.project-card').forEach(function(card) {
                total++;
                var title = card.querySelector('h3');
                title = title ? title.textContent.toLowerCase() : '';
                var actions = card.getAttribute('data-actions') || '';
                var match = title.includes(q) || actions.includes(q);
                if (launchedFilterOn && card.getAttribute('data-launched') !== 'true') match = false;
                if (labelFilterActive.length > 0 && match) {
                    var cardLabels = card.getAttribute('data-labels') || '';
                    var hasLabel = labelFilterActive.some(function(l) { return cardLabels.indexOf(l) >= 0; });
                    if (!hasLabel) match = false;
                }
                card.style.display = match ? '' : 'none';
                if (match) visible++;
            });
            var counter = document.getElementById('project-counter');
            if (counter) {
                if (q.length === 0 && !launchedFilterOn) {
                    counter.textContent = _hierCounterText(visible);
                } else {
                    counter.textContent = visible + ' / ' + total + ' projets';
                }
            }
        }
        function createOrLogin() {
            if (authToken) { navigate('create-project'); }
            else { navigate('signup'); }
        }

// ========== AUTH ==========
        async function handleSignup(e) {
            e.preventDefault();
            const username = document.getElementById('signup-username').value;
            const email = document.getElementById('signup-email').value;
            const password = document.getElementById('signup-password').value;
            const postalCode = document.getElementById('signup-postal').value.trim() || null;
            const language = currentLang;
            const errEl = document.getElementById('signup-error');
            errEl.textContent = '';

            try {
                const res = await fetch(`${API}/user/sign-up`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, email, password, language, postalCode })
                });
                const data = await res.json();
                if (res.ok) {
                    toast(t('msg.signup-confirm'), 'success');
                    navigate('login');
                } else {
                    errEl.textContent = data.message || t('msg.signup-error-short');
                }
            } catch (e) {
                errEl.textContent = t('msg.server-error');
            }
        }

        async function handleLogin(e) {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;
            const errEl = document.getElementById('login-error');
            errEl.textContent = '';

            try {
                const res = await fetch(`${API}/user/log-in`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await res.json();
                if (res.ok) {
                    authToken = data.token;
                    localStorage.setItem('wikiaction_token', authToken);
                    currentUser = data.user || { email };
                    updateNav();
                    toast(t('msg.logged-in'), 'success');
                    navigate('projects');
                } else {
                    errEl.textContent = data.message || t('msg.bad-credentials');
                }
            } catch (e) {
                errEl.textContent = t('msg.server-error');
            }
        }

        function logout() {
            authToken = null;
            currentUser = null;
            localStorage.removeItem('wikiaction_token');
            updateNav();
            navigate('home');
        }

        // ========== PROJECTS ==========
        
        
        // ========== LABEL SYSTEM ==========
        var LABELS = {"culturel": {"icon": "🎭", "color": "#8B5CF6", "name_fr": "Culturel", "name_en": "Culture", "name_es": "Cultural", "name_it": "Culturale", "name_hi": "सांस्कृतिक"}, "autonomie-alimentaire": {"icon": "🥕", "color": "#16A34A", "name_fr": "Autonomie alimentaire", "name_en": "Food sovereignty", "name_es": "Soberanía alimentaria", "name_it": "Sovranità alimentare", "name_hi": "खाद्य संप्रभुता"}, "autonomie-vestimentaire": {"icon": "👕", "color": "#D97706", "name_fr": "Autonomie vestimentaire", "name_en": "Clothing sovereignty", "name_es": "Soberanía textil", "name_it": "Sovranità dell'abbigliamento", "name_hi": "वस्त्र संप्रभुता"}, "bien-commun": {"icon": "🌐", "color": "#2563EB", "name_fr": "Bien commun", "name_en": "Commons", "name_es": "Bien común", "name_it": "Bene comune", "name_hi": "सामान्य हित"}, "environnement": {"icon": "🌿", "color": "#059669", "name_fr": "Environnement", "name_en": "Environment", "name_es": "Medio ambiente", "name_it": "Ambiente", "name_hi": "पर्यावरण"}, "education": {"icon": "📚", "color": "#7C3AED", "name_fr": "Éducation", "name_en": "Education", "name_es": "Educación", "name_it": "Istruzione", "name_hi": "शिक्षा"}, "social": {"icon": "🤝", "color": "#DC2626", "name_fr": "Social", "name_en": "Social", "name_es": "Social", "name_it": "Sociale", "name_hi": "सामाजिक"}, "sante": {"icon": "🏥", "color": "#E11D48", "name_fr": "Santé", "name_en": "Health", "name_es": "Salud", "name_it": "Salute", "name_hi": "स्वास्थ्य"}, "mobilite": {"icon": "🚲", "color": "#0891B2", "name_fr": "Mobilité", "name_en": "Mobility", "name_es": "Movilidad", "name_it": "Mobilità", "name_hi": "गतिशीलता"}, "hospitalite": {"icon": "🏠", "color": "#CA8A04", "name_fr": "Hospitalité", "name_en": "Hospitality", "name_es": "Hospitalidad", "name_it": "Ospitalità", "name_hi": "आतिथ्य"}, "technologie": {"icon": "💻", "color": "#4F46E5", "name_fr": "Technologie", "name_en": "Technology", "name_es": "Tecnología", "name_it": "Tecnologia", "name_hi": "प्रौद्योगिकी"}, "souverainete-pharma": {"icon": "💊", "color": "#BE185D", "name_fr": "Souveraineté pharma", "name_en": "Pharma sovereignty", "name_es": "Soberanía farmacéutica", "name_it": "Sovranità farmaceutica", "name_hi": "औषधीय संप्रभुता"}, "sensibilisation": {"icon": "📢", "color": "#F59E0B", "name_fr": "Sensibilisation", "name_en": "Awareness", "name_es": "Sensibilización", "name_it": "Sensibilizzazione", "name_hi": "जागरूकता"}, "habitudes-de-consommation": {"icon": "🛒", "color": "#10B981", "name_fr": "Habitudes de consommation", "name_en": "Consumption habits", "name_es": "Hábitos de consumo", "name_it": "Abitudini di consumo", "name_hi": "उपभोग की आदतें"}, "solidarite": {"icon": "❤️", "color": "#EF4444", "name_fr": "Solidarité", "name_en": "Solidarity", "name_es": "Solidaridad", "name_it": "Solidarietà", "name_hi": "एकजुटता"}, "construction-collaborative": {"icon": "🔨", "color": "#6366F1", "name_fr": "Construction collaborative", "name_en": "Collaborative building", "name_es": "Construcción colaborativa", "name_it": "Costruzione collaborativa", "name_hi": "सहयोगी निर्माण"}};

        var SKILLS = {"jardinage":{"icon":"\ud83c\udf31","name_fr":"Jardinage","name_en":"Gardening","name_es":"Jardiner\u00eda","name_it":"Giardinaggio","name_hi":"\u092c\u093e\u0917\u0935\u093e\u0928\u0940"},"construction":{"icon":"\ud83e\uddf1","name_fr":"Construction","name_en":"Construction","name_es":"Construcci\u00f3n","name_it":"Costruzione","name_hi":"\u0928\u093f\u0930\u094d\u092e\u093e\u0923"},"menuiserie":{"icon":"\ud83e\ude9a","name_fr":"Menuiserie","name_en":"Carpentry","name_es":"Carpinter\u00eda","name_it":"Falegnameria","name_hi":"\u092c\u0922\u093c\u0908\u0917\u093f\u0930\u0940"},"plomberie":{"icon":"\ud83d\udd27","name_fr":"Plomberie","name_en":"Plumbing","name_es":"Fontaner\u00eda","name_it":"Idraulica","name_hi":"\u0928\u0932\u0938\u093e\u091c\u0940"},"electricite":{"icon":"\u26a1","name_fr":"\u00c9lectricit\u00e9","name_en":"Electricity","name_es":"Electricidad","name_it":"Elettricit\u00e0","name_hi":"\u092c\u093f\u091c\u0932\u0940"},"couture":{"icon":"\ud83e\uddf5","name_fr":"Couture","name_en":"Sewing","name_es":"Costura","name_it":"Cucito","name_hi":"\u0938\u093f\u0932\u093e\u0908"},"cuisine":{"icon":"\ud83c\udf73","name_fr":"Cuisine","name_en":"Cooking","name_es":"Cocina","name_it":"Cucina","name_hi":"\u0916\u093e\u0928\u093e \u092a\u0915\u093e\u0928\u093e"},"soins":{"icon":"\ud83e\ude7a","name_fr":"Soins","name_en":"Care","name_es":"Cuidados","name_it":"Cura","name_hi":"\u0926\u0947\u0916\u092d\u093e\u0932"},"enseignement":{"icon":"\ud83d\udcd6","name_fr":"Enseignement","name_en":"Teaching","name_es":"Ense\u00f1anza","name_it":"Insegnamento","name_hi":"\u0936\u093f\u0915\u094d\u0937\u0923"},"communication":{"icon":"\ud83d\udce3","name_fr":"Communication","name_en":"Communication","name_es":"Comunicaci\u00f3n","name_it":"Comunicazione","name_hi":"\u0938\u0902\u091a\u093e\u0930"},"informatique":{"icon":"\ud83d\udcbb","name_fr":"Informatique","name_en":"IT","name_es":"Inform\u00e1tica","name_it":"Informatica","name_hi":"\u0938\u0942\u091a\u0928\u093e \u092a\u094d\u0930\u094c\u0926\u094d\u092f\u094b\u0917\u093f\u0915\u0940"},"design":{"icon":"\ud83c\udfa8","name_fr":"Design","name_en":"Design","name_es":"Dise\u00f1o","name_it":"Design","name_hi":"\u0921\u093f\u091c\u093c\u093e\u0907\u0928"},"logistique":{"icon":"\ud83d\udefb","name_fr":"Logistique","name_en":"Logistics","name_es":"Log\u00edstica","name_it":"Logistica","name_hi":"\u0930\u0938\u0926"},"comptabilite":{"icon":"\ud83d\udcca","name_fr":"Comptabilit\u00e9","name_en":"Accounting","name_es":"Contabilidad","name_it":"Contabilit\u00e0","name_hi":"\u0932\u0947\u0916\u093e\u0902\u0915\u0928"},"juridique":{"icon":"\u2696\ufe0f","name_fr":"Juridique","name_en":"Legal","name_es":"Jur\u00eddico","name_it":"Legale","name_hi":"\u0915\u093e\u0928\u0942\u0928\u0940"},"mecanique":{"icon":"\ud83d\udd29","name_fr":"M\u00e9canique","name_en":"Mechanics","name_es":"Mec\u00e1nica","name_it":"Meccanica","name_hi":"\u092f\u093e\u0902\u0924\u094d\u0930\u093f\u0915\u0940"},"soudure":{"icon":"\ud83d\udd25","name_fr":"Soudure","name_en":"Welding","name_es":"Soldadura","name_it":"Saldatura","name_hi":"\u0935\u0947\u0932\u094d\u0921\u093f\u0902\u0917"},"peinture":{"icon":"\ud83d\udd8c\ufe0f","name_fr":"Peinture","name_en":"Painting","name_es":"Pintura","name_it":"Pittura","name_hi":"\u091a\u093f\u0924\u094d\u0930\u0915\u0932\u093e"},"musique":{"icon":"\ud83c\udfb5","name_fr":"Musique","name_en":"Music","name_es":"M\u00fasica","name_it":"Musica","name_hi":"\u0938\u0902\u0917\u0940\u0924"},"photo-video":{"icon":"\ud83d\udcf7","name_fr":"Photo/Vid\u00e9o","name_en":"Photo/Video","name_es":"Foto/Video","name_it":"Foto/Video","name_hi":"\u092b\u094b\u091f\u094b/\u0935\u0940\u0921\u093f\u092f\u094b"}};

        function labelName(l) { if (!l) return ''; return l['name_' + currentLang] || l.name_en || l.name_fr; }
        function skillName(s) { if (!s) return ''; return s['name_' + currentLang] || s.name_en || s.name_fr; }

        var labelFilterActive = [];
        
        function getLabelBadge(key) {
            var l = LABELS[key];
            if (!l) return '';
            return '<span class="label-badge" style="background:' + l.color + '15;color:' + l.color + ';border:1px solid ' + l.color + '40;cursor:pointer" onclick="event.stopPropagation();navigateToSearchByLabel(\'' + key + '\')" title="' + labelName(l) + '"><span class="label-icon">' + l.icon + '</span>' + labelName(l) + '</span>';
        }
        
        function getLabelBadges(labels) {
            if (!labels || !Array.isArray(labels)) return '';
            return labels.map(function(k) { return getLabelBadge(k); }).join(' ');
        }
        
        function toggleLabelFilter(key, el) {
            var idx = labelFilterActive.indexOf(key);
            if (idx >= 0) {
                labelFilterActive.splice(idx, 1);
                if (el) el.classList.remove('active');
            } else {
                labelFilterActive.push(key);
                if (el) el.classList.add('active');
            }
            filterProjects();
        }

        // Search actions filter state (declared here for navigateToSearchByLabel access)
        let _saSelectedLabels = [];
        let _saSelectedScope = '';
        let _saSelectedType = '';
        let _saSelectedPaid = '';

        function navigateToSearchByLabel(labelKey) {
            _saSelectedLabels = [labelKey];
            _saSelectedScope = '';
            _saSelectedType = '';
            _saSelectedPaid = '';
            navigate('search-actions');
        }
        
        function renderLabelFilterBar() {
            var html = '<div class="label-filter-bar">';
            Object.keys(LABELS).forEach(function(key) {
                var l = LABELS[key];
                html += '<button class="label-filter-btn" onclick="toggleLabelFilter(\'' + key + '\', this)"><span class="filter-icon">' + l.icon + '</span>' + labelName(l) + '</button>';
            });
            html += '</div>';
            return html;
        }
        
        function getTranslatedTitle(p, lang) {
            if (!p) return '';
            lang = lang || currentLang;
            var t = p.translations && p.translations[lang];
            return (t && t.title) || p.title || '';
        }

        function formatProjectTitle(title) {
            if (!title) return '';
            var sep = title.indexOf(' \u2014 ');
            if (sep > 0) {
                var main = escapeHtml(title.substring(0, sep));
                var sub = escapeHtml(title.substring(sep + 3));
                return '<span class="project-title-main">' + main + '</span><span class="project-title-sub">' + sub + '</span>';
            }
            return escapeHtml(title);
        }
        function getTranslatedDesc(p, lang) {
            if (!p) return '';
            lang = lang || currentLang;
            var t = p.translations && p.translations[lang];
            return (t && t.description) || p.description || '';
        }
        
        async function loadProjects(sortBy = 'date') {
            // Toggle direction if same sort clicked again
            if (sortBy === currentSort) {
                projectSortDir *= -1;
            } else {
                projectSortDir = -1; // default descending for new sort
            }
            // Save sort preference
            currentSort = sortBy;
            const container = document.getElementById('projects-list');
            container.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

            try {
                const uid = authToken ? (currentUser ? currentUser.id : '') : '';
                const res = await fetch(`${API}/project/listData${uid ? '?userId=' + uid : ''}`, entetesSite());
                const data = await res.json();
                let projects = (data.projects || []).filter(function(p) { return p.isPublished !== false; });
                // Index complet : necessaire pour remonter la chaine et agreger les seuils
                _buildProjectIndex(projects);
                _hierTotal = {
                    roots: projects.filter(function(p) { return !p.ParentProject; }).length,
                    subs:  projects.filter(function(p) { return !!p.ParentProject; }).length
                };
                // Seuils agreges : parent = seuil propre + somme recursive des sous-projets
                projects.forEach(function(p) {
                    var _r = getRollupThreshold(p);
                    p._rollNeeded = _r.needed;
                    p._rollSigners = _r.signers;
                });
                
                // Sort
                if (currentSort === 'size') {
                    projects.sort((a, b) => {
                        const neededA = a._rollNeeded || 0;
                        const neededB = b._rollNeeded || 0;
                        return projectSortDir * (neededB - neededA);
                    });
                } else if (currentSort === 'engaged') {
                    projects.sort((a, b) => {
                        const signedA = a._rollSigners || 0;
                        const signedB = b._rollSigners || 0;
                        return projectSortDir * (signedB - signedA);
                    });
                } else if (currentSort === 'scope') {
                    const scopeOrder = { local: 1, regional: 2, national: 3, international: 4 };
                    projects.sort((a, b) => projectSortDir * ((scopeOrder[a.scope] || 9) - (scopeOrder[b.scope] || 9)));
                } else if (currentSort === 'seuil') {
                    projects.sort((a, b) => {
                        const neededA = a._rollNeeded || 0;
                        const signedA = a._rollSigners || 0;
                        const pctA = projectRatio(a) * 100;

                        const neededB = b._rollNeeded || 0;
                        const signedB = b._rollSigners || 0;
                        const pctB = projectRatio(b) * 100;

                        return projectSortDir * (Math.abs(100 - pctA) - Math.abs(100 - pctB));
                    });
                } else if (currentSort === 'votes') {
                    projects.sort((a, b) => projectSortDir * ((b.voteScore || 0) - (a.voteScore || 0)));
                }
                // Default 'date': keep API order (createdAt DESC)
                if (currentSort === 'date' && projectSortDir === 1) {
                    projects.reverse();
                }
                
                // Filtre hierarchie : racines seules par defaut (les sous-projets se decouvrent en descendant)
                if (!showSubProjects) {
                    projects = projects.filter(function(p) { return !p.ParentProject; });
                }
                // Apply scope filter
                if (!projectScopeFilter.includes('all')) {
                    projects = projects.filter(function(p) { return projectScopeFilter.includes(p.scope); });
                }
                // Apply launched filter
                if (launchedFilterOn) {
                    projects = projects.filter(function(p) { return p.isLaunched; });
                }

                document.querySelectorAll('#sort-date, #sort-size, #sort-engaged, #sort-seuil, #sort-votes').forEach(b => b.classList.remove('active-sort'));
                const ab = document.getElementById('sort-' + currentSort);
                if (ab) {
                    ab.classList.add('active-sort');
                    // Update arrow
                    var arrow = projectSortDir === -1 ? ' \u25BC' : ' \u25B2';
                    var baseLabel = ab.textContent.replace(/ [\u25B2\u25BC]/g, '');
                    ab.textContent = baseLabel + arrow;
                }
                if (launchedFilterOn) { var lb = document.getElementById('sort-launched'); if (lb) lb.classList.add('active-sort'); }
                
                if (!projects.length) {
                    container.innerHTML = `
                        <div class="empty-state">
                            <div class="icon">🌱</div>
                            <h3>${t('projects.no-projects')}</h3>
                            <p>${t('projects.no-projects-sub')}</p>
                            ${authToken ? '<button class="btn btn-primary" onclick="navigate(\'create-project\')" style="margin-top:1rem">' + t('empty.create-project') + '</button>' : ''}
                        </div>
                    `;
                    return;
                }

                var header = document.getElementById('projects-header'); if(header) header.innerHTML = renderLabelFilterBar() + '<div id="project-counter" style="text-align:center;color:var(--gray);font-size:0.85rem;margin-bottom:0.5rem">' + _hierCounterText(projects.length) + '</div><input type="text" id="project-search" placeholder="' + t('home.search') + '" style="display:block;width:100%;max-width:560px;margin:0 auto 1rem auto;padding:0.95rem 1.2rem 0.95rem 3rem;border:1px solid #dfe1e5;border-radius:28px;font-size:1.05rem;outline:none;background:white;color:var(--dark);box-shadow:0 1px 6px rgba(32,33,36,0.08);transition:all 0.2s;" onfocus="this.style.boxShadow=\'0 1px 8px rgba(32,33,36,0.18);border-color:rgba(223,225,229,0)\'" onblur="this.style.boxShadow=\'0 1px 6px rgba(32,33,36,0.08);border-color:#dfe1e5\'" oninput="filterProjects()">'; container.innerHTML = '<div class="project-list" id="project-list">' + projects.map(p => {
                    const totalNeeded = p._rollNeeded || p.needed || 0;
                    const totalSigned = p._rollSigners || p.signers || 0;
                    // Le % suit le mode d'agregation du projet ('somme' ou 'toutes') — projectRatio().
                    const pct = Math.round(projectRatio(p) * 100);
                    const actionNames = '';
                    return `
                    <div class="project-card" data-launched="${p.isLaunched ? 'true' : 'false'}" data-labels="${(p.labels || []).join(',')}" data-actions="${escapeHtml(actionNames)}" data-ttitle="${escapeHtml(getTranslatedTitle(p).toLowerCase())}" style="display:flex;gap:0;align-items:stretch">
                        <div class="vote-col" style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:42px;padding:0.3rem 0;gap:0.1rem;border-right:1px solid #eee;user-select:none">
                            <button onclick="event.stopPropagation();voteOnProject('${p.id}',1)" class="vote-btn ${p.userVote===1?'voted-up':''}" title="${t('projects.upvote')}" style="background:none;border:none;cursor:pointer;font-size:1rem;padding:0;line-height:1;color:${p.userVote===1?'var(--gold-dark)':'#999'}">▲</button>
                            <span style="font-size:0.85rem;font-weight:700;color:${(p.voteScore||0)>0?'#27ae60':(p.voteScore||0)<0?'#e74c3c':'#999'}">${p.voteScore||0}</span>
                            <button onclick="event.stopPropagation();voteOnProject('${p.id}',-1)" class="vote-btn ${p.userVote===-1?'voted-down':''}" title="${t('projects.downvote')}" style="background:none;border:none;cursor:pointer;font-size:1rem;padding:0;line-height:1;color:${p.userVote===-1?'#e74c3c':'#999'}">▼</button>
                        </div>
                        <a href="${basePath}${avecLangue('/projets/' + p.id)}" style="flex:1;cursor:pointer;padding:1.5rem 2rem 1.5rem 1rem;display:flex;justify-content:space-between;align-items:center;text-decoration:none;color:inherit" onclick="event.preventDefault();viewProject('${p.id}')">
                        <div class="project-info">
                            <h3>${p.isLaunched ? '<span style="color:#27ae60;font-size:0.8rem;margin-right:0.3rem">🚀</span>' : ''}${formatProjectTitle(getTranslatedTitle(p))}</h3>
                            <p>${escapeHtml((getTranslatedDesc(p) || '').substring(0, 120))}${(getTranslatedDesc(p) || '').length > 120 ? '...' : ''}</p>
                        </div>
                        <div class="project-meta">
                            <span class="card-scope-label">${scopeLabel(p.scope, p.location)}</span>${_hierBadgesFor(p)}
                            <div style="display:flex;flex-wrap:wrap;gap:0.2rem;margin-top:0.2rem">${getLabelBadges(p.labels)}</div>${((p.hasPaid) || (p.SubProjects || []).some(sp => (sp.Actions || []).some(a => a.isPaid))) ? '<span style="display:inline-flex;align-items:center;gap:0.2rem;padding:2px 8px;border-radius:10px;font-size:0.72rem;font-weight:700;background:#d4edda;color:#155724;border:1px solid #c3e6cb;margin-top:0.2rem">💰 Rémunéré</span>' : ''}
                            <div class="card-bubble-wrap">
                                <div class="card-bubble" style="background:${colorForBubble(pct/100).fill}">${pct}%${p.isLaunched ? ' 🚀' : ''}</div>
                                <span class="card-bubble-sub">(${Math.round(totalSigned)}/${totalNeeded})</span>
                            </div>
                        </div>
                        </a>
                    </div>`;
                }).join('') + '</div>';
            } catch (e) {
                container.innerHTML = '<div class="empty-state"><h3>'+t('stats.error')+'</h3></div>';
            }
        }

        async function voteOnProject(projectId, value) {
            if (!authToken) { navigate('login'); return; }
            const uid = currentUser ? currentUser.id : null;
            if (!uid) { navigate('login'); return; }
            try {
                const res = await fetch(`${API}/project/vote`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
                    body: JSON.stringify({ projectId, value })
                });
                const data = await res.json();
                if (res.ok && data.score !== undefined) {
                    // Update the card in-place
                    loadProjects(currentSort);
                } else {
                    alert(data.message || 'Erreur');
                }
            } catch(e) { console.error('Vote error:', e); }
        }


        // === METRO LINE WIZARD — Multi-line ===
        const PROJECT_STEPS = 7;
        function getActionStepCount(idx) {
            const a = (idx !== undefined && cpActionLines[idx]) ? cpActionLines[idx] : {};
            const hasAddr = a.actionLocation === 'public';
            const base = hasAddr ? 8 : 7;
            const extra = 3; // tags + paid + unit
            const isFirst = (idx === 0);
            const depAdj = isFirst ? -1 : 0; // first action has no dep step
            if (!a.actionType) return base + extra + depAdj;
            if (a.actionType === 'one-time') return base + 3 + extra + depAdj;
            if (a.actionType === 'repeated') return base + 4 + extra + depAdj;
            if (a.actionType === 'ongoing') return base + 2 + extra + depAdj;
            return base + extra + depAdj;
        }
        const ACTION_STEPS_PER_LINE = 3; // fallback
        const ACTION_COLORS = ['#6B8CA6', '#6B8CA6', '#6B8CA6', '#6B8CA6', '#6B8CA6', '#6B8CA6', '#6B8CA6', '#6B8CA6'];
        function getActionLabels() { return Array.from({length:8}, (_,i) => `${t('metro.action-line')} ${i+1}`); }

        let cpProjectStep = 1;
        let cpActiveLine = 'project'; // 'project' or action index
        let cpActionStep = 1;
        let cpActionLines = []; // [{title, desc, seuil}]
        let cpEditingActionIdx = -1; // which action line we're editing
        let pendingActions = [];
        window._cpScope = null;
        window._cpEditingProjectId = null; // null = create mode, project ID = edit mode
        window._cpEditShowForm = false; // in edit mode, hide project form until station click

        function getProjectStations() { return [
            { key: 'scope', label: t('metro.station-scope') || 'Portée' },
            { key: 'location', label: t('metro.station-location') || 'Lieu' },
            { key: 'title', label: t('metro.station-title') || 'Titre' },
            { key: 'problem', label: t('metro.station-problem') || 'Problème' },
            { key: 'solution', label: t('metro.station-solution') || 'Solution' },
            { key: 'mobilize', label: t('metro.station-threshold') || 'Seuil' },
            { key: 'dates', label: t('metro.station-dates') || 'Dates' }
        ]; }
        const projectStations = getProjectStations();

        function getActionStations(idx) {
            const a = (idx !== undefined && cpActionLines[idx]) ? cpActionLines[idx] : {};
            const hasAddr = a.actionLocation === 'public';
            const base = [
                { key: 'title', label: t('metro.station-action-title') || 'Titre' },
                { key: 'location', label: t('metro.station-action-location') || 'Lieu' }
            ];
            if (hasAddr) base.push({ key: 'address', label: t('metro.station-action-address') || 'Adresse' });
            base.push(
                { key: 'desc', label: t('metro.station-action-desc') || 'Description' },
                { key: 'people', label: t('metro.station-action-seuil') || 'Seuil' },
                { key: 'deadline', label: t('metro.station-deadline') || 'Délai' },
                { key: 'duration', label: t('metro.station-duration') || 'Durée' },
                { key: 'type', label: t('metro.station-type') || 'Type' }
            );
            if (!a.actionType) return base;
            if (a.actionType === 'one-time') {
                const arr = [...base,
                    { key: 'dates', label: t('metro.station-dates') || 'Dates' },
                    { key: 'b4', label: t('metro.station-b4') || 'Avant?' }
                ];
                if (idx !== 0) arr.push({ key: 'dep', label: t('metro.station-dep') || 'Dépend.' });
                arr.push({ key: 'tags', label: t('metro.station-tags') || 'Compétences' },
                         { key: 'paid', label: t('metro.station-paid') || 'Rémunération' });
                return arr;
            }
            if (a.actionType === 'repeated') {
                const arr = [...base,
                    { key: 'dates', label: t('metro.station-dates') || 'Dates' },
                    { key: 'days', label: t('metro.station-days') || 'Jours' },
                    { key: 'b4', label: t('metro.station-b4') || 'Avant?' }
                ];
                if (idx !== 0) arr.push({ key: 'dep', label: t('metro.station-dep') || 'Dépend.' });
                arr.push({ key: 'tags', label: t('metro.station-tags') || 'Compétences' },
                         { key: 'paid', label: t('metro.station-paid') || 'Rémunération' });
                return arr;
            }
            if (a.actionType === 'ongoing') {
                const arr = [...base,
                    { key: 'b4', label: t('metro.station-b4') || 'Avant?' }
                ];
                if (idx !== 0) arr.push({ key: 'dep', label: t('metro.station-dep') || 'Dépend.' });
                arr.push({ key: 'tags', label: t('metro.station-tags') || 'Compétences' },
                         { key: 'paid', label: t('metro.station-paid') || 'Rémunération' });
                return arr;
            }
            return base;
        }

        function toggleTimelessDates() {
            const timeless = document.getElementById('proj-timeless').checked;
            const grid = document.getElementById('proj-dates-grid');
            if (grid) {
                grid.style.display = timeless ? 'none' : 'grid';
                grid.querySelectorAll('input').forEach(inp => {
                    if (timeless) { inp.value = ''; inp.disabled = true; }
                    else { inp.disabled = false; }
                });
            }
        }

        function buildMetroLine(lineId, stations, currentStep, color, label) {
            const n = stations.length;
            const isMobile = window.innerWidth < 500;
            const padX = isMobile ? 25 : 40;
            const totalW = n <= 3 ? (isMobile ? 220 : 300) : (isMobile ? 280 : 560);
            const spacing = (totalW - 2 * padX) / (n - 1);
            const cy = 28;
            let svg = '';

            // Background track
            svg += `<line x1="${padX}" y1="${cy}" x2="${totalW - padX}" y2="${cy}" class="metro-track"/>`;

            // Progress track
            const filledStep = Math.min(currentStep, n + 1) - 1;
            if (filledStep > 0) {
                const progressX = padX + Math.min(filledStep, n - 1) * spacing;
                svg += `<line x1="${padX}" y1="${cy}" x2="${progressX}" y2="${cy}" class="metro-track-progress" style="stroke:${color}"/>`;
            }

            // Stations
            for (let i = 0; i < n; i++) {
                const cx = padX + i * spacing;
                const stepNum = i + 1;
                const isDone = stepNum < currentStep;
                const isActive = stepNum === currentStep && currentStep <= n;
                let circleStyle = '';
                let extra = '';
                const r = isActive ? 12 : (isDone ? 10 : 8);

                if (isDone) {
                    circleStyle = `fill:${color};stroke:${color};stroke-width:2`;
                    extra = `<text x="${cx}" y="${cy + 4}" class="metro-check" text-anchor="middle" font-size="11">✓</text>`;
                } else if (isActive) {
                    circleStyle = `fill:white;stroke:${color};stroke-width:3.5`;
                } else {
                    circleStyle = `fill:white;stroke:#ccc;stroke-width:2.5`;
                }

                const labelClass = isDone ? 'done' : (isActive ? 'active' : '');
                const clickHandler = lineId === 'project' ? `onclick="cpGoToProjectStep(${stepNum})"` : `onclick="cpGoToActionStep(${stepNum}, parseInt('${lineId.replace('action-', '')}'))"` ;

                svg += `<circle cx="${cx}" cy="${cy}" r="${r}" style="${circleStyle}" class="metro-station-circle${isActive ? ' metro-pulse' : ''}" ${clickHandler}/>`;
                svg += extra;
                svg += `<text x="${cx}" y="${cy + 26}" class="metro-station-label ${labelClass}" style="${isDone ? 'fill:' + color : ''}">${stations[i].label}</text>`;
            }

            return `<div class="metro-line-wrapper">
                <div class="metro-line-label" style="color:${color}">${label}</div>
                <div class="metro-line-scroll">
                    <svg class="metro-line-svg ${lineId === 'project' ? 'project-line' : ''}" viewBox="0 0 ${totalW} 70" xmlns="http://www.w3.org/2000/svg">${svg}</svg>
                </div>
            </div>`;
        }

        function buildMetroLines() {
            const container = document.getElementById('metro-wizard-lines');
            if (!container) return;
            let html = '';

            // Project line (standalone)
            const projectDisplayStep = window._cpEditingProjectId ? PROJECT_STEPS + 1 : cpProjectStep;
            html += buildMetroLine('project', getProjectStations(), projectDisplayStep, '#DDA965', t('metro.project-label') || 'Projet');

            // Action lines (combined in single SVG)
            if (cpActionLines.length > 0) {
                html += buildAllActionLines();
            }

            container.innerHTML = html;
        }

        function wrapTextLines(text, maxChars) {
            if (!text || text.length <= maxChars) return [text || ''];
            var words = text.split(' ');
            var lines = [];
            var cur = '';
            for (var wi = 0; wi < words.length; wi++) {
                var w = words[wi];
                if ((cur + ' ' + w).trim().length > maxChars) {
                    if (cur) lines.push(cur);
                    cur = w.length > maxChars ? w.substring(0, maxChars - 1) + '\u2026' : w;
                } else {
                    cur = (cur + ' ' + w).trim();
                }
            }
            if (cur) lines.push(cur);
            return lines.slice(0, 2);
        }

        function buildAllActionLines() {
            const n = cpActionLines.length;
            const isMobile = window.innerWidth < 500;
            const lineHeight = isMobile ? 48 : 55;
            const labelWidth = isMobile ? 75 : 160;
            const padX = isMobile ? 20 : 40;
            const isEditMode = !!window._cpEditingProjectId;
            let maxStations = 0;
            cpActionLines.forEach((_, idx) => {
                const st = getActionStations(idx);
                if (st.length > maxStations) maxStations = st.length;
            });
            const totalW = maxStations <= 3 ? (isMobile ? 180 : 300) : (isMobile ? 240 : 560);
            const svgHeight = lineHeight * n + 15;
            const svgWidth = totalW + labelWidth;

            if (isEditMode) {
                // EDIT MODE: separate lines with delete buttons, no click handlers
                let html = '';
                cpActionLines.forEach((action, idx) => {
                    const color = ACTION_COLORS[idx % ACTION_COLORS.length];
                    const stations = getActionStations(idx);
                    const sn = stations.length;
                    const spacing = (totalW - 2 * padX) / (sn - 1);
                    let svg = '';

                    const rawLabel = action.title || (t('action.word') + ' ' + (idx + 1));
                    const labelLines = wrapTextLines(rawLabel.toUpperCase(), 20);
                    const labelYStart = labelLines.length === 1 ? 26 : 16;
                    for (var li = 0; li < labelLines.length; li++) {
                        svg += '<text x="5" y="' + (labelYStart + li * 13) + '" style="font-size:9.5px;font-weight:700;text-transform:uppercase;fill:' + color + ';letter-spacing:0.3px">' + escapeHtml(labelLines[li]) + '</text>';
                    }

                    const trackStartX = labelWidth + padX;
                    const trackEndX = trackStartX + (sn - 1) * spacing;
                    svg += '<line x1="' + trackStartX + '" y1="22" x2="' + trackEndX + '" y2="22" class="action-track-cold"/>';

                    const activeStep = (cpActiveLine === 'action' && cpEditingActionIdx === idx) ? cpActionStep : (isActionComplete(idx) ? getActionStepCount(idx) + 1 : getActionFilledStep(idx));
                    const filledStep = Math.min(activeStep, sn + 1) - 1;
                    if (filledStep > 0) {
                        const progressX = trackStartX + Math.min(filledStep, sn - 1) * spacing;
                        svg += '<line x1="' + trackStartX + '" y1="22" x2="' + progressX + '" y2="22" class="metro-track-progress" style="stroke:' + color + '"/>';
                    }

                    for (let si = 0; si < sn; si++) {
                        const cx = trackStartX + si * spacing;
                        const stepNum = si + 1;
                        const isDone = stepNum < activeStep;
                        const isActive = stepNum === activeStep && activeStep <= sn;
                        const r = isActive ? 11 : (isDone ? 9 : 7);

                        if (isDone) {
                            svg += '<circle cx="' + cx + '" cy="22" r="' + r + '" style="fill:' + color + ';stroke:' + color + ';stroke-width:2" class="metro-station-circle"/>';
                            svg += '<text x="' + cx + '" y="26" class="metro-check" text-anchor="middle" font-size="10">\u2713</text>';
                            svg += '<text x="' + cx + '" y="44" class="metro-station-label done" style="fill:' + color + '">' + stations[si].label + '</text>';
                        } else if (isActive) {
                            svg += '<circle cx="' + cx + '" cy="22" r="' + r + '" style="fill:white;stroke:' + color + ';stroke-width:3.5" class="metro-station-circle metro-pulse"/>';
                            svg += '<text x="' + cx + '" y="44" class="metro-station-label active" style="fill:' + color + '">' + stations[si].label + '</text>';
                        } else {
                            svg += '<circle cx="' + cx + '" cy="22" r="' + r + '" style="fill:var(--action-cold,#6B8CA6);stroke:var(--action-cold,#6B8CA6);stroke-width:2.5;opacity:0.45" class="metro-station-circle"/>';
                            svg += '<text x="' + cx + '" y="44" class="metro-station-label" style="fill:var(--action-cold,#6B8CA6)">' + stations[si].label + '</text>';
                        }
                    }

                    html += '<div style="display:flex;align-items:center;gap:' + (isMobile ? '0.2rem' : '0.5rem') + ';margin-bottom:0.3rem">' +
                        '<div class="metro-line-scroll" style="flex:1;' + (isMobile ? 'overflow-x:hidden' : 'overflow-x:auto') + '">' +
                        '<svg class="metro-line-svg" style="' + (isMobile ? 'width:100%;height:auto;max-height:60px' : 'min-width:' + svgWidth + 'px;height:70px') + '" viewBox="0 0 ' + svgWidth + ' 70" preserveAspectRatio="xMinYMid meet" xmlns="http://www.w3.org/2000/svg">' + svg + '</svg>' +
                        '</div>' +
                        '<button type="button" onclick="cpRemoveActionFromEdit(' + idx + ')" style="flex-shrink:0;background:transparent;border:1px solid #cc4444;color:#cc4444;border-radius:6px;padding:' + (isMobile ? '0.2rem 0.4rem' : '0.3rem 0.6rem') + ';font-size:' + (isMobile ? '0.7rem' : '0.78rem') + ';cursor:pointer;white-space:nowrap">' + (isMobile ? '\u2715' : '\u2715 ' + (t('project.delete-action') || 'Supprimer')) + '</button>' +
                        '</div>';
                });

                html += '<div style="text-align:center;margin-top:1rem">' +
                    '<button type="button" onclick="cpAddActionToEdit()" style="background:transparent;border:2px dashed var(--gold);color:var(--gold);font-weight:600;padding:0.6rem 1.5rem;border-radius:10px;cursor:pointer">+ ' + (t('metro.add-action-next') || 'Ajouter une action') + '</button></div>';
                return html;
            }

            // NORMAL MODE (creation): combined SVG
            let allSvg = '';
            cpActionLines.forEach((action, idx) => {
                const color = ACTION_COLORS[idx % ACTION_COLORS.length];
                const stations = getActionStations(idx);
                const sn = stations.length;
                const activeStep = (cpActiveLine === 'action' && cpEditingActionIdx === idx) ? cpActionStep : (isActionComplete(idx) ? getActionStepCount(idx) + 1 : getActionFilledStep(idx));
                const yOffset = idx * lineHeight;
                const cy = yOffset + 22;

                const rawLabel = action.title || (t('action.word') + ' ' + (idx + 1));
                const labelLines = wrapTextLines(rawLabel.toUpperCase(), 20);
                const baseY = cy + 4;
                const startY = labelLines.length === 1 ? baseY : baseY - 7;
                for (var li = 0; li < labelLines.length; li++) {
                    allSvg += '<text x="5" y="' + (startY + li * 13) + '" style="font-size:9.5px;font-weight:700;text-transform:uppercase;fill:' + color + ';letter-spacing:0.3px">' + escapeHtml(labelLines[li]) + '</text>';
                }

                const trackStartX = labelWidth + padX;
                const spacing = (totalW - 2 * padX) / (sn - 1);
                const trackEndX = trackStartX + (sn - 1) * spacing;
                allSvg += '<line x1="' + trackStartX + '" y1="' + cy + '" x2="' + trackEndX + '" y2="' + cy + '" class="action-track-cold"/>';

                const filledStep = Math.min(activeStep, sn + 1) - 1;
                if (filledStep > 0) {
                    const progressX = trackStartX + Math.min(filledStep, sn - 1) * spacing;
                    allSvg += '<line x1="' + trackStartX + '" y1="' + cy + '" x2="' + progressX + '" y2="' + cy + '" class="metro-track-progress" style="stroke:' + color + '"/>';
                }

                for (let i = 0; i < sn; i++) {
                    const cx = trackStartX + i * spacing;
                    const stepNum = i + 1;
                    const isDone = stepNum < activeStep;
                    const isActive = stepNum === activeStep && activeStep <= sn;
                    let circleStyle = '';
                    let extra = '';
                    const r = isActive ? 11 : (isDone ? 9 : 7);

                    if (isDone) {
                        circleStyle = 'fill:' + color + ';stroke:' + color + ';stroke-width:2';
                        extra = '<text x="' + cx + '" y="' + (cy + 4) + '" class="metro-check" text-anchor="middle" font-size="10">\u2713</text>';
                    } else if (isActive) {
                        circleStyle = 'fill:white;stroke:' + color + ';stroke-width:3.5';
                    } else {
                        circleStyle = 'fill:var(--action-cold,#6B8CA6);stroke:var(--action-cold,#6B8CA6);stroke-width:2.5;opacity:0.45';
                    }

                    const labelClass = isDone ? 'done' : (isActive ? 'active' : '');
                    const labelFill = isDone ? 'fill:' + color : (isActive ? '' : 'fill:var(--action-cold,#6B8CA6)');
                    const clickHandler = 'onclick="cpGoToActionStep(' + stepNum + ', ' + idx + ')"';

                    allSvg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" style="' + circleStyle + '" class="metro-station-circle' + (isActive ? ' metro-pulse' : '') + '" ' + clickHandler + '/>';
                    allSvg += extra;
                    allSvg += '<text x="' + cx + '" y="' + (cy + 22) + '" class="metro-station-label ' + labelClass + '" style="' + labelFill + '">' + stations[i].label + '</text>';
                }
            });

            return '<div class="metro-line-wrapper">' +
                '<div class="metro-line-scroll">' +
                '<svg class="metro-line-svg" style="' + (isMobile ? 'width:100%;height:auto' : 'min-width:' + svgWidth + 'px;height:' + svgHeight + 'px') + '" viewBox="0 0 ' + svgWidth + ' ' + svgHeight + '" preserveAspectRatio="xMinYMid meet" xmlns="http://www.w3.org/2000/svg">' + allSvg + '</svg>' +
                '</div></div>';
        }

        function isActionComplete(idx) {
            const a = cpActionLines[idx];
            if (!a) return false;
            // Actions already saved in DB are considered complete
            if (a._actionId && !a._isNew) return true;
            if (!a.title || !a.desc) return false;
            if (!a.actionLocation) return false;
            // address optional - don't block completion on empty address
            if (!a.peopleNeeded && a.peopleNeeded !== 0) return false;
            if (!a.deadlineValue || !a.deadlineUnit) return false;
            if (!a.workDurationValue || !a.workDurationUnit) return false;
            if (!a.actionType) return false;
            if (a.actionType !== 'ongoing') {
                if (!a.start || !a.end) return false;
                if (a.actionType === 'repeated' && !a.actionDays) return false;
            }
            if (a.actB4Threshold === '' || a.actB4Threshold === undefined) return false;
            if (a.actionDependance === '' || a.actionDependance === undefined) return false;
            if (a.actionDependance === '1' && (!a.actionDependanceIds || a.actionDependanceIds.length === 0)) return false;
            return true;
        }

        function getActionFilledStep(idx) {
            const a = cpActionLines[idx];
            const isFirst = (idx === 0);
            if (!a) return 1;
            // Actions already saved in DB are fully filled
            if (a._actionId && !a._isNew) return getActionStepCount(idx) + 1;
            if (!a.title) return 1;
            if (!a.actionLocation) return 2;
            // address optional - skip if empty, continue checking other fields
            const off = a.actionLocation === 'public' ? 2 : 1;
            if (!a.desc) return 2 + off;
            if (!a.peopleNeeded || a.peopleNeeded < 1) return 3 + off;
            if (!a.deadlineValue || !a.deadlineUnit) return 4 + off;
            if (!a.workDurationValue || !a.workDurationUnit) return 5 + off;
            if (!a.actionType) return 6 + off;
            const max = getActionStepCount(idx);
            if (a.actionType !== 'ongoing') {
                if (!a.start || !a.end) return 7 + off;
                if (a.actionType === 'repeated' && !a.actionDays) return 8 + off;
            }
            if (a.actB4Threshold === '' || a.actB4Threshold === undefined) return max - 1;
            if (a.actionDependance === '' || a.actionDependance === undefined) return max;
            if (!isFirst && a.actionDependance === '1' && (!a.actionDependanceIds || a.actionDependanceIds.length === 0)) return max;
            return max + 1;
        }

        // Project scope selection
        function cpSetScope(scope, el) {
            document.querySelectorAll('#proj-step-1 .metro-scope-btn').forEach(b => b.classList.remove('selected'));
            el.classList.add('selected');
            window._cpScope = scope;
            var locInput = document.getElementById('proj-location');
            if (scope === 'mondiale') {
                // Monde entier → pas besoin de lieu précis, auto-remplir et sauter l'étape 2
                if (locInput && (!locInput.value || locInput.value === 'Monde')) locInput.value = 'Monde';
                window._cpSelectedCountries = [];
                cpProjectStep = 3;
                cpRenderCurrentView();
            } else if (scope === 'international') {
                // Multi-pays → montrer le sélecteur de pays
                if (locInput && locInput.value === 'Monde') locInput.value = '';
                if (!window._cpSelectedCountries) window._cpSelectedCountries = [];
                cpProjectStep = 2;
                cpRenderCurrentView();
            } else {
                // Si on change d'échelle et que le lieu était auto-rempli "Monde", le vider
                if (locInput && locInput.value === 'Monde') locInput.value = '';
                window._cpSelectedCountries = [];
            }
        }
        var _cpCountries = [["AF", "Afghanistan"], ["AL", "Albanie"], ["DZ", "Algérie"], ["DE", "Allemagne"], ["AD", "Andorre"], ["AO", "Angola"], ["AR", "Argentine"], ["AM", "Arménie"], ["AU", "Australie"], ["AT", "Autriche"], ["AZ", "Azerbaïdjan"], ["BE", "Belgique"], ["BJ", "Bénin"], ["BO", "Bolivie"], ["BR", "Brésil"], ["BG", "Bulgarie"], ["BF", "Burkina Faso"], ["BI", "Burundi"], ["KH", "Cambodge"], ["CM", "Cameroun"], ["CA", "Canada"], ["CF", "Centrafrique"], ["CL", "Chili"], ["CN", "Chine"], ["CO", "Colombie"], ["CG", "Congo"], ["CD", "RD Congo"], ["KR", "Corée du Sud"], ["CR", "Costa Rica"], ["CI", "Côte d'Ivoire"], ["HR", "Croatie"], ["CU", "Cuba"], ["DK", "Danemark"], ["EG", "Égypte"], ["EC", "Équateur"], ["ER", "Érythrée"], ["ES", "Espagne"], ["EE", "Estonie"], ["US", "États-Unis"], ["ET", "Éthiopie"], ["FI", "Finlande"], ["FR", "France"], ["GA", "Gabon"], ["GM", "Gambie"], ["GH", "Ghana"], ["GR", "Grèce"], ["GT", "Guatemala"], ["GN", "Guinée"], ["HT", "Haïti"], ["HN", "Honduras"], ["HU", "Hongrie"], ["IN", "Inde"], ["ID", "Indonésie"], ["IQ", "Irak"], ["IR", "Iran"], ["IE", "Irlande"], ["IS", "Islande"], ["IL", "Israël"], ["IT", "Italie"], ["JM", "Jamaïque"], ["JP", "Japon"], ["JO", "Jordanie"], ["KE", "Kenya"], ["LA", "Laos"], ["LV", "Lettonie"], ["LB", "Liban"], ["LR", "Libéria"], ["LY", "Libye"], ["LT", "Lituanie"], ["LU", "Luxembourg"], ["MG", "Madagascar"], ["MY", "Malaisie"], ["ML", "Mali"], ["MA", "Maroc"], ["MX", "Mexique"], ["MD", "Moldavie"], ["MN", "Mongolie"], ["ME", "Monténégro"], ["MZ", "Mozambique"], ["MM", "Myanmar"], ["NA", "Namibie"], ["NE", "Niger"], ["NG", "Nigéria"], ["NO", "Norvège"], ["NZ", "Nouvelle-Zélande"], ["UG", "Ouganda"], ["PK", "Pakistan"], ["PS", "Palestine"], ["PA", "Panama"], ["PY", "Paraguay"], ["NL", "Pays-Bas"], ["PE", "Pérou"], ["PH", "Philippines"], ["PL", "Pologne"], ["PT", "Portugal"], ["QA", "Qatar"], ["RO", "Roumanie"], ["GB", "Royaume-Uni"], ["RU", "Russie"], ["RW", "Rwanda"], ["SN", "Sénégal"], ["RS", "Serbie"], ["SL", "Sierra Leone"], ["SK", "Slovaquie"], ["SI", "Slovénie"], ["SO", "Somalie"], ["SD", "Soudan"], ["SE", "Suède"], ["CH", "Suisse"], ["SY", "Syrie"], ["TZ", "Tanzanie"], ["TD", "Tchad"], ["CZ", "Tchéquie"], ["TH", "Thaïlande"], ["TG", "Togo"], ["TN", "Tunisie"], ["TR", "Turquie"], ["UA", "Ukraine"], ["UY", "Uruguay"], ["VE", "Venezuela"], ["VN", "Viêt Nam"], ["YE", "Yémen"], ["ZM", "Zambie"], ["ZW", "Zimbabwe"]];
        function cpToggleCountry(code, el) {
            if (!window._cpSelectedCountries) window._cpSelectedCountries = [];
            var sel = window._cpSelectedCountries;
            if (sel.includes(code)) {
                window._cpSelectedCountries = sel.filter(function(c) { return c !== code; });
                if (el) el.classList.remove('selected');
            } else {
                window._cpSelectedCountries.push(code);
                if (el) el.classList.add('selected');
            }
            // Update the hidden location input with country names
            var locInput = document.getElementById('proj-location');
            var names = window._cpSelectedCountries.map(function(code) {
                var c = _cpCountries.find(function(x) { return x[0] === code; });
                return c ? c[1] : code;
            });
            if (locInput) locInput.value = names.join(', ');
            // Update the counter
            var counter = document.getElementById('cp-country-counter');
            if (counter) counter.textContent = t(window._cpSelectedCountries.length > 1 ? 'metro.countries-selected-plural' : 'metro.countries-selected', { n: window._cpSelectedCountries.length });
        }
        function cpFilterCountries(query) {
            var q = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            document.querySelectorAll('.cp-country-tag').forEach(function(el) {
                var name = el.dataset.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                var code = el.dataset.code.toLowerCase();
                el.style.display = (name.includes(q) || code.includes(q)) ? '' : 'none';
            });
        }

        // Navigate project steps
        function cpGoToProjectStep(step) {
            if (!window._cpEditingProjectId && step > cpProjectStep) return;
            if (window._cpEditingProjectId) window._cpEditShowForm = true;
            cpActiveLine = 'project';
            cpProjectStep = step;
            cpRenderCurrentView();
            if (step === 1) setTimeout(cpRenderLabels, 50);
        }

        // Navigate action steps
