#!/bin/sh
# Assemble le site statique publié : l'appli + le coffre chiffré + les cours publics. Rien d'autre.
set -e
rm -rf dist && mkdir -p dist/data
cp -R app/. dist/
cp data/vault.json dist/data/
[ -f data/prices.json ] && cp data/prices.json dist/data/ || true
[ -f data/history.json ] && cp data/history.json dist/data/ || true
[ -f data/tcg.json ] && cp data/tcg.json dist/data/ || true
[ -f data/tcg-history.json ] && cp data/tcg-history.json dist/data/ || true
[ -f data/tcg-photos.json ] && cp data/tcg-photos.json dist/data/ || true
[ -f data/immo-dvf.json ] && cp data/immo-dvf.json dist/data/ || true
[ -f data/annonces.json ] && cp data/annonces.json dist/data/ || true
[ -f data/logos.json ] && cp data/logos.json dist/data/ || true
[ -f data/ajouts.json ] && cp data/ajouts.json dist/data/ || true
[ -f data/objectifs.json ] && cp data/objectifs.json dist/data/ || true
[ -f data/rendements.json ] && cp data/rendements.json dist/data/ || true
[ -f data/passe.json ] && cp data/passe.json dist/data/ || true
[ -f data/plan3d.json ] && cp data/plan3d.json dist/data/ || true
[ -f data/interieur.json ] && cp data/interieur.json dist/data/ || true
[ -f data/quartier.json ] && cp data/quartier.json dist/data/ || true
echo "dist prêt"
