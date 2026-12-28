# Image du frontend Wikiaction pour une installation autonome.
#
# Le dépôt contient déjà l'artefact construit et versionné (`prod/`) : le build
# n'a donc besoin ni de Node ni des outils du dépôt. C'est voulu — une
# installation autonome ne doit pas dépendre de la chaîne de construction.
#
#   docker build -t wikiaction-frontend .
#   docker run -p 8080:80 wikiaction-frontend
#
# nginx sert les fichiers ET relaie l'API vers le conteneur backend : le site
# croit parler à sa propre origine (c'est exactement ce que fait le code du
# frontend quand le nom de domaine n'est pas wikiaction.org), donc aucune
# modification du site n'est nécessaire pour l'auto-héberger.

FROM nginx:alpine

COPY prod/ /usr/share/nginx/html/
# ⛔ Les fichiers du dépôt peuvent arriver avec des droits restrictifs (600 selon
# l'umask de la machine d'où vient l'archive) : nginx tourne sous l'utilisateur
# `nginx` et répond alors 403 sur tout le site, avec pour seule trace
# `open() "/usr/share/nginx/html/index.html" failed (13: Permission denied)`.
# On force donc la lecture, quel que soit l'emballage d'origine.
RUN chmod -R a+rX /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/fr/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
