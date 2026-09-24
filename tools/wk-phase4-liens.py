#!/usr/bin/env python3
"""Phase 4 — liens et URL qui contournaient le prefixe de langue.

POURQUOI : la mesure initiale (6 sites) etait trop etroite. En realite ~20
endroits construisent une adresse a la main (`basePath + '/projets/' + id`,
`${basePath}/projets/${id}`) et sans prefixe : ouvrir /es/projets/abc ramenait
l'URL a /projets/abc, et un lien depuis une page espagnole pointait vers la
version francaise.

TRAITEMENT A DEUX NIVEAUX
1. Interception de `history.pushState` / `replaceState` : TOUTE ecriture d'URL
   passe desormais par la normalisation. Un seul point a maintenir, et les
   sites futurs sont couverts automatiquement.
2. Correction des `href` generes (ils servent au clic droit, au nouvel onglet
   et au crawl de Google) : la langue est ajoutee a la construction.

Idempotent, a assertions. Usage : python3 tools/wk-phase4-liens.py
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, 'src', 'parts', 'js')

A_INTERCEPT = """        function avecLangue(path, lang) {
            var l = lang || currentLang || LANGUE_DEFAUT;
            var p = String(path || '/');
            if (p.charAt(0) !== '/') p = '/' + p;
            return p === '/' ? '/' + l + '/' : '/' + l + p;
        }
"""
N_INTERCEPT = A_INTERCEPT + """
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
                    return url === undefined ? origine(etat, titre) : origine(etat, titre, corriger(url));
                };
            });
        })();
"""

# Liens concatenes : basePath + '/projets/' + expr
RE_CONCAT = re.compile(r"basePath \+ '(/[A-Za-z0-9-]+/)' \+ ([A-Za-z0-9_.\[\]?]+(?: \|\| [A-Za-z0-9_.\[\]?]+)?)")
# Liens en gabarit : ${basePath}/projets/${expr}
RE_GABARIT = re.compile(r"\$\{basePath\}(/[A-Za-z0-9-]+/)\$\{([A-Za-z0-9_.\[\]?]+(?: \|\| [A-Za-z0-9_.\[\]?]+)?)\}")


def main():
    total = {'concat': 0, 'gabarit': 0}

    # --- niveau 1 : interception des ecritures d'URL ---
    core = os.path.join(JS, 'core.js')
    code = open(core, encoding='utf-8').read()
    if 'normaliserEcrituresUrl' in code:
        print('interception pushState/replaceState : deja en place')
    else:
        assert code.count(A_INTERCEPT) == 1, 'ancre de avecLangue introuvable'
        code = code.replace(A_INTERCEPT, N_INTERCEPT)
        open(core, 'w', encoding='utf-8').write(code)
        print('interception pushState/replaceState : posee')

    # --- niveau 2 : href generes ---
    for nom in sorted(os.listdir(JS)):
        if not nom.endswith('.js'):
            continue
        chemin = os.path.join(JS, nom)
        txt = open(chemin, encoding='utf-8').read()
        avant = txt
        txt, n1 = RE_CONCAT.subn(lambda m: "basePath + avecLangue('%s' + %s)" % (m.group(1), m.group(2)), txt)
        txt, n2 = RE_GABARIT.subn(lambda m: "${basePath}${avecLangue('%s' + %s)}" % (m.group(1), m.group(2)), txt)
        if n1 or n2:
            open(chemin, 'w', encoding='utf-8').write(txt)
            total['concat'] += n1
            total['gabarit'] += n2
            print('  %-26s %d lien(s) concatene(s), %d en gabarit' % (nom, n1, n2))
        assert txt != avant or n1 == n2 == 0, nom
    print('liens corriges : %d concatenes + %d en gabarit = %d' %
          (total['concat'], total['gabarit'], total['concat'] + total['gabarit']))
    # Garde-fou : plus aucun lien de projet ne doit rester sans langue.
    restants = 0
    for nom in sorted(os.listdir(JS)):
        if not nom.endswith('.js'):
            continue
        txt = open(os.path.join(JS, nom), encoding='utf-8').read()
        for m in re.finditer(r"basePath \+ '(/[A-Za-z0-9-]+/)'|(\$\{basePath\})(/[A-Za-z0-9-]+/)", txt):
            restants += 1
    if restants:
        sys.exit('⛔ %d lien(s) construisent encore une adresse sans langue' % restants)
    print('aucun lien sans langue restant.')


if __name__ == '__main__':
    main()
