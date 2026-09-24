/**
 * Fonction Pages — meta propres a chaque fiche projet (Phase 4, prerender).
 *
 * POURQUOI : le site est un fichier unique servi pour toutes les adresses. Sans
 * cette fonction, les 117 fiches portent le meme titre et la meme description :
 * impossible de trouver un projet par son nom, et un lien partage affiche
 * « Wikiaction » au lieu du projet.
 *
 * COMMENT : la coquille (/index.html) est recuperee puis son <head> est reecrit
 * pour la fiche demandee — titre, description, og:*, canonical, hreflang et
 * <html lang>. L'application n'est PAS modifiee : elle se charge normalement
 * sur la meme adresse.
 *
 * ⛔ Les invocations sont restreintes aux fiches projet par `_routes.json` : le
 * reste du site reste servi en statique (les autres pages ne paient rien).
 * ⛔ Toute erreur retombe sur l'asset statique (`next()`), jamais sur une page
 * cassee. Les donnees viennent de `meta-projets.js`, genere au build — aucune
 * requete reseau sur le chemin critique.
 */
import { PROJETS, LANGUES, LANGUE_DEFAUT } from './meta-projets.js';

const LOCALES = {
    fr: 'fr_CA', en: 'en_US', es: 'es_ES', it: 'it_IT', hi: 'hi_IN',
    de: 'de_DE', ru: 'ru_RU', zh: 'zh_CN', ar: 'ar_AR',
};

/** Les meta d'une fiche : langue demandee, puis defaut, puis la premiere dispo. */
function metaPour(id, langue) {
    const fiche = PROJETS[id];
    if (!fiche) return null;
    return fiche[langue] || fiche[LANGUE_DEFAUT] || fiche[Object.keys(fiche)[0]] || null;
}

/** Echappe pour un attribut HTML (guillemets doubles et esperluettes). */
function esc(t) {
    return String(t == null ? '' : t)
        .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/\s+/g, ' ')
        .trim();
}

/** Remplace un motif, ou laisse le HTML tel quel s'il est absent. */
function remplacer(html, motif, remplacement) {
    return motif.test(html) ? html.replace(motif, remplacement) : html;
}

function tronquer(t, n) {
    const s = String(t || '').replace(/\s+/g, ' ').trim();
    return s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:.]+\S*$/, '') + '…';
}

export async function onRequest(context) {
    const { request, env, next } = context;
    try {
        const url = new URL(request.url);
        // ⛔ Uniquement les adresses PREFIXEES : les anciennes adresses sans langue
        // doivent continuer a passer par les redirections 301 de `_redirects`.
        const m = url.pathname.match(/^\/([a-z]{2})\/projets\/([0-9a-fA-F-]{36})\/?$/);
        if (!m || LANGUES.indexOf(m[1]) === -1) return next();

        const langue = m[1];
        const id = m[2];
        const meta = metaPour(id, langue);
        if (!meta) return next();

        const reponse = await env.ASSETS.fetch(new URL('/index.html', url.origin));
        let html = await reponse.text();

        const titre = meta.t || 'Wikiaction';
        const description = tronquer(meta.d, 300);
        const adresse = url.origin + '/' + langue + '/projets/' + id;

        html = remplacer(html, /<html lang="[^"]*"/, '<html lang="' + esc(langue) + '"');
        html = remplacer(html, /<title>[\s\S]*?<\/title>/, '<title>' + esc(titre) + '</title>');
        html = remplacer(html, /<meta name="description" content="[^"]*">/,
            '<meta name="description" content="' + esc(description) + '">');
        html = remplacer(html, /<meta property="og:title" content="[^"]*">/,
            '<meta property="og:title" content="' + esc(titre) + '">');
        html = remplacer(html, /<meta property="og:description" content="[^"]*">/,
            '<meta property="og:description" content="' + esc(description) + '">');
        html = remplacer(html, /<meta property="og:url" content="[^"]*">/,
            '<meta property="og:url" content="' + esc(adresse) + '">');
        html = remplacer(html, /<meta property="og:locale" content="[^"]*">/,
            '<meta property="og:locale" content="' + esc(LOCALES[langue] || 'fr_CA') + '">');
        html = remplacer(html, /<meta name="twitter:title" content="[^"]*">/,
            '<meta name="twitter:title" content="' + esc(titre) + '">');
        html = remplacer(html, /<meta name="twitter:description" content="[^"]*">/,
            '<meta name="twitter:description" content="' + esc(tronquer(description, 200)) + '">');

        // canonical + hreflang : presents dans le HTML SERVI, donc lisibles par un
        // robot qui n'execute pas le JavaScript (l'application les repose ensuite).
        const liens = [];
        for (const lg of LANGUES) {
            liens.push('<link rel="alternate" hreflang="' + esc(lg) + '" href="'
                + esc(url.origin + '/' + lg + '/projets/' + id) + '">');
        }
        liens.push('<link rel="alternate" hreflang="x-default" href="'
            + esc(url.origin + '/' + LANGUE_DEFAUT + '/projets/' + id) + '">');
        liens.push('<link rel="canonical" href="' + esc(adresse) + '">');
        html = html.replace('</head>', liens.join('\n    ') + '\n</head>');

        const entetes = new Headers(reponse.headers);
        entetes.set('content-type', 'text/html;charset=UTF-8');
        entetes.set('cache-control', 'public, max-age=300');
        entetes.set('x-frame-options', 'SAMEORIGIN');
        entetes.set('x-content-type-options', 'nosniff');
        entetes.set('referrer-policy', 'strict-origin-when-cross-origin');
        return new Response(html, { status: 200, headers: entetes });
    } catch (e) {
        return next();
    }
}
