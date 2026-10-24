#!/usr/bin/env python3
"""Phase 0 — fichiers techniques manquants (robots, sitemap, 404, manifest, en-tetes).

Genere dans prod/ et staging/ :
    robots.txt sitemap.xml manifest.json 404.html _redirects _headers
    apple-touch-icon.png icon-192.png icon-512.png

Pourquoi c'est necessaire :
- robots.txt et sitemap.xml n'existaient pas : Cloudflare Pages servait index.html
  (fallback SPA) -> Google recevait du HTML la ou il attend un fichier texte.
- /manifest.json et /apple-touch-icon.png etaient references mais absents (PWA cassee).
- Aucun en-tete de securite (HSTS, CSP, X-Frame-Options).

⛔ Ce qui a ete ESSAYE puis ABANDONNE : un 404.html + des regles `_redirects`
par route, pour obtenir un vrai statut 404 sur les URLs inconnues. CF Pages
n'applique pas les proxys 200 avec splat (verifie en staging) : les deep links
`/projets/<id>` tombaient en 404, donc les pages projet auraient ete desindexees.
Retenu a la place : catch-all en 200 + `noindex` cote client sur les routes
inconnues. Un vrai 404 demanderait un `_worker.js` (Phase 2).

Usage :
    python3 tools/wk-phase0-assets.py
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Source unique : prod/ et staging/ sont des artefacts produits par tools/wk-build.py.
FOLDERS = ['src']
API = 'https://wikiaction-backend-production.up.railway.app'
SITE = 'https://wikiaction.org'

# ⛔ CONSTAT CF PAGES (verifie en staging, 2026-09-23) : les proxys 200 avec
# splat (`/projets/*  /index.html  200`) ne sont PAS appliques — testé aussi avec
# `200!` — alors que les regles exactes le sont. Un vrai statut 404 pour les URLs
# inconnues demanderait un _worker.js (mode avance), chantier Phase 2.
# En attendant : catch-all -> coquille SPA en 200 (comportement d'origine, pas de
# regression) + noindex applique COTE CLIENT sur les routes inconnues (seoSetNoindex
# dans index.html). Les pages projet restent indexables via le sitemap.
# ⚠️ _redirects n'est plus une constante : il est construit par redirects(), qui
# ajoute les redirections 301 de la Phase 4 (racine + anciennes adresses).

# ⛔ /i18n/* : PAS d'`immutable`. La regle s'applique AUSSI au repli SPA (un 200
# text/html servi pour une URL inconnue), qui resterait alors fige un an a la place du
# dictionnaire — c'est arrive le 2026-09-24, les 5 langues retombaient en francais.
# L'empreinte est dans le NOM du fichier : un contenu modifie change d'URL, donc
# must-revalidate ne sert jamais une version perimee.
# ⛔ Ne JAMAIS mettre de commentaire DANS le fichier _headers : un bloc de commentaires
# colle a une regle l'empeche de s'appliquer (verifie en staging).
HEADERS = """/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(self), camera=(), microphone=()
  Content-Security-Policy: default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com https://cdn.jsdelivr.net https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: blob: https:; font-src 'self' data: https:; media-src 'self' data: blob: https:; connect-src 'self' https://wikiaction-backend-production.up.railway.app https://staging.wikiaction.pages.dev https://nominatim.openstreetmap.org https://ipapi.co https://cloudflareinsights.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https:

/i18n/*
  Cache-Control: public, max-age=300, must-revalidate

/sw.js
  Cache-Control: no-cache

/pages/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: public, max-age=600

/admin
  X-Robots-Tag: noindex, nofollow
/admin/*
  X-Robots-Tag: noindex, nofollow

/logo-w.png
  Cache-Control: public, max-age=604800
/og-banner.png
  Cache-Control: public, max-age=604800
/apple-touch-icon.png
  Cache-Control: public, max-age=604800
/icon-192.png
  Cache-Control: public, max-age=604800
/icon-512.png
  Cache-Control: public, max-age=604800
"""

def robots(lgs, defaut):
    """robots.txt : les zones privees sont interdites DANS CHAQUE langue.

    Sans les prefixes, `Disallow: /account` ne couvrait plus /fr/account une fois
    la langue passee dans l'URL : les pages privees redevenaient explorables.
    """
    lignes = ['User-agent: *', 'Allow: /']
    for zone in ('account', 'admin', 'admin/', 'edit/', 'profile'):
        for lg in lgs:
            lignes.append('Disallow: /%s/%s' % (lg, zone))
        lignes.append('Disallow: /%s' % zone)
    # Pages internes (tableau de bord admin, /admin/stack) : contenu non public,
    # charge a la demande — jamais dans le HTML servi, jamais indexe.
    lignes += ['', '# Pages internes (contenu non public, charge a la demande)',
               'Disallow: /pages/']
    lignes += ['', 'Sitemap: %s/sitemap.xml' % SITE, '']
    return '\n'.join(lignes)

MANIFEST = {
    "name": "Wikiaction",
    "short_name": "Wikiaction",
    "description": "Plateforme d'actions collectives : creez des projets, definissez des actions, engagez-vous.",
    "start_url": "/",
    "scope": "/",
    "display": "standalone",
    "orientation": "portrait-primary",
    "background_color": "#ffffff",
    "theme_color": "#DDA965",
    "lang": "fr",
    "icons": [
        {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "/logo-w.png", "sizes": "1024x1024", "type": "image/png", "purpose": "any"},
    ],
}


def project_urls():
    """URLs des projets publies, depuis l'API alleqee (listData).

    ⛔ Retourne None quand la reponse n'est PAS exploitable (API en erreur, JSON
    inattendu, liste vide) : le sitemap DEJA EN PLACE est alors conserve.
    Sans ce garde-fou, un 500 de l'API etait pris pour une reponse valide
    (`data.get('projects', [])` -> liste vide) et le sitemap partait SANS AUCUNE
    page projet : 580 pages tombees a 25, et la CI « invariants » a echoue.
    Incident du 25 septembre 2026 (listData casse par une regle hors portee).
    """
    try:
        out = subprocess.run(['curl', '-s', '--max-time', '30', API + '/project/listData'],
                             capture_output=True, text=True, timeout=60).stdout
        data = json.loads(out)
        projets = data.get('projects') if isinstance(data, dict) else None
        if not isinstance(projets, list):
            raise ValueError('reponse inattendue de /project/listData : %s' % (list(data)[:4] if isinstance(data, dict) else type(data).__name__))
        if not projets:
            raise ValueError('liste de projets vide')
        ids = [p['id'] for p in projets if p.get('id')]
        print('  sitemap : %d projet(s) publie(s) recupere(s) via /project/listData' % len(ids))
        return ids
    except Exception as e:  # noqa: BLE001 - le sitemap statique reste utile sans l'API
        print('  ⚠ API indisponible ou reponse inattendue (%s) : sitemap existant conserve' % e)
        return None


def langues():
    """Langues disponibles : LA source est src/languages.json (comme pour le JS)."""
    conf = json.load(open(os.path.join(ROOT, 'src', 'languages.json'), encoding='utf-8'))
    return conf['langues'], conf['defaut']


def redirects(lgs, defaut):
    """Redirections : la racine et les anciennes adresses non prefixees.

    Pourquoi en 301 cote serveur : c'est la seule facon propre de faire migrer
    Google. Les regles 200 avec splat ne sont PAS appliquees par CF Pages sur ce
    projet (verifie) ; les 301 avec splat le sont (verifie aussi).
    """
    lignes = ['# SPA : toute route inconnue sert la coquille en 200 (fallback SPA).',
              '# Le noindex des routes inconnues est pose cote client (seoSetNoindex).',
              '# CF Pages n\'applique pas les proxys 200 avec splat -> cf. tools/wk-phase0-assets.py',
              '',
              '# Phase 4 : la langue vit dans le premier segment du chemin.',
              '# La racine et les anciennes adresses non prefixees redirigent en 301 vers',
              '# la langue par defaut, pour qu\'une page n\'ait qu\'une seule adresse.',
              '/                /%s/               301' % defaut]
    for route in ('projects', 'search-actions', 'about', 'conditions', 'create-project', 'login'):
        lignes.append('/%-16s /%s/%-16s 301' % (route, defaut, route))
    for section in ('projets', 'forum', 'stats', 'reseau', 'engage', 'profile', 'edit'):
        lignes.append('/%-16s /%s/%s/:splat  301' % (section + '/*', defaut, section))
    # ⛔ PAS de regle pour /verifier-courriel : CF Pages resout deja
    # `/verifier-courriel` vers `verifier-courriel.html` (URL propre). Une regle
    # `200` vers `/verifier-courriel.html` boucle : CF renvoie alors un 308 de
    # `/verifier-courriel.html` vers `/verifier-courriel`. Verifie en staging.
    lignes += ['', '/*    /index.html    200', '']
    return '\n'.join(lignes)


def sitemap_xml(ids, lgs, defaut):
    """Sitemap multilingue : une entree par langue, avec les renvois hreflang.

    C'est la piece qui rend chaque version trouvable dans sa langue : sans
    adresses distinctes, hreflang n'a rien a pointer.
    """
    chemins = ['/', '/projects', '/search-actions', '/about', '/conditions']
    chemins += ['/projets/%s' % i for i in ids]
    blocs = []
    for chemin in chemins:
        for lg in lgs:
            suffixe = '/' if chemin == '/' else chemin
            loc = '%s/%s%s' % (SITE, lg, suffixe)
            renvois = []
            for autre in lgs + ['x-default']:
                code = defaut if autre == 'x-default' else autre
                href = '%s/%s%s' % (SITE, code, suffixe)
                renvois.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (autre, href))
            blocs.append('  <url>\n    <loc>%s</loc>\n%s\n  </url>' % (loc, '\n'.join(renvois)))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
            '        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
            '%s\n</urlset>\n' % '\n'.join(blocs))


def make_icons(folder):
    from PIL import Image
    src = Image.open(os.path.join(folder, 'wikiaction-w-ambre-1024.png')).convert('RGBA')
    for size, name in ((180, 'apple-touch-icon.png'), (192, 'icon-192.png'), (512, 'icon-512.png')):
        src.resize((size, size), Image.LANCZOS).save(os.path.join(folder, name))


def main():
    lgs, defaut = langues()
    ids = project_urls()
    garder_sitemap = ids is None           # API en erreur : ne PAS toucher au sitemap
    if garder_sitemap:
        ids = []
    sm = sitemap_xml(ids, lgs, defaut)
    red = redirects(lgs, defaut)
    print('  sitemap   : %d langue(s) x %d page(s)%s' % (len(lgs), sm.count('<loc>'),
          ' (CONSERVE : API en erreur)' if garder_sitemap else ''))
    print('  redirects : %d regle(s) de redirection' % red.count('301'))
    for folder in FOLDERS:
        path = os.path.join(ROOT, folder)
        files = {
            'robots.txt': robots(lgs, defaut),
            'sitemap.xml': sm,
            'manifest.json': json.dumps(MANIFEST, ensure_ascii=False, indent=2) + '\n',
            '_redirects': red,
            '_headers': HEADERS,
        }
        # ⛔ Un sitemap sans page projet DESINDEXE les projets : mieux vaut garder
        # l'ancien (tolerance documentee) que d'ecrire un sitemap vide.
        if garder_sitemap:
            files.pop('sitemap.xml', None)
        for name, content in files.items():
            open(os.path.join(path, name), 'w', encoding='utf-8').write(content)
        make_icons(path)
        print('%-8s %s' % (folder, ', '.join(sorted(files)) + ', apple-touch-icon.png, icon-192.png, icon-512.png'))


if __name__ == '__main__':
    main()
