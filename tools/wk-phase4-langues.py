#!/usr/bin/env python3
"""Phase 4 — langues dans l'URL (fondation, pilotee par une liste unique).

CE QUE CA FAIT
- Cree `src/languages.json` : LA source de verite des langues disponibles.
- Patche `src/parts/js/core.js` pour que la langue vive dans le premier segment
  du chemin (`/fr/projets/xxx`) au lieu d'un reglage localStorage invisible :
    * constantes injectees au build (`___LANGUES___`, `___LANGUE_DEFAUT___`) ;
    * helpers `langueDuChemin` / `cheminSansLangue` / `avecLangue` ;
    * `routeToPage` lit la langue, et reecrit une ancienne adresse sans langue
      vers la langue par defaut (meme regle que la redirection 301 serveur) ;
    * `navigate` prefixe l'URL, `switchLang` la met a jour sans recharger ;
    * `seoUpdateCanonical` pose en plus `<html lang>` et les `hreflang`
      (une entree par langue + `x-default`).

POURQUOI : sans URL distinctes, `hreflang` est impossible et Google n'indexe
qu'une seule langue. Ajouter une langue = editer `languages.json` + son
dictionnaire : aucune ligne de code.

Idempotent, a assertions.
Usage : python3 tools/wk-phase4-langues.py [--check]
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
LANGUES_JSON = os.path.join(SRC, 'languages.json')
CORE = os.path.join(SRC, 'parts', 'js', 'core.js')

DEFAUT_LANGUES = {"langues": ["fr", "en", "es", "it", "hi", "de", "ru", "zh", "ar"],
                  "defaut": "fr"}

A_LANGUES = "        const LANGUAGES = ['fr', 'en', 'es', 'it', 'hi', 'de', 'ru', 'zh', 'ar'];\n"
N_LANGUES = """        // ⚠️ Liste pilotee par src/languages.json, injectee au build.
        // Ajouter une langue = editer ce fichier + son dictionnaire : zero code.
        const LANGUAGES = ___LANGUES___;
        const LANGUE_DEFAUT = ___LANGUE_DEFAUT___;

        // ---------- Langues dans l'URL (Phase 4) ----------
        // La langue est le premier segment du chemin : /fr/projets/xxx. Elle
        // devient donc indexable, partageable et conservable en favori, ce que
        // ne permettait pas un reglage localStorage.
        function langueDuChemin(path) {
            var seg = String(path || '').replace(/^\\/beta/, '').split('/')[1] || '';
            return LANGUAGES.indexOf(seg) !== -1 ? seg : null;
        }
        function cheminSansLangue(path) {
            var p = String(path || '/').replace(/^\\/beta/, '') || '/';
            var seg = p.split('/')[1] || '';
            if (LANGUAGES.indexOf(seg) === -1) return p;
            var reste = '/' + p.split('/').slice(2).join('/');
            return (reste === '/' || reste === '') ? '/' : reste.replace(/\\/$/, '') || '/';
        }
        function avecLangue(path, lang) {
            var l = lang || currentLang || LANGUE_DEFAUT;
            var p = String(path || '/');
            if (p.charAt(0) !== '/') p = '/' + p;
            return p === '/' ? '/' + l + '/' : '/' + l + p;
        }
"""

A_CURRENT = "        let currentLang = localStorage.getItem('wikiaction_lang') || 'fr';\n"
N_CURRENT = ("        // Langue : le chemin prime (URL partageable), puis le choix memorise,\n"
             "        // puis la langue par defaut.\n"
             "        let currentLang = langueDuChemin(window.location.pathname)\n"
             "            || localStorage.getItem('wikiaction_lang') || LANGUE_DEFAUT;\n")

A_ROUTE = """        function routeToPage(path) {
            path = path.replace(/^\\/beta\\/?/, '/');
            path;
"""
N_ROUTE = """        function routeToPage(path) {
            path = path.replace(/^\\/beta\\/?/, '/');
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
"""

A_NAV = "                const route = base + (pageRoutes[page] || `/${page}`);\n"
N_NAV = "                const route = base + avecLangue(pageRoutes[page] || ('/' + page));\n"

A_SWITCH = """        function switchLang(lang) {
            if (!LANGUAGES.includes(lang)) return;
            currentLang = lang;
            localStorage.setItem('wikiaction_lang', lang);
"""
N_SWITCH = """        function switchLang(lang) {
            if (!LANGUAGES.includes(lang)) return;
            currentLang = lang;
            localStorage.setItem('wikiaction_lang', lang);
            // La langue vit dans l'URL : on la remplace sans recharger la page,
            // pour que l'adresse reste partageable dans la langue choisie.
            try {
                var _base = (typeof basePath !== 'undefined' && basePath) || '';
                history.replaceState(history.state || {}, '',
                    _base + avecLangue(cheminSansLangue(window.location.pathname), lang));
            } catch (e) {}
"""

A_SEO = """                var og = document.querySelector('meta[property="og:url"]');
                if (og) og.setAttribute('content', href);
            } catch (e) {}
        }
"""
N_SEO = """                var og = document.querySelector('meta[property="og:url"]');
                if (og) og.setAttribute('content', href);
                // Langue du document + hreflang : c'est ce qui permet a Google de
                // servir la bonne version selon la langue de la recherche.
                document.documentElement.setAttribute('lang', currentLang);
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
"""

PATCHES = [
    ('constantes de langues + helpers', A_LANGUES, N_LANGUES,
     'const LANGUAGES = ___LANGUES___;'),
    ('init de currentLang', A_CURRENT, N_CURRENT,
     'let currentLang = langueDuChemin(window.location.pathname)'),
    ('lecture de la langue dans routeToPage', A_ROUTE, N_ROUTE,
     'var _langChemin = langueDuChemin(path);'),
    ('prefixe de langue dans navigate', A_NAV, N_NAV,
     "const route = base + avecLangue(pageRoutes[page] || ('/' + page));"),
    ('mise a jour de l URL dans switchLang', A_SWITCH, N_SWITCH,
     'history.replaceState(history.state || {}, \'\',\n                    _base + avecLangue(cheminSansLangue(window.location.pathname), lang));'),
    ('hreflang + <html lang> dans seoUpdateCanonical', A_SEO, N_SEO,
     'document.documentElement.setAttribute(\'lang\', currentLang);'),
]


def main():
    check = '--check' in sys.argv
    if not os.path.isfile(LANGUES_JSON):
        print('src/languages.json : creation (%s)' % DEFAUT_LANGUES)
        if not check:
            with open(LANGUES_JSON, 'w', encoding='utf-8') as f:
                json.dump(DEFAUT_LANGUES, f, ensure_ascii=False, indent=2)
                f.write('\n')
    else:
        conf = json.load(open(LANGUES_JSON, encoding='utf-8'))
        print('src/languages.json : deja present (%s, defaut %s)' % (', '.join(conf['langues']), conf['defaut']))

    code = open(CORE, encoding='utf-8').read()
    for libelle, avant, apres, marqueur in PATCHES:
        # ⚠️ Detection par marqueur PROPRE au patch. Utiliser un mot present dans
        # plusieurs patchs (ex. `langueDuChemin`) faisait croire aux suivants
        # qu'ils etaient deja appliques : trois patchs ont ete sautes en silence.
        if marqueur in code:
            print('  %-46s deja applique' % libelle)
            continue
        n = code.count(avant)
        assert n == 1, '%s : ancre trouvee %d fois (attendu 1)' % (libelle, n)
        code = code.replace(avant, apres)
        assert marqueur in code, '%s : marqueur absent apres application' % libelle
        print('  %-46s applique' % libelle)
    if not check:
        with open(CORE, 'w', encoding='utf-8') as f:
            f.write(code)
    print('core.js : %d octets' % len(code))


if __name__ == '__main__':
    main()
