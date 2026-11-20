# 🎓 VOŠ a SPŠE Františka Křižíka – Testovací portál

Webová aplikace pro provádění a správu testů. Postaveno na Firebase (Hosting, Firestore, Auth) s AI generátorem otázek (Gemini).

## 🌐 Live URL
**https://skolakriziktesty.web.app**

## 📁 Struktura projektu

```
quiz-krizik/
├── index.html              # SPA vstupní bod
├── qr.html                 # QR kód stránka pro projektor
├── css/
│   └── styles.css          # Globální styly
├── js/
│   ├── app.js              # Router & auth guard
│   ├── config/
│   │   ├── firebase.js     # Firebase inicializace
│   │   └── GeminiService.js # AI generátor otázek
│   ├── controllers/
│   │   ├── AdminController.js
│   │   ├── AuthController.js
│   │   └── QuizController.js
│   ├── models/
│   │   ├── AttemptModel.js
│   │   ├── TestModel.js
│   │   └── UserModel.js
│   ├── views/
│   │   ├── AdminView.js    # Admin dashboard
│   │   ├── QuizView.js     # Průběh testu
│   │   ├── ResultView.js   # Výsledky + PDF export
│   │   └── WelcomeView.js  # Přihlášení + výběr testu
│   └── utils/
│       ├── AntiCheat.js    # Detekce podvodů
│       └── PdfExport.js    # Export výsledků do PDF
├── firebase.json           # Hosting konfigurace
├── firestore.rules         # Bezpečnostní pravidla
└── firestore.indexes.json  # Firestore indexy
```

## ⚡ Technologie
- **Firebase Hosting** – statický hosting
- **Firestore** – databáze testů, pokusů, uživatelů
- **Firebase Auth** – přihlášení přes Google
- **Firebase AI Logic** – Gemini 2.5 Flash pro generování otázek

## 🔒 Bezpečnost
- Pseudoanonymita – ukládá se pouze UID, nikdy jméno
- Admin ověřen přes JWT token (nezfalšovatelný)
- Firestore rules s immutable fields guard
- AntiCheat detekce (focus loss, copy-paste, atd.)

## 🚀 Deploy
```bash
npx firebase-tools deploy --project skolakriziktesty
```
