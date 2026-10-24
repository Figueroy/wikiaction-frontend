// Wikiaction — service worker.
// But : rendre le site installable (PWA), servir les coquilles deja visitees hors
// ligne, et ne JAMAIS figer une vieille version du site chez un visiteur.
//
// Regle de fond : les pages (navigation) sont TOUJOURS demandees au reseau d'abord.
// Le cache ne sert que de filet quand le reseau est absent ou trop lent. Le HTML est
// servi avec max-age=0 cote Cloudflare : le mettre en cache d'abord rejouerait une
// version perimee pendant des jours sur les telephones.
//
// Incrementer VERSION a chaque modification de ce fichier.

var VERSION = 'wikiaction-v1';
var CACHE = VERSION;
var PREFIXE = 'wikiaction-';
var DELAI_RESEAU = 4000; // ms avant de basculer sur le cache pour une page

// Ressources precachees a l'installation : petites, stables, utiles hors ligne.
var PRECACHE = [
    '/manifest.json',
    '/icon-192.png',
    '/icon-512.png',
    '/apple-touch-icon.png'
];

// Extensions considerees comme des ressources statiques (cache stale-while-revalidate).
var EXTENSIONS = [
    '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.gif',
    '.css', '.js', '.json', '.woff', '.woff2', '.ttf', '.txt', '.xml'
];

// Chemins qui ne doivent jamais entrer dans le cache : donnees personnelles ou
// pages reservees. Ils passent directement au reseau.
var EXCLUS = [
    '/admin', '/api/', '/project/', '/user/', '/userAction/', '/message/',
    '/comments/', '/cronjob/', '/health'
];

function estAsset(pathname) {
    var p = pathname.toLowerCase();
    for (var i = 0; i < EXTENSIONS.length; i++) {
        if (p.slice(-EXTENSIONS[i].length) === EXTENSIONS[i]) return true;
    }
    return false;
}

function estExclu(pathname) {
    for (var i = 0; i < EXCLUS.length; i++) {
        if (pathname.indexOf(EXCLUS[i]) === 0) return true;
    }
    return false;
}

function pageHorsLigne() {
    var html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Wikiaction — hors ligne</title>' +
        '<style>body{font-family:system-ui,sans-serif;background:#fff;color:#2b2b2b;' +
        'display:flex;align-items:center;justify-content:center;height:100vh;margin:0;' +
        'text-align:center;padding:24px}h1{font-size:1.3rem;margin:0 0 .6rem}' +
        'p{color:#666;font-size:.95rem;margin:0 0 1.2rem}' +
        'a{color:#DDA965;font-weight:600;text-decoration:none}</style></head><body>' +
        '<div><h1>Pas de connexion</h1>' +
        '<p>Cette page n\'est pas encore disponible hors ligne.</p>' +
        '<a href="/">Réessayer</a></div></body></html>';
    return new Response(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
}

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            // addAll echoue en bloc si une seule ressource manque : on ajoute une par une.
            return Promise.all(PRECACHE.map(function (url) {
                return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
            }));
        }).then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (noms) {
            return Promise.all(noms.map(function (nom) {
                if (nom.indexOf(PREFIXE) === 0 && nom !== CACHE) return caches.delete(nom);
                return null;
            }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('message', function (event) {
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

// Navigation : reseau d'abord (avec delai maximum), cache en secours.
function pageReseauDAbord(request) {
    return new Promise(function (resolve) {
        var fini = false;
        var minuteur = setTimeout(function () {
            if (fini) return;
            fini = true;
            caches.match(request).then(function (rep) { resolve(rep || null); });
        }, DELAI_RESEAU);

        fetch(request).then(function (reponse) {
            if (fini) return;
            fini = true;
            clearTimeout(minuteur);
            if (reponse && reponse.status === 200 && reponse.type === 'basic') {
                var copie = reponse.clone();
                caches.open(CACHE).then(function (cache) { cache.put(request, copie); });
            }
            resolve(reponse);
        }).catch(function () {
            if (fini) return;
            fini = true;
            clearTimeout(minuteur);
            resolve(null);
        });
    }).then(function (reponse) {
        if (reponse) return reponse;
        return caches.match(request).then(function (rep) {
            if (rep) return rep;
            return caches.match('/').then(function (accueil) {
                // Ne PAS servir la page d'accueil a la place d'une autre page : le SPA
                // routerait sur l'accueil et l'adresse demandee serait perdue.
                return accueil && request.url.indexOf('/projets/') !== -1 ? accueil : pageHorsLigne();
            });
        });
    });
}

// Ressource statique : cache immediat, rafraichissement en arriere-plan.
function ressourceEnCache(request) {
    return caches.match(request).then(function (rep) {
        var reseau = fetch(request).then(function (reponse) {
            if (reponse && reponse.status === 200 && reponse.type === 'basic') {
                var copie = reponse.clone();
                caches.open(CACHE).then(function (cache) { cache.put(request, copie); });
            }
            return reponse;
        }).catch(function () { return null; });
        return rep || reseau;
    });
}

self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return;

    var url;
    try { url = new URL(request.url); } catch (e) { return; }
    if (url.origin !== self.location.origin) return; // API Railway, tuiles, polices distantes
    if (estExclu(url.pathname)) return;

    if (request.mode === 'navigate') {
        event.respondWith(pageReseauDAbord(request));
        return;
    }
    if (estAsset(url.pathname)) {
        event.respondWith(ressourceEnCache(request));
    }
});
