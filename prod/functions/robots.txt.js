/**
 * Fonction Pages — `robots.txt` servi par le backend, pour qu'il suive
 * l'interrupteur « vitrine publique ».
 *
 * POURQUOI : quand la vitrine est fermee, les fiches projet et la recherche
 * doivent aussi sortir de l'indexation. Un `robots.txt` statique ne peut pas
 * suivre un interrupteur.
 *
 * COMMENT : le backend expose `/meta/robots.txt`, construit a la demande avec
 * les memes interdictions que le fichier du depot, plus le bloc lie a la vitrine.
 * La copie statique reste le repli si le backend ne repond pas.
 *
 * ⛔ L'invocation est restreinte a `/robots.txt` par `_routes.json`.
 */

const BACKEND = 'https://wikiaction-backend-production.up.railway.app/meta/robots.txt';
const CACHE_SECONDES = 300;

export async function onRequest(context) {
    const { next } = context;
    const repli = () => next();

    try {
        const reponse = await fetch(BACKEND, {
            headers: { 'User-Agent': 'wikiaction-pages-robots-proxy' },
            cf: { cacheTtl: CACHE_SECONDES, cacheEverything: true },
        });
        if (!reponse.ok) return repli();
        const texte = await reponse.text();
        // Garde-fou : un robots.txt doit commencer par « User-agent: ».
        if (!texte.startsWith('User-agent:') || texte.length < 40) return repli();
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
