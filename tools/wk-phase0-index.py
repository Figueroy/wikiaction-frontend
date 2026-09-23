#!/usr/bin/env python3
"""Phase 0 — patch index.html (prod/ + staging/) : icone, SRI, canonical, noindex routes inconnues.

Idempotent et refusant : chaque ancre est verifiee, et le script est
re-executable sans effet (il detecte ses propres marqueurs). Ne touche PAS a la
detection de hostname ni aux URL d'API (invariants).

Usage :
    python3 tools/wk-phase0-index.py            # applique
    python3 tools/wk-phase0-index.py --check    # verifie sans ecrire
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Source unique : prod/ et staging/ sont des artefacts produits par tools/wk-build.py.
FOLDERS = ['src']

SRI = {
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js':
        'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css':
        'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H',
    'https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js':
        'sha384-eXVCORTRlv4FUUgS/xmOyr66XBVraen8ATNLMESp92FKXLAMiKkerixTiBvXriZr',
    'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css':
        'sha384-pmjIAcz2bAn0xukfxADbZIb3t8oRT9Sv0rvO+BR5Csr6Dhqq+nZs59P0pPKQJkEV',
}

OLD_ICON = '    <link rel="icon" href="/logo-w.png">\n'
NEW_ICON = ('    <link rel="icon" href="/logo-w.png" sizes="any">\n'
            '    <link rel="apple-touch-icon" href="/apple-touch-icon.png">\n')

DEAD_QRCODE = ('<script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js">'
               '</script>\n')

JSONLD = """    <script type="application/ld+json">
    {"@context":"https://schema.org","@graph":[
      {"@type":"WebSite","@id":"https://wikiaction.org/#website","name":"Wikiaction",
       "url":"https://wikiaction.org/","inLanguage":["fr","en","es","it","hi"]},
      {"@type":"Organization","@id":"https://wikiaction.org/#organization","name":"Wikiaction",
       "url":"https://wikiaction.org/","logo":"https://wikiaction.org/logo-w.png"}]}
    </script>
"""

CANONICAL_FN = """        function seoUpdateCanonical() {
            try {
                var p = window.location.pathname.replace(/^\\/beta\\/?/, '/') || '/';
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
            } catch (e) {}
        }

"""

NOINDEX_FN = """        function seoSetNoindex(on) {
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

"""

# Ancre : debut du corps de routeToPage (etat d'origine).
ANCHOR_ROUTE = ("        function routeToPage(path) {\n"
                "            path = path.replace(/^\\/beta\\/?/, '/');\n"
                "            path;\n")
# Apres patch : l'appel se trouve juste apres `path;`.
ANCHOR_ROUTE_CALL = "            path;\n            seoUpdateCanonical();\n"
ANCHOR_ROUTE_CALL_NEW = ANCHOR_ROUTE_CALL + "            seoSetNoindex(false);\n"

# Ancre : ecriture d'URL dans navigate().
ANCHOR_NAV = ("                history.pushState({ page }, '', route);\n"
              "            }\n")
ANCHOR_NAV_CALL = ANCHOR_NAV + "            seoUpdateCanonical();\n"
ANCHOR_NAV_CALL_NEW = ANCHOR_NAV_CALL + "            seoSetNoindex(false);\n"

# Dernier return de routeToPage : SEUL endroit ou une route inconnue aboutit
# (/ et '' ont leur propre return plus haut). Ancrer ici evite de dupliquer la
# table des routes, donc de la faire deriver.
ANCHOR_UNKNOWN = ("            if (path === '/admin') return 'admin';\n"
                  "            return 'home';\n")
ANCHOR_UNKNOWN_NEW = ("            if (path === '/admin') return 'admin';\n"
                      "            seoSetNoindex(true);\n"
                      "            return 'home';\n")

ANCHOR_FN = "        function routeToPage(path) {\n"


def patch(html, label, check_only):
    todo = []

    if 'apple-touch-icon.png' not in html:
        assert html.count(OLD_ICON) == 1, '%s : ancre icone %d fois' % (label, html.count(OLD_ICON))
        todo.append('icone/apple-touch-icon')
        html = html.replace(OLD_ICON, NEW_ICON)

    if DEAD_QRCODE in html:
        todo.append('suppression script qrcode mort (404)')
        html = html.replace(DEAD_QRCODE, '')

    for url, sri in SRI.items():
        for tpl in ('<script src="%s"></script>', '<link rel="stylesheet" href="%s" />'):
            tag = tpl % url
            if tag in html and 'integrity=' not in tag:
                assert html.count(tag) == 1, '%s : %s en plusieurs exemplaires' % (label, url)
                if tag.startswith('<script'):
                    new = '<script src="%s" integrity="%s" crossorigin="anonymous"></script>' % (url, sri)
                else:
                    new = '<link rel="stylesheet" href="%s" integrity="%s" crossorigin="anonymous" />' % (url, sri)
                todo.append('SRI %s' % url.split('/')[-1])
                html = html.replace(tag, new)

    if 'application/ld+json' not in html:
        assert html.count('</head>') == 1, '%s : </head> ambigu' % label
        todo.append('JSON-LD WebSite+Organization')
        html = html.replace('</head>', JSONLD + '</head>')

    if 'seoUpdateCanonical' not in html:
        assert html.count(ANCHOR_ROUTE) == 1, '%s : ancre routeToPage %d fois' % (label, html.count(ANCHOR_ROUTE))
        assert html.count(ANCHOR_NAV) == 1, '%s : ancre navigate %d fois' % (label, html.count(ANCHOR_NAV))
        html = html.replace(ANCHOR_ROUTE, CANONICAL_FN + ANCHOR_ROUTE + "            seoUpdateCanonical();\n")
        html = html.replace(ANCHOR_NAV, ANCHOR_NAV_CALL)
        todo.append('canonical dynamique')

    if 'seoSetNoindex' not in html:
        assert html.count(ANCHOR_FN) == 1, '%s : ancre fonction routeToPage %d fois' % (label, html.count(ANCHOR_FN))
        assert html.count(ANCHOR_ROUTE_CALL) == 1, '%s : appel dans routeToPage %d fois' % (label, html.count(ANCHOR_ROUTE_CALL))
        assert html.count(ANCHOR_NAV_CALL) == 1, '%s : appel dans navigate %d fois' % (label, html.count(ANCHOR_NAV_CALL))
        assert html.count(ANCHOR_UNKNOWN) == 1, '%s : ancre route inconnue %d fois' % (label, html.count(ANCHOR_UNKNOWN))
        html = html.replace(ANCHOR_FN, NOINDEX_FN + ANCHOR_FN)
        html = html.replace(ANCHOR_ROUTE_CALL, ANCHOR_ROUTE_CALL_NEW)
        html = html.replace(ANCHOR_NAV_CALL, ANCHOR_NAV_CALL_NEW)
        html = html.replace(ANCHOR_UNKNOWN, ANCHOR_UNKNOWN_NEW)
        todo.append('noindex des routes inconnues')

    return html, todo


def main():
    check_only = '--check' in sys.argv
    for folder in FOLDERS:
        path = os.path.join(ROOT, folder, 'index.html')
        html = open(path, encoding='utf-8').read()
        new, todo = patch(html, folder, check_only)
        print('%-8s %d modification(s) : %s' % (folder, len(todo), ', '.join(todo) or 'rien a faire'))
        if todo and not check_only:
            open(path, 'w', encoding='utf-8').write(new)


if __name__ == '__main__':
    main()
