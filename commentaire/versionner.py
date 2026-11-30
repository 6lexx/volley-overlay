#!/usr/bin/env python3
"""Numéro de version contre le cache (GitHub Pages garde les fichiers ~10 min).

À lancer après chaque modification, avant d'envoyer sur GitHub :
    python3 commentaire/versionner.py

Dans chaque page .html du dossier commentaire/ :
  - une « import map » donne à chaque module de shared/ l'adresse  shared/xxx.js?v=VERSION ;
    tous les imports (y compris entre modules) passent par elle, donc une page ne peut plus
    mélanger un nouveau overlay.html avec un ancien moteur.js ;
  - config.js et les feuilles de style reçoivent aussi ?v=VERSION.
Le numéro change à chaque lancement (date et heure), le navigateur recharge donc tout.
"""
import datetime, json, pathlib, re

DOSSIER = pathlib.Path(__file__).resolve().parent
VERSION = datetime.datetime.now(datetime.timezone.utc).strftime("%y%m%d%H%M")

modules = sorted(p.name for p in (DOSSIER / "shared").glob("*.js"))
carte = {"imports": {f"./shared/{m}": f"./shared/{m}?v={VERSION}" for m in modules}}
bloc = ('<script type="importmap" data-version="%s">\n%s\n</script>'
        % (VERSION, json.dumps(carte, indent=2, ensure_ascii=False)))
RE_BLOC = re.compile(r'<script type="importmap" data-version="[^"]*">.*?</script>', re.S)

for page in sorted(DOSSIER.glob("*.html")):
    s = page.read_text(encoding="utf-8")
    avant = s
    if RE_BLOC.search(s):
        s = RE_BLOC.sub(lambda _: bloc, s, count=1)
    else:                                   # première fois : juste avant </head>
        s = s.replace("</head>", bloc + "\n</head>", 1)
    s = re.sub(r'(src="config\.js)(\?v=[^"]*)?"', rf'\1?v={VERSION}"', s)
    s = re.sub(r'(href="shared/[\w-]+\.css)(\?v=[^"]*)?"', rf'\1?v={VERSION}"', s)
    if s != avant:
        page.write_text(s, encoding="utf-8")
        print(f"{page.name:18} → v{VERSION}")
print(f"{len(modules)} modules : {', '.join(modules)}")
