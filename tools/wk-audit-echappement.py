"""Audit d'echappement : cherche du contenu utilisateur injecte dans innerHTML
sans passer par escapeHtml/escAttr/renderMarkdown.

Heuristique, pas une preuve : on liste les candidats a relire a la main.
"""
import re, os, glob

CHAMPS = ("username", "title", "description", "content", "message", "solution",
          "mobilization", "contains", "location", "collection", "postalCode")
# Un ${...} qui mentionne un champ utilisateur sans appel d'echappement.
MOTIF_TEMPLATE = re.compile(r"\$\{([^}]*)\}")
MOTIF_ECHAPPE = re.compile(r"escapeHtml|escAttr|renderMarkdown|encodeURIComponent|textContent")

candidats = []
for chemin in sorted(glob.glob("src/parts/js/*.js")):
    src = open(chemin, encoding="utf-8").read()
    for m in re.finditer(r"innerHTML\s*=\s*(`[^`]*`|'[^']*'|\"[^\"]*\")", src, re.DOTALL):
        bloc = m.group(1)
        ligne = src[:m.start()].count("\n") + 1
        for t in MOTIF_TEMPLATE.finditer(bloc):
            expr = t.group(1)
            if MOTIF_ECHAPPE.search(expr):
                continue
            if any(c in expr for c in CHAMPS):
                candidats.append((os.path.basename(chemin), ligne, expr.strip()[:90]))

print("Candidats a verifier :", len(candidats))
for f, l, e in candidats:
    print("  %-22s L%-5d %s" % (f, l, e))
