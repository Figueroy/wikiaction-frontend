#!/usr/bin/env python3
"""Test comportemental des langues dans l'URL (Phase 4).

Extrait les fonctions REELLES du fichier assemble (prod/index.html), pas d'une
copie, et les execute dans Node avec un DOM simule. Verifie :
  - lecture de la langue dans le chemin ;
  - chemin sans langue, ajout de langue ;
  - routeToPage sur une URL prefixee (et mise a jour de la langue courante) ;
  - reecriture d'une ancienne adresse sans langue vers la langue par defaut ;
  - generation des hreflang (une entree par langue + x-default).

Usage : python3 tools/wk-test-langues.py [fichier.html]
"""
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FICHIER = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'prod', 'index.html')


def extraire(html, nom):
    m = re.search(r'(        function %s\(.*?\n        \}\n)' % nom, html, re.S)
    if not m:
        sys.exit('⛔ fonction %s introuvable dans %s' % (nom, FICHIER))
    return m.group(1)


def main():
    html = open(FICHIER, encoding='utf-8').read()
    fonctions = ''.join(extraire(html, f) for f in
                        ('langueDuChemin', 'cheminSansLangue', 'avecLangue', 'seoSetNoindex',
                         'routeToPage', 'seoUpdateCanonical'))
    liste = re.search(r'const LANGUAGES = (\[[^\]]*\]);', html)
    defaut = re.search(r"const LANGUE_DEFAUT = '(\w+)';", html)
    assert liste and defaut, 'constantes de langue introuvables (build non passe ?)'

    harness = """
const LANGUAGES = %s;
const LANGUE_DEFAUT = '%s';
let currentLang = LANGUE_DEFAUT;
const appels = [];
const head = { children: [], appendChild(n){ this.children.push(n); n.parentNode = this; } };
function noeud(tag){
  return { tag, attrs:{}, setAttribute(k,v){ this.attrs[k]=v; }, getAttribute(k){ return this.attrs[k]; } };
}
const document = {
  head,
  documentElement: { attrs:{}, setAttribute(k,v){ this.attrs[k]=v; } },
  createElement: noeud,
  querySelector(sel){
    const h = /hreflang="([^"]+)"/.exec(sel);
    if (h) return head.children.find(n => n.attrs.hreflang === h[1]) || null;
    if (sel.includes('canonical')) return head.children.find(n => n.attrs.rel === 'canonical') || null;
    return null;
  },
  querySelectorAll(){ return []; }
};
const history = { state:{}, replaceState(s,titre,url){ appels.push(url); } };
const window = { location:{ pathname:'/', origin:'https://wikiaction.org' } };
function chemin(p){ window.location.pathname = p; }
%s
function ok(nom, cond, detail){ console.log((cond?'OK   ':'ECHEC')+' '+nom+(detail?'  '+detail:'')); return cond?0:1; }
let ko = 0;
ko += ok('langueDuChemin(/fr/projets/x) = fr', langueDuChemin('/fr/projets/x') === 'fr');
ko += ok('langueDuChemin(/de/...) = null (langue absente de la liste)', langueDuChemin('/de/projets/x') === null);
ko += ok('langueDuChemin(/projets/x) = null', langueDuChemin('/projets/x') === null);
ko += ok('cheminSansLangue(/fr/projets/x) = /projets/x', cheminSansLangue('/fr/projets/x') === '/projets/x');
ko += ok('cheminSansLangue(/fr/) = /', cheminSansLangue('/fr/') === '/');
ko += ok('avecLangue(/projets/x, es)', avecLangue('/projets/x','es') === '/es/projets/x', avecLangue('/projets/x','es'));
ko += ok('avecLangue(/, fr) = /fr/', avecLangue('/','fr') === '/fr/', avecLangue('/','fr'));
currentLang = LANGUE_DEFAUT;
chemin('/fr/projets/abc');
ko += ok('routeToPage(/fr/projets/abc) = project-detail', routeToPage('/fr/projets/abc') === 'project-detail');
ko += ok('currentLang suit le chemin (fr)', currentLang === 'fr', currentLang);
chemin('/en/about');
ko += ok('routeToPage(/en/about) = about', routeToPage('/en/about') === 'about');
ko += ok('currentLang = en', currentLang === 'en', currentLang);
chemin('/hi/forum/xyz');
ko += ok('routeToPage(/hi/forum/xyz) = forum', routeToPage('/hi/forum/xyz') === 'forum');
chemin('/projets/abc');
appels.length = 0;
ko += ok('ancienne adresse : route reconnue', routeToPage('/projets/abc') === 'project-detail');
ko += ok('ancienne adresse : reecrite vers /fr/', appels[0] === '/fr/projets/abc', String(appels[0]));
chemin('/fr/');
routeToPage('/fr/');
const hl = head.children.filter(n => n.attrs.hreflang).map(n => n.attrs.hreflang);
ko += ok('hreflang : une entree par langue', LANGUAGES.every(l => hl.indexOf(l) !== -1), hl.join(','));
ko += ok('hreflang : x-default present', hl.indexOf('x-default') !== -1);
const canon = head.children.find(n => n.attrs.rel === 'canonical');
ko += ok('canonical = adresse courante', canon && canon.attrs.href === 'https://wikiaction.org/fr/', canon && canon.attrs.href);
ko += ok('<html lang> suit la langue', document.documentElement.attrs.lang === 'fr', document.documentElement.attrs.lang);
// Le demarrage (views-and-search.js) compare cleanPath a '/projets/', '/edit/',
// '/engage/'... : il doit donc recevoir le chemin SANS langue, sinon l'ouverture
// directe d'une page projet ne routerait plus.
ko += ok('demarrage : /fr/projets/abc -> /projets/abc', cheminSansLangue('/fr/projets/abc') === '/projets/abc');
ko += ok('demarrage : branche projet reconnue', cheminSansLangue('/es/projets/abc').startsWith('/projets/'));
ko += ok('demarrage : branche engage reconnue', cheminSansLangue('/hi/engage/12').startsWith('/engage/'));
ko += ok('demarrage : branche edit reconnue', cheminSansLangue('/fr/edit/12').startsWith('/edit/'));
console.log('');
if (ko) { console.log('ECHECS : ' + ko); process.exit(1); }
console.log('Tous les cas passent.');
""" % (liste.group(1), defaut.group(1), fonctions)

    tmp = tempfile.mktemp(suffix='.js')
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(harness)
    r = subprocess.run(['node', tmp], capture_output=True, text=True)
    print(r.stdout or '')
    if r.returncode != 0:
        print(r.stderr[-600:])
    os.unlink(tmp)
    sys.exit(r.returncode)


if __name__ == '__main__':
    main()
