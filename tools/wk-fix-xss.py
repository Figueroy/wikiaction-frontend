#!/usr/bin/env python3
"""Corrige les deux sinks XSS alimentes par du contenu utilisateur.

1. Libelle des bulles de l'accueil : `${p.title}` etait injecte brut dans un
   innerHTML -> un titre de projet contenant du HTML s'executait chez tous les
   visiteurs (XSS stocke, contenu cree par les utilisateurs).
2. Recherche d'utilisateur (messagerie) : `u.username` etait injecte brut, ET
   place dans un attribut onclick (chaine JS entre guillemets simples a
   l'interieur d'un attribut entre guillemets doubles). Deux injections
   distinctes : HTML et echappement d'attribut. Remplace par des data-attributes
   + un ecouteur delegue.

⛔ `escapeHtml` (textContent -> innerHTML) n'echappe PAS les guillemets : elle ne
convient pas pour un attribut. D'ou `escAttr`, ajoute ici.

Idempotent, a assertions. Usage :
    python3 tools/wk-fix-xss.py            # applique
    python3 tools/wk-fix-xss.py --check
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Source unique : prod/ et staging/ sont des artefacts produits par tools/wk-build.py.
FOLDERS = ['src']

# --- 1. libelle des bulles -------------------------------------------------
TITLE_OLD = '<div class="bl-title">${p.title} '
TITLE_NEW = '<div class="bl-title">${escapeHtml(p.title)} '

# --- 2. recherche d'utilisateur -------------------------------------------
USERS_OLD = """            results.innerHTML = users.map(u => {
                const initial = u.username.charAt(0).toUpperCase();
                return '<div class="msg-search-item" onclick="msgOpenChat(' + u.id + ',\\'' + u.username.replace(/'/g, "\\\\'") + '\\',\\'\\')">' +
                    '<div style="display:flex;align-items:center;gap:0.6rem">' +
                        '<div class="msg-conv-avatar" style="width:32px;height:32px;font-size:0.9rem">' + initial + '</div>' +
                        '<span>' + u.username + '</span>' +
                    '</div>' +
                    '<span style="color:var(--gold-dark);font-size:0.8rem">' + t('messages.start-chat') + '</span>' +
                '</div>';
            }).join('');"""

USERS_NEW = """            results.innerHTML = users.map(u => {
                const initial = escapeHtml(String(u.username || '?').charAt(0).toUpperCase());
                return '<div class="msg-search-item" data-uid="' + escAttr(u.id) + '" data-uname="' + escAttr(u.username) + '">' +
                    '<div style="display:flex;align-items:center;gap:0.6rem">' +
                        '<div class="msg-conv-avatar" style="width:32px;height:32px;font-size:0.9rem">' + initial + '</div>' +
                        '<span>' + escapeHtml(u.username) + '</span>' +
                    '</div>' +
                    '<span style="color:var(--gold-dark);font-size:0.8rem">' + t('messages.start-chat') + '</span>' +
                '</div>';
            }).join('');
            results.querySelectorAll('.msg-search-item').forEach(el => {
                el.addEventListener('click', function() {
                    msgOpenChat(this.getAttribute('data-uid'), this.getAttribute('data-uname'), '');
                });
            });"""

# --- 3. doublon de escapeHtml + helper d'attribut --------------------------
DUP_ESCAPE = """function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}


"""

ESC_ATTR_FN = """function escAttr(v) {
    return String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

"""


def patch(html, label):
    todo = []

    if '${escapeHtml(p.title)}' not in html:
        assert html.count(TITLE_OLD) == 1, '%s : ancre titre bulle %d fois' % (label, html.count(TITLE_OLD))
        html = html.replace(TITLE_OLD, TITLE_NEW)
        todo.append('titre de projet echappe (bulles)')

    if 'escAttr' not in html:
        assert html.count(USERS_OLD) == 1, '%s : ancre recherche utilisateur %d fois' % (label, html.count(USERS_OLD))
        html = html.replace(USERS_OLD, USERS_NEW)
        html = html.replace('async function msgOpenChat(', ESC_ATTR_FN + 'async function msgOpenChat(', 1)
        todo.append('nom d utilisateur echappe + onclick -> data-attributes (recherche messagerie)')

    # Doublon : deux definitions identiques de escapeHtml ; la seconde ecrase la
    # premiere (le script est un seul scope). On retire la seconde.
    if html.count('function escapeHtml(text) {') == 2:
        assert html.count(DUP_ESCAPE) == 1, '%s : doublon escapeHtml non identique' % label
        html = html.replace(DUP_ESCAPE, '')
        todo.append('doublon escapeHtml supprime')

    return html, todo


def main():
    check_only = '--check' in sys.argv
    for folder in FOLDERS:
        path = os.path.join(ROOT, folder, 'index.html')
        html = open(path, encoding='utf-8').read()
        new, todo = patch(html, folder)
        print('%-8s %d correction(s) : %s' % (folder, len(todo), ', '.join(todo) or 'rien a faire'))
        if todo and not check_only:
            open(path, 'w', encoding='utf-8').write(new)


if __name__ == '__main__':
    main()
