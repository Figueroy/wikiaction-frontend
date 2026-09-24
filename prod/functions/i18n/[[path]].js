/**
 * Fonction Pages — `/i18n/<lang>.<empreinte>.js` : un dictionnaire ABSENT doit
 * repondre 404, pas servir la coquille SPA.
 *
 * POURQUOI : CF Pages sert `index.html` en 200 (`text/html`) pour TOUTE URL
 * inconnue. Sur `/i18n/*` c'est doublement toxique :
 *   1. la reponse ressemble a un succes — le navigateur declenchait meme `onload`
 *      d'un `<script src>`, donc `t()` retombait sur le francais SANS AUCUN SIGNE ;
 *   2. la regle d'en-tete de `/i18n/*` s'appliquait a ce repli, qui pouvait se
 *      retrouver fige en cache A LA PLACE du dictionnaire (constate le 2026-09-24,
 *      les 5 langues etaient retombees en francais).
 *
 * COMMENT : on sert l'asset ; si le type de contenu n'est pas du JavaScript, c'est
 * que l'asset n'existe pas — on repond 404, sans cache.
 *
 * ⛔ Les reponses d'une fonction n'heritent PAS de `_headers` : le `no-store` doit
 * etre pose ici, sinon un 404 se ferait mettre en cache par la regle `/i18n/*`.
 * ⛔ L'invocation est restreinte a `/i18n/*` par `_routes.json` : le reste du site
 * continue d'etre servi en statique, sans worker.
 */
export async function onRequest(context) {
    const reponse = await context.next();
    const type = (reponse.headers.get('content-type') || '').toLowerCase();
    if (type.indexOf('javascript') !== -1) return reponse;
    return new Response('dictionnaire introuvable\n', {
        status: 404,
        headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'no-store',
            'x-robots-tag': 'noindex',
        },
    });
}
