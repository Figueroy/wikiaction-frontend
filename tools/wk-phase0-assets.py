#!/usr/bin/env python3
"""Phase 0 — fichiers techniques manquants (robots, sitemap, 404, manifest, en-tetes).

Genere dans prod/ et staging/ :
    robots.txt sitemap.xml manifest.json 404.html _redirects _headers
    apple-touch-icon.png icon-192.png icon-512.png

Pourquoi c'est necessaire :
- robots.txt et sitemap.xml n'existaient pas : Cloudflare Pages servait index.html
  (fallback SPA) -> Google recevait du HTML la ou il attend un fichier texte.
- Aucun 404.html : toute URL inconnue renvoyait 200 (soft-404, indexation infinie).
  Le 404.html est la coquille SPA + noindex, et _redirects preserve les routes
  reelles en 200 (sinon les pages projet perdraient leur statut 200 et seraient
  desindexees).
- /manifest.json et /apple-touch-icon.png etaient references mais absents.

Usage :
    python3 tools/wk-phase0-assets.py
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOLDERS = ['prod', 'staging']
API = 'https://wikiaction-backend-production.up.railway.app'
SITE = 'https://wikiaction.org'

# Routes SPA reelles (extraites de routeToPage() dans index.html).
# Elles doivent rester en 200 : ce sont des pages indexables.
SPA_ROUTES = [
    'projects', 'projets', 'create-project', 'login', 'signup', 'engage',
    'account', 'forum', 'stats', 'reseau', 'profile', 'about', 'conditions',
    'search-actions', 'admin',
]

REDIRECTS = ['# Routes SPA reelles -> index.html en 200 (preserve le statut 200, donc l\'indexation).',
             '# Toute autre URL inconnue tombe sur 404.html (vrai statut 404 + noindex).',
             '']
for r in SPA_ROUTES:
    REDIRECTS.append('/%s    /index.html    200' % r)
    REDIRECTS.append('/%s/*  /index.html    200' % r)
REDIRECTS = '\n'.join(REDIRECTS) + '\n'

HEADERS = """/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(self), camera=(), microphone=()
  Content-Security-Policy-Report-Only: default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: blob: https:; connect-src 'self' https://wikiaction-backend-production.up.railway.app; font-src 'self' data:; object-src 'none'; base-uri 'self'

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

ROBOTS = """User-agent: *
Allow: /
Disallow: /account
Disallow: /admin
Disallow: /admin/
Disallow: /edit/
Disallow: /profile

Sitemap: https://wikiaction.org/sitemap.xml
"""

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
    """URLs des projets publies, depuis l'API alleqee (listData)."""
    try:
        out = subprocess.run(['curl', '-s', '--max-time', '30', API + '/project/listData'],
                             capture_output=True, text=True, timeout=60).stdout
        data = json.loads(out)
        ids = [p['id'] for p in data.get('projects', []) if p.get('id')]
        print('  sitemap : %d projet(s) publie(s) recupere(s) via /project/listData' % len(ids))
        return ids
    except Exception as e:  # noqa: BLE001 - le sitemap statique reste utile sans l'API
        print('  ⚠ API indisponible (%s) : sitemap sans pages projet' % e)
        return []


def sitemap_xml(ids):
    urls = ['%s/' % SITE, '%s/projects' % SITE, '%s/search-actions' % SITE,
            '%s/about' % SITE, '%s/conditions' % SITE]
    urls += ['%s/projets/%s' % (SITE, i) for i in ids]
    body = '\n'.join('  <url><loc>%s</loc></url>' % u for u in urls)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            '%s\n</urlset>\n' % body)


def not_found_html(index_html):
    """Coquille SPA + noindex : les deep links continuent de fonctionner."""
    h = index_html.replace(
        '<html lang="fr">',
        '<html lang="fr" data-404="1">', 1)
    h = h.replace("<title>Wikiaction — Plateforme d'actions collectives</title>",
                  '<meta name="robots" content="noindex, nofollow">\n'
                  "    <title>Page introuvable — Wikiaction</title>", 1)
    assert 'noindex' in h, 'injection noindex impossible'
    return h


def make_icons(folder):
    from PIL import Image
    src = Image.open(os.path.join(folder, 'wikiaction-w-ambre-1024.png')).convert('RGBA')
    for size, name in ((180, 'apple-touch-icon.png'), (192, 'icon-192.png'), (512, 'icon-512.png')):
        src.resize((size, size), Image.LANCZOS).save(os.path.join(folder, name))


def main():
    ids = project_urls()
    sm = sitemap_xml(ids)
    for folder in FOLDERS:
        path = os.path.join(ROOT, folder)
        index_html = open(os.path.join(path, 'index.html'), encoding='utf-8').read()
        files = {
            'robots.txt': ROBOTS,
            'sitemap.xml': sm,
            'manifest.json': json.dumps(MANIFEST, ensure_ascii=False, indent=2) + '\n',
            '_redirects': REDIRECTS,
            '_headers': HEADERS,
            '404.html': not_found_html(index_html),
        }
        for name, content in files.items():
            open(os.path.join(path, name), 'w', encoding='utf-8').write(content)
        make_icons(path)
        print('%-8s %s' % (folder, ', '.join(sorted(files)) + ', apple-touch-icon.png, icon-192.png, icon-512.png'))


if __name__ == '__main__':
    main()
