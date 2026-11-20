#!/bin/bash
# deploy.sh – Testuje, commituje a nasazuje na Firebase + GitHub
# Použití: ./deploy.sh "Popis změny"
# ============================================================

set -e
REPO_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
MSG="${1:-"Auto-commit: aktualizace $(date '+%Y-%m-%d %H:%M')"}"
PROJECT="skolakriziktesty"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🚀 VOŠ a SPŠE Křižík – Deploy pipeline"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ── 1. Základní validace souboru ─────────────────────────────
echo "🔍 Kontrola klíčových souborů..."
for f in public/index.html firebase.json firestore.rules public/js/app.js public/js/config/firebase.js; do
  if [ ! -f "$REPO_DIR/$f" ]; then
    echo "❌ Chybí soubor: $f"
    exit 1
  fi
done
echo "   ✓ Všechny klíčové soubory OK"

# ── 2. Firebase deploy ───────────────────────────────────────
echo ""
echo "☁️  Nasazuji na Firebase Hosting..."
npx -y firebase-tools@latest deploy --only hosting,firestore:rules,firestore:indexes \
  --project "$PROJECT" 2>&1 | grep -E "✔|✗|Error|complete|Hosting URL"

# ── 3. Git commit & push ─────────────────────────────────────
echo ""
echo "📦 Commituji do GitHubu..."
cd "$REPO_DIR"
git add -A

if git diff --cached --quiet; then
  echo "   ℹ️  Žádné změny k commitování"
else
  git commit -m "$MSG"
  git push origin main
  echo "   ✓ Push na GitHub hotov"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Deploy dokončen!"
echo "   🌐 https://skolakriziktesty.web.app"
echo "   📁 https://github.com/filiphanel-art/krizikTest"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
