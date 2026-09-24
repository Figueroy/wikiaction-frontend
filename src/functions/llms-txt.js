/**
 * Fonction Pages — `llms.txt` servi avec le compte REEL de projets publies.
 *
 * POURQUOI : `llms.txt` est un fichier statique du depot, mais il annonce un
 * nombre de projets qui est une donnee VIVANTE. Le chiffre ecrit a la main a
 * derive une fois deja (annonce 115, reel 112) — un fichier destine aux agents
 * IA qui donne un chiffre faux est pire que pas de chiffre du tout.
 *
 * COMMENT : le backend expose deja `/meta/llms.txt` avec le compte calcule a la
 * demande. On relaie ce contenu. La copie statique du depot reste le repli si le
 * backend ne repond pas : jamais de 404, jamais de page vide.
 *
 * ⛔ L'invocation est restreinte a `/llms.txt` par `_routes.json` : le reste du
 * site continue d'etre servi en statique.
 */

const BACKEND = 'https://wikiaction-backend-production.up.railway.app/meta/llms.txt';
const CACHE_SECONDES = 3600;

export async function onRequest(context) {
    const { request, next } = context;
    // `next()` sert le fichier statique du depot (repli, et chemin normal pour
    // les requetes non-GET ou conditionnelles).
    const repli = () => next();

    try {
        const reponse = await fetch(BACKEND, {
            headers: { 'User-Agent': 'wikiaction-pages-llms-proxy' },
            cf: { cacheTtl: CACHE_SECONDES, cacheEverything: true },
        });
        if (!reponse.ok) return repli();
        const texte = await reponse.text();
        // Garde-fou : on ne relaie que du contenu plausible. Un backend qui
        // renverrait une page d'erreur HTML ne doit pas devenir `llms.txt`.
        if (!texte.startsWith('# Wikiaction.org') || texte.length < 200) return repli();
        return new Response(texte, {
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'public, max-age=' + CACHE_SECONDES,
            },
        });
    } catch (e) {
        return repli();
    }
}