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
 * ⛔ Les invocations sont restreintes par `_routes.json` : les fiches projet et les
 * chemins de dictionnaire (adresses racines `/i18n/…` et adresses prefixees par la
 * langue, `/<langue>/i18n/…`) — le reste du site reste servi en statique.
 * ⛔ NE JAMAIS ecrire la sequence joker des routes dans un commentaire : le `*` suivi
 * d'un `/` ferme le bloc, le reste du commentaire devient du CODE (un identifiant
 * fantome), le fichier reste syntaxiquement valide et le deploiement est refuse par
 * Cloudflare (« Uncaught ReferenceError », constate le 2026-09-24).
 * ⛔ Toute erreur retombe sur l'asset statique (`next()`), jamais sur une page
 * cassee. Les donnees viennent de `meta-projets.js`, genere au build — aucune
 * requete reseau sur le chemin critique.
 */
import { PROJETS, LANGUES, LANGUE_DEFAUT } from './meta-projets.js';

// ⛔ Regle des dictionnaires, DUPLIQUEE depuis `i18n/[[path]].js` (memes 8 lignes) :
// un module partage refait echouer la publication de la fonction
// (« Uncaught ReferenceError: i18n is not defined », constate le 2026-09-24).
// Toute retouche ici doit etre reportee dans `i18n/[[path]].js`.
const DICTIONNAIRE_ABSENT = {
    status: 404,
    headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex',
    },
};

const LOCALES = {
    fr: 'fr_CA', en: 'en_US', es: 'es_ES', it: 'it_IT', hi: 'hi_IN',
    de: 'de_DE', ru: 'ru_RU', zh: 'zh_CN', ar: 'ar_AR',
};

const BACKEND = 'https://wikiaction-backend-production.up.railway.app';

// Lecteurs qui n'executent PAS le JavaScript (agents IA, apercus de lien) : ils
// recoivent la page deja rendue par le backend, lisible telle quelle.
const LECTEURS_SANS_JS = new RegExp(
    'ClaudeBot|Claude-User|Claude-SearchBot|Claude-Web|anthropic-ai'
    + '|GPTBot|ChatGPT-User|OAI-SearchBot|PerplexityBot|Perplexity-User'
    + '|CCBot|meta-externalagent|Amazonbot|Applebot-Extended|cohere-ai'
    + '|YouBot|Diffbot|Bytespider|PetalBot|Ai2Bot|DuckAssistBot|MistralAI-User', 'i');

/**
 * Recupere la page prerendue du backend (`/meta/...`). Renvoie null en cas de
 * pepin : l'appelant retombe alors sur le comportement precedent, jamais sur une
 * page cassee.
 */
async function pageDuBackend(chemin) {
    try {
        const r = await fetch(BACKEND + chemin, {
            headers: { 'User-Agent': 'wikiaction-pages-prerender' },
            cf: { cacheTtl: 300, cacheEverything: true },
        });
        if (!r.ok) return null;
        const html = await r.text();
        if (!/^<!DOCTYPE html>/i.test(html) || html.length < 200) return null;
        const h = new Headers();
        h.set('content-type', 'text/html;charset=UTF-8');
        h.set('cache-control', 'public, max-age=300');
        h.set('vary', 'User-Agent');
        h.set('x-content-type-options', 'nosniff');
        return new Response(html, { status: 200, headers: h });
    } catch (e) {
        return null;
    }
}

/**
 * Page de contenu statique (A propos, Conditions) : la section est EXTRAITE du
 * HTML de l'application, qui la porte deja en clair. Aucune copie a maintenir :
 * si la page change, la version servie change avec elle.
 */
async function pageStatique(env, url, nom) {
    try {
        const r = await env.ASSETS.fetch(new URL('/index.html', url.origin));
        if (!r.ok) return null;
        const html = await r.text();
        const marqueur = 'id="page-' + nom + '"';
        const i = html.indexOf(marqueur);
        if (i < 0) return null;
        const debut = html.lastIndexOf('<div class="page"', i);
        if (debut < 0) return null;
        // La section va jusqu'au bloc de page suivant, et jamais au dela du
        // premier script (sinon on embarquerait tout le JavaScript de l'app).
        let fin = html.indexOf('<div class="page" id="page-', i + marqueur.length);
        if (fin < 0) fin = html.length;
        const script = html.indexOf('<script', i);
        if (script > 0 && script < fin) fin = script;
        let section = html.slice(debut, fin);
        section = section.replace(/<script[\s\S]*?<\/script>/gi, '');
        const titres = { about: 'A propos de Wikiaction', conditions: "Conditions d'utilisation et charte - Wikiaction" };
        const titre = titres[nom] || ('Wikiaction - ' + nom);
        return new Response('<!DOCTYPE html>\n<html lang="fr">\n<head>\n'
            + '    <meta charset="UTF-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1">\n'
            + '    <title>' + titre + '</title>\n'
            + '    <link rel="canonical" href="' + url.origin + '/' + (url.pathname.split('/')[1] || 'fr') + '/' + nom + '">\n'
            + '    <style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;max-width:760px;margin:2em auto;padding:0 1em;color:#222;line-height:1.55}h1,h2,h3{color:#1a1a2e}a{color:#8a6d1f}.page{display:block}</style>\n'
            + '</head>\n<body>\n' + section
            + '\n<p><a href="' + url.origin + '/fr/">Retour a l\'accueil Wikiaction</a></p>\n</body>\n</html>',
            { status: 200, headers: { 'content-type': 'text/html;charset=UTF-8', 'cache-control': 'public, max-age=300', 'vary': 'User-Agent', 'x-content-type-options': 'nosniff' } });
    } catch (e) {
        return null;
    }
}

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
        // Lecteur sans JavaScript : on sert la page du backend, dynamique et lisible.
        // Une fiche projet -> sa page ; la racine (avec ou sans langue) -> l'accueil.
        const ua = request.headers.get('user-agent') || '';
        if (LECTEURS_SANS_JS.test(ua)) {
            const chemin = url.pathname;
            const fiche = chemin.match(new RegExp('^/(?:[a-z]{2}/)?projets/([0-9a-fA-F-]{36})/?$'));
            const accueil = new RegExp('^/(?:[a-z]{2})?/?$').test(chemin);
            const exploration = new RegExp('^/(?:[a-z]{2}/)?projects/?$').test(chemin);
            const statique = chemin.match(new RegExp('^/(?:[a-z]{2}/)?(about|conditions)/?$'));
            let page = null;
            if (fiche) page = await pageDuBackend('/meta/project/' + fiche[1]);
            else if (accueil) page = await pageDuBackend('/meta/home');
            else if (exploration) page = await pageDuBackend('/meta/explorer');
            else if (statique) page = await pageStatique(env, url, statique[1]);
            if (page) return page;
        }
        // Dictionnaire prefixe par la langue (`/fr/i18n/...`) : aucune fonction de route
        // n'existe pour ce chemin — une fonction Pages est routee par FICHIER, un motif
        // de `_routes.json` ne peut que RESTREINDRE l'appel, jamais creer la route.
        // C'est donc ici que le 404 d'un dictionnaire absent se joue pour ces adresses.
        if (/^\/[a-z]{2}\/i18n\//.test(url.pathname)) {
            const r = await next();
            const t = (r.headers.get('content-type') || '').toLowerCase();
            if (t.indexOf('javascript') !== -1) return r;
            return new Response('dictionnaire introuvable\n', DICTIONNAIRE_ABSENT);
        }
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
