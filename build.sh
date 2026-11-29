#!/usr/bin/env bash
# Reconstruit app.js à partir des fichiers de src/ (dans l'ordre 1 → 7), puis vérifie la syntaxe.
set -euo pipefail
cd "$(dirname "$0")"
cat src/1-core.js src/2-state.js src/3-shell.js src/4-eleve.js src/5-lecteur.js src/6-prof.js src/7-admin.js > app.js
node --check app.js
node --check firebase-adapter.js 2>/dev/null || node --input-type=module --check < firebase-adapter.js
echo "app.js reconstruit."
