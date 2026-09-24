#!/usr/bin/env python3
"""Phase 4 (poids) — branchement du chargement des dictionnaires a la demande.

Applique quatre patchs, un seul point d'entree par sujet :
  1. core.js   : table des adresses + `__enregistrerDictionnaire` + `chargerDictionnaire`
  2. core.js   : `switchLang` va chercher la langue choisie si elle n'est pas chargee
  3. views-and-search.js : le demarrage attend le dictionnaire de la langue de l'URL
  4. (_headers et le build sont traites ailleurs)

⛔ Marqueur unique par patch (verifier avec un mot partage fait sauter des patchs
en silence — piege deja rencontre sur ce projet).
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(ROOT, 'src', 'parts', 'js', 'core.js')
BOOT = os.path.join(ROOT, 'src', 'parts', 'js', 'views-and-search.js')

ANCRE_CHARGEUR = """        function avecLangue(path, lang) {
            var l = lang || currentLang || LANGUE_DEFAUT;
            var p = String(path || '/');
            if (p.charAt(0) !== '/') p = '/' + p;
            return p === '/' ? '/' + l + '/' : '/' + l + p;
        }
"""

CHARGEUR = """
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
                var s = document.createElement('script');
                s.src = url;
                s.onload = function () { ok(); };
                s.onerror = function () {
                    DICTS_EN_ECHEC[lang] = true;
                    ko(new Error('dictionnaire injoignable : ' + lang));
                };
                document.head.appendChild(s);
            });
        }
"""

ANCRE_SWITCH = """        function switchLang(lang) {
            if (!LANGUAGES.includes(lang)) return;
            currentLang = lang;
"""

SWITCH = """        function switchLang(lang) {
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
"""

ANCRE_BOOT = "        init().then(() => {"
BOOT_NOUVEAU = ("        // Le dictionnaire de la langue de l'URL doit etre charge AVANT le\n"
                "        // rendu, sinon la page s'affiche d'abord dans la langue par defaut.\n"
                "        chargerDictionnaire(currentLang).catch(() => {}).then(() => init()).then(() => {")


def appliquer(chemin, paires):
    texte = open(chemin, encoding='utf-8').read()
    for nom, ancien, nouveau, marqueur in paires:
        if marqueur in texte:
            print('  = %-42s deja applique' % nom)
            continue
        if ancien not in texte:
            sys.exit('⛔ ancre introuvable pour « %s » dans %s' % (nom, os.path.basename(chemin)))
        texte = texte.replace(ancien, nouveau, 1)
        print('  + %-42s applique' % nom)
    open(chemin, 'w', encoding='utf-8').write(texte)


if __name__ == '__main__':
    appliquer(CORE, [
        ('chargeur de dictionnaires', ANCRE_CHARGEUR, ANCRE_CHARGEUR + CHARGEUR,
         'function chargerDictionnaire(lang)'),
        ('switchLang charge a la demande', ANCRE_SWITCH, SWITCH,
         'DICTS_EN_ECHEC[lang]) {'),
    ])
    appliquer(BOOT, [
        ('demarrage : attendre le dictionnaire', ANCRE_BOOT, BOOT_NOUVEAU,
         'chargerDictionnaire(currentLang).catch'),
    ])
    print('  termines')
