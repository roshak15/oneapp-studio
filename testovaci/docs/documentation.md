# Uživatelská a technická dokumentace – Křižík Test

Tato dokumentace shrnuje ovládání, provoz a údržbu systému pro online zkoušení a procvičování na VOŠ a SPŠE Františka Křižíka.

---

## 1. Uživatelské role a funkce

### 1.1 Student
- **Výběr testu:** Zobrazení dostupných aktivních kvízů seřazených dle předmětů.
- **Průběh testu:**
  - Zobrazení zbývajícího času (odpočet).
  - Přepínání mezi otázkami pomocí postranní/horní mapy otázek.
  - Okamžitá vizuální indikace zodpovězených otázek.
  - Zabezpečení proti podvádění (varování při opuštění okna).
- **Výsledky a zpětná vazba:**
  - Okamžité zobrazení počtu bodů, procentuální úspěšnosti a výsledné známky (1–5).
  - Možnost stažení výsledného protokolu v PDF.
  - Detailní přehled chybných odpovědí s odborným vysvětlením správného řešení.

### 1.2 Učitel / Administrátor
- **Správa testů:**
  - Vytváření nových testů a editace existujících.
  - Nastavení časového limitu a náhodného míchání otázek a odpovědí.
  - Přímá správa správných odpovědí a vysvětlení.
- **AI Asistent a generátor:**
  - Automatické generování otázek na základě tématu, učebních osnov nebo vloženého textu.
  - Import a převod materiálů z NotebookLM nebo strukturovaných podkladů.
- **Exporty a integrace:**
  - Export do formátu **Moodle GIFT** pro přímý import do školního LMS.
  - Export do **Google Forms** (Google Apps Script).
  - Tiskové sestavy a export do protokolu laboratorních prací (.docx).
  - Generování QR kódů pro rychlé otevření kvízu studenty na mobilních zařízeních.
- **Statistiky a analýza:**
  - Přehled odevzdaných pokusů studentů.
  - Analýza nejčastějších chyb a úspěšnosti jednotlivých otázek.

---

## 2. Vývojové a provozní instrukce

### 2.1 Lokální spuštění a testování
Aplikace nevyžaduje složitý bundler, jedná se o čisté ES moduly.

1. **Spuštění lokálního HTTP serveru:**
   ```bash
   npx serve public
   # nebo
   python3 -m http.server 8000 --directory public
   ```
2. **Spuštění automatických testů:**
   ```bash
   npm test
   ```

### 2.2 Nasazení (Deployment)
Nasazení probíhá přes Firebase CLI nebo připravený skript `deploy.sh`:

```bash
# Nasazení frontendu, pravidel i cloudových funkcí
./deploy.sh
# nebo přímo
firebase deploy
```

---

## 3. Konfigurace prostředí

- **Firebase projekt:** `skolakriziktesty`
- **Konfigurační soubor frontendu:** `public/js/config/firebase.js`
- **Pravidla databáze:** `firestore.rules`
- **API klíče:** Konfigurace pro Google Gemini API se načítá buď z bezpečného nastavení v Cloud Functions, nebo lokálně v administraci administrátorem přes `GeminiService`.
