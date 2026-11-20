// ============================================================
// BashScriptExport.js – Generátor setup.sh a check.sh (Autograder)
// VOŠ a SPŠE Františka Křižíka
// ============================================================

import { downloadFile } from "./domUtils.js";
import { sanitizeFilename } from "./stringUtils.js";

/**
 * Sanitizuje text pro bezpečné vložení do bash double-quote stringu.
 * Escapuje: $, `, \, ", ! a newlines
 */
function sanitizeBashString(str) {
  if (!str) return "";
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/\$/g, "\\$")
    .replace(/`/g, "\\`")
    .replace(/"/g, '\\"')
    .replace(/!/g, "'!'")
    .replace(/\n/g, "\\n");
}

/**
 * Sanitizuje text pro bezpečné vložení do heredoc (quoted delimiter – no expansion).
 * Jediný problém je pokud text obsahuje samotný delimiter na řádku.
 */
function makeUniqueDelimiter(base, content) {
  let d = base;
  let counter = 0;
  while (content.includes(d)) {
    counter++;
    d = `${base}_${counter}`;
  }
  return d;
}

/**
 * Detekuje, zda je vybrané prostředí Linuxové (→ bash skripty mají smysl)
 */
export function isLinuxEnvironment(environment) {
  if (!environment) return false;
  const lower = environment.toLowerCase();
  return ["almalinux", "alma", "ubuntu", "debian", "centos", "fedora", "rhel", "rocky", "linux", "suse"]
    .some(kw => lower.includes(kw));
}

/**
 * Vygeneruje kompletní spustitelný Bash skript pro přípravu Linuxového prostředí (setup.sh)
 * @param {Object} labData
 * @returns {string}
 */
export function buildSetupScript(labData) {
  const title = sanitizeBashString(labData.title || "Praktické cvičení");
  const rawTitle = labData.title || "Praktické cvičení";
  const tasks = labData.tasks || [];
  const environment = labData.environment || "AlmaLinux 9";

  // Složíme obsah ZADANI.txt v JS (bez heredoc injection rizika)
  const zadaniLines = [
    "================================================================================",
    `VOŠ a SPŠE Františka Křižíka • Praktické cvičení`,
    `Téma: ${rawTitle}`,
    `Prostředí: ${environment}`,
    "================================================================================",
    "",
    "CÍLE CVIČENÍ:",
    ...(labData.objectives || []).map(o => `  - ${o}`),
    "",
    "PRAKTICKÉ ÚKOLY K VYPRACOVÁNÍ:",
    ...tasks.map(t => [
      `  [Úkol ${t.step}] ${t.title}`,
      `   Zadání: ${t.instruction}`,
      t.commandHint ? `   Nápověda: ${t.commandHint}` : null,
      ""
    ].filter(Boolean)).flat(),
    "OVĚŘENÍ SPRÁVNOSTI:",
    "  Po dokončení úkolů spusťte kontrolní skript:",
    "  sudo ./check.sh",
    "================================================================================"
  ];

  // Bezpečný heredoc delimiter
  const zadaniText = zadaniLines.join("\n");
  const delim = makeUniqueDelimiter("ZADANI_EOF", zadaniText);

  // Příkazy pro přípravu prostředí
  const setupBlocks = tasks.map(t => {
    const cmds = [];
    if (t.setupCommands) {
      if (Array.isArray(t.setupCommands)) {
        cmds.push(...t.setupCommands.filter(c => c && String(c).trim()));
      } else if (typeof t.setupCommands === "string" && t.setupCommands.trim()) {
        cmds.push(t.setupCommands.trim());
      }
    }
    if (cmds.length === 0) return `# Úkol ${t.step}: ${sanitizeBashString(t.title)} – výchozí stav OK`;
    return `# Úkol ${t.step}: ${sanitizeBashString(t.title)}\n${cmds.join("\n")}`;
  });

  return `#!/bin/bash
# ==============================================================================
# VOŠ a SPŠE Františka Křižíka
# Přípravný skript (Lab Setup): ${title}
# Cílové prostředí: ${sanitizeBashString(environment)}
# ==============================================================================

set -euo pipefail

# ── Kontrola root oprávnění ──────────────────────────────────────────────────
if [ "\$EUID" -ne 0 ]; then
  echo -e "\\e[31m[CHYBA] Tento skript musí být spuštěn jako root (sudo ./setup.sh)\\e[0m"
  exit 1
fi

echo -e "\\e[34m==================================================================\\e[0m"
echo -e "\\e[32m  Příprava laboratorního cvičení: ${title}\\e[0m"
echo -e "\\e[34m==================================================================\\e[0m"

# ── Detekce balíčkovacího systému ────────────────────────────────────────────
if command -v dnf &> /dev/null; then
  PKG_MGR="dnf"
elif command -v apt-get &> /dev/null; then
  PKG_MGR="apt-get"
else
  PKG_MGR="unknown"
fi
echo -e "\\e[33m[*] Správce balíčků: \$PKG_MGR\\e[0m"

# ── Zjištění domovské složky studenta ────────────────────────────────────────
TARGET_USER="\${SUDO_USER:-\$USER}"
USER_HOME="\$(getent passwd "\$TARGET_USER" | cut -d: -f6)"
if [ -z "\$USER_HOME" ]; then
  USER_HOME="/home/\$TARGET_USER"
fi
README_FILE="\$USER_HOME/ZADANI.txt"

# ── Zápis zadání do souboru ──────────────────────────────────────────────────
cat << '${delim}' > "\$README_FILE"
${zadaniText}
${delim}

chown "\$TARGET_USER:\$TARGET_USER" "\$README_FILE" 2>/dev/null || true
chmod 644 "\$README_FILE"
echo -e "\\e[32m[✓] Soubor se zadáním: \$README_FILE\\e[0m"

# ── Příprava prostředí podle úkolů ───────────────────────────────────────────
echo -e "\\e[33m[*] Provádím konfiguraci a přípravu úloh...\\e[0m"

${setupBlocks.join("\n\n")}

echo ""
echo -e "\\e[32m==================================================================\\e[0m"
echo -e "\\e[32m  [HOTOVO] Prostředí úspěšně připraveno!\\e[0m"
echo -e "\\e[32m  Zadání: \$README_FILE\\e[0m"
echo -e "\\e[32m  Kontrola: sudo ./check.sh\\e[0m"
echo -e "\\e[32m==================================================================\\e[0m"
`;
}

/**
 * Vygeneruje kompletní spustitelný Bash skript pro automatickou kontrolu cvičení (check.sh / Autograder)
 * @param {Object} labData
 * @returns {string}
 */
export function buildCheckScript(labData) {
  const title = sanitizeBashString(labData.title || "Praktické cvičení");
  const tasks = labData.tasks || [];
  const scoring = labData.scoring || [];

  // Dynamický MAX_SCORE – součet všech bodů
  const taskChecks = tasks.map((t, idx) => {
    const points = scoring[idx]?.points || Math.round(100 / (tasks.length || 1));
    return { task: t, points };
  });
  const maxScore = taskChecks.reduce((sum, tc) => sum + tc.points, 0);

  // Generujeme check bloky
  const checkBlocks = taskChecks.map(({ task: t, points }) => {
    const safeTitle = sanitizeBashString(t.title);
    const safeHint = sanitizeBashString(t.instruction);
    const hasCheckLogic = t.checkLogic && String(t.checkLogic).trim().length > 0;

    if (!hasCheckLogic) {
      // Bez checkLogic → ruční kontrola, body se nepřičítají automaticky
      return `# ──────────────────────────────────────────────────────────────────────────────
# Úkol ${t.step}: ${safeTitle} (${points} bodů) – RUČNÍ KONTROLA
# ──────────────────────────────────────────────────────────────────────────────
echo -e "Úkol ${t.step} (${safeTitle}): \\e[33m[ RUČNÍ KONTROLA ] (max ${points} b.)\\e[0m"
echo -e "   \\e[33m-> Automatická validace není k dispozici. Vyučující zkontroluje ručně.\\e[0m"
MANUAL_TASKS=\$((MANUAL_TASKS + 1))
MANUAL_POINTS=\$((MANUAL_POINTS + ${points}))`;
    }

    // S checkLogic → automatická kontrola
    // set -e v subshell zajistí, že první chybný příkaz = fail
    // stdout+stderr přesměrování, aby výstup nenarušil formátování
    return `# ──────────────────────────────────────────────────────────────────────────────
# Úkol ${t.step}: ${safeTitle} (${points} bodů)
# ──────────────────────────────────────────────────────────────────────────────
echo -ne "Úkol ${t.step} (${safeTitle}): "
if ( set -e
${String(t.checkLogic).trim()}
) > /dev/null 2>&1; then
  echo -e "\\e[32m[ OK ] (+${points} b.)\\e[0m"
  SCORE=\$((SCORE + ${points}))
else
  echo -e "\\e[31m[ CHYBA ] (0 b.)\\e[0m"
  echo -e "   \\e[33m-> Nápověda: ${safeHint}\\e[0m"
fi`;
  });

  return `#!/bin/bash
# ==============================================================================
# VOŠ a SPŠE Františka Křižíka
# Autograder / Kontrolní skript: ${title}
# ==============================================================================

# ── Kontrola root oprávnění ──────────────────────────────────────────────────
if [ "\$EUID" -ne 0 ]; then
  echo -e "\\e[33m[UPOZORNĚNÍ] Pro kompletní kontrolu doporučujeme: sudo ./check.sh\\e[0m"
fi

SCORE=0
MAX_SCORE=${maxScore}
MANUAL_TASKS=0
MANUAL_POINTS=0

echo -e "\\e[34m==================================================================\\e[0m"
echo -e "\\e[1m  KONTROLA VYPRACOVÁNÍ: ${title}\\e[0m"
echo -e "\\e[34m==================================================================\\e[0m"
echo ""

${checkBlocks.join("\n\n")}

echo ""
echo -e "\\e[34m==================================================================\\e[0m"

# ── Výpočet výsledku ─────────────────────────────────────────────────────────
AUTO_MAX=\$((MAX_SCORE - MANUAL_POINTS))
if [ "\$AUTO_MAX" -gt 0 ]; then
  PERCENT=\$((SCORE * 100 / AUTO_MAX))
else
  PERCENT=0
fi

echo -e "\\e[1m  AUTOMATICKY OVĚŘENO: \$SCORE / \$AUTO_MAX bodů (\$PERCENT%)\\e[0m"

if [ "\$MANUAL_TASKS" -gt 0 ]; then
  echo -e "\\e[33m  RUČNÍ KONTROLA: \$MANUAL_TASKS úkol(ů) za \$MANUAL_POINTS b. – zkontroluje vyučující\\e[0m"
fi

# Známkování (z automaticky ověřené části)
if [ "\$PERCENT" -ge 85 ]; then
  GRADE="1 (Výborně)"
  COLOR="\\e[32m"
elif [ "\$PERCENT" -ge 70 ]; then
  GRADE="2 (Chvalitebně)"
  COLOR="\\e[32m"
elif [ "\$PERCENT" -ge 50 ]; then
  GRADE="3 (Dobře)"
  COLOR="\\e[33m"
elif [ "\$PERCENT" -ge 35 ]; then
  GRADE="4 (Dostatečně)"
  COLOR="\\e[33m"
else
  GRADE="5 (Nedostatečně)"
  COLOR="\\e[31m"
fi

echo -e "  Navrhovaná známka (auto): \$COLOR\$GRADE\\e[0m"
echo -e "\\e[34m==================================================================\\e[0m"
`;
}

/**
 * Stáhne textový obsah jako soubor .sh
 * @param {string} filename
 * @param {string} content
 */
export function downloadBashScript(filename, content) {
  const safeName = sanitizeFilename(filename, "script", ".sh");
  const normalized = content.replace(/\r\n/g, "\n");
  downloadFile(safeName, normalized, "text/x-sh;charset=utf-8");
}
