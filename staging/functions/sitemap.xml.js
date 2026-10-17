/**
 * Fonction Pages — `sitemap.xml` servi par le backend, pour qu'il suive
 * l'interrupteur « vitrine publique ».
 *
 * POURQUOI : `sitemap.xml` est un fichier statique du depot, genere au build.
 * Il liste les 106 projets publies dans les 9 langues (1,35 Mo). Un fichier
 * statique ne peut pas suivre un interrupteur : quand la vitrine est fermee, il
 * continuerait d'annoncer aux moteurs de recherche toutes les fiches projet.
 *
 * COMMENT : le backend expose deja `/meta/sitemap.xml`, calcule a la demande et
 * sensible au reglage. On relaie ce contenu. La copie statique du depot reste le
 * repli si le backend ne repond pas : jamais de 404, jamais de page vide.
 *
 * ⛔ L'invocation est restreinte a `/sitemap.xml` par `_routes.json` : le reste
 * du site continue d'etre servi en statique.
 */

const BACKEND = 'https://wikiaction-backend-production.up.railway.app/meta/sitemap.xml';
// Court volontairement : une bascule doit se voir cote moteurs en quelques
// minutes, pas dans l'heure.
const CACHE_SECONDES = 300;

export async function onRequest(context) {
    const { next } = context;
    const repli = () => next();

    try {
        const reponse = await fetch(BACKEND, {
            headers: { 'User-Agent': 'wikiaction-pages-sitemap-proxy' },
            cf: { cacheTtl: CACHE_SECONDES, cacheEverything: true },
        });
        if (!reponse.ok) return repli();
        const texte = await reponse.text();
        // Garde-fou : on ne relaie que du XML plausible. Un backend qui
        // renverrait une page d'erreur HTML ne doit pas devenir le sitemap.
        if (!texte.startsWith('<?xml') || texte.indexOf('<urlset') === -1) return repli();
        return new Response(texte, {
            headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=' + CACHE_SECONDES,
            },
        });
    } catch (e) {
        return repli();
    }
}
