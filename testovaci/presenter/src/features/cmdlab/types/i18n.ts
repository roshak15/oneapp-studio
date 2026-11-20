export type SupportedLang = 'cs' | 'en';

export interface I18nTranslations {
  app: {
    title: string;
    subtitle: string;
    offlineBadge: string;
    onlineBadge: string;
    resumedBadge: string;
  };
  navigation: {
    back: string;
    packs: string;
    teacherMode: string;
    settings: string;
  };
  builder: {
    verify: string;
    next: string;
    reset: string;
    hint: string;
    hintsRemaining: string;
    terminalPlaceholder: string;
    paletteTitle: string;
    tapToRemove: string;
    tapToAdd: string;
    simulatedOutput: string;
    safetyWarning: string;
    safetyConfirmTitle: string;
    safetyConfirmBtn: string;
  };
  logforge: {
    rawLog: string;
    targetOutput: string;
    livePreview: string;
    pipelineDropzone: string;
    diffTitle: string;
    diffMissing: string;
    diffExtra: string;
    diffOrder: string;
    matchSuccess: string;
  };
  score: {
    score: string;
    points: string;
    streak: string;
    time: string;
    completed: string;
    stars: string;
    shareCard: string;
    exportCsv: string;
    offlineCode: string;
    copyCode: string;
    codeCopied: string;
    selfExportNote: string;
  };
  teacher: {
    title: string;
    selectPack: string;
    qrTitle: string;
    qrInstruction: string;
    openLink: string;
    editorTitle: string;
    pasteJson: string;
    loadPack: string;
    exportJson: string;
    testSolutions: string;
    allTestsPassed: string;
    testsFailed: string;
    importStudentCode: string;
    importCodeBtn: string;
    studentTable: string;
  };
}

export const translations: Record<SupportedLang, I18nTranslations> = {
  cs: {
    app: {
      title: 'CmdLab',
      subtitle: 'Pipeline Forge',
      offlineBadge: 'Offline režim',
      onlineBadge: 'Připojeno',
      resumedBadge: 'Rozpracovaná úloha obnovena',
    },
    navigation: {
      back: 'Zpět',
      packs: 'Témata',
      teacherMode: 'Učitelský mód',
      settings: 'Nastavení',
    },
    builder: {
      verify: 'Ověřit příkaz',
      next: 'Další úloha',
      reset: 'Vymazat řádek',
      hint: 'Nápověda (-15 b)',
      hintsRemaining: 'Zbývá nápověd',
      terminalPlaceholder: 'Přetáhněte nebo kliknutím vložte bloky...',
      paletteTitle: 'Dostupné bloky',
      tapToRemove: 'Kliknutím odeberete blok',
      tapToAdd: 'Kliknutím přidáte do příkazu',
      simulatedOutput: 'Simulovaný výstup terminálu',
      safetyWarning: 'Destruktivní příkaz! Tento krok může smazat data nebo přepsat systém.',
      safetyConfirmTitle: 'Bezpečnostní prověrka',
      safetyConfirmBtn: 'Potvrdit a spustit',
    },
    logforge: {
      rawLog: 'Surový vstupní log',
      targetOutput: 'Cílový tvar',
      livePreview: 'Živý náhled pipeline',
      pipelineDropzone: 'Sestavte pipeline pomocí filtrů a rour',
      diffTitle: 'Rozdíl oproti cílovému výstupu',
      diffMissing: 'Chybějící řádky',
      diffExtra: 'Přebývající řádky',
      diffOrder: 'Špatné pořadí řádků',
      matchSuccess: 'Výstup se shoduje s cílem!',
    },
    score: {
      score: 'Skóre',
      points: 'bodů',
      streak: 'Série bez chyby',
      time: 'Čas',
      completed: 'Dokončeno',
      stars: 'Hvězdy',
      shareCard: 'Kopírovat pro Google Classroom',
      exportCsv: 'Stáhnout CSV výsledky (self-export)',
      offlineCode: 'Offline předávací kód pro vyučujícího',
      copyCode: 'Kopírovat kód',
      codeCopied: 'Kód zkopírován!',
      selfExportNote: 'CSV slouží jako osobní export studenta. Pro odevzdání učiteli ukažte QR nebo zkopírujte offline kód.',
    },
    teacher: {
      title: 'Učitelský panel',
      selectPack: 'Vyberte téma k promítnutí',
      qrTitle: 'QR kód pro studenty',
      qrInstruction: 'Naskenujte telefonem a začněte procvičovat',
      openLink: 'Otevřít odkaz',
      editorTitle: 'Editor obsahu a tvorba úloh',
      pasteJson: 'Vložit JSON balík',
      loadPack: 'Načíst do aplikace',
      exportJson: 'Exportovat JSON',
      testSolutions: 'Otestovat všechna řešení',
      allTestsPassed: 'Všechna řešení úspěšně prošla validací a emulátorem!',
      testsFailed: 'Některá řešení selhala při testu',
      importStudentCode: 'Načíst offline kód studenta',
      importCodeBtn: 'Zaznamenat výsledek',
      studentTable: 'Přehled odevzdaných výsledků',
    },
  },
  en: {
    app: {
      title: 'CmdLab',
      subtitle: 'Pipeline Forge',
      offlineBadge: 'Offline mode',
      onlineBadge: 'Connected',
      resumedBadge: 'Task resumed',
    },
    navigation: {
      back: 'Back',
      packs: 'Topics',
      teacherMode: 'Teacher Mode',
      settings: 'Settings',
    },
    builder: {
      verify: 'Verify command',
      next: 'Next task',
      reset: 'Clear line',
      hint: 'Hint (-15 pts)',
      hintsRemaining: 'Hints remaining',
      terminalPlaceholder: 'Drag or tap blocks to construct command...',
      paletteTitle: 'Available blocks',
      tapToRemove: 'Tap to remove block',
      tapToAdd: 'Tap to add block',
      simulatedOutput: 'Simulated terminal output',
      safetyWarning: 'Destructive command! This action may erase files or affect the filesystem.',
      safetyConfirmTitle: 'Safety checkpoint',
      safetyConfirmBtn: 'Confirm and execute',
    },
    logforge: {
      rawLog: 'Raw input log',
      targetOutput: 'Target output',
      livePreview: 'Live pipeline preview',
      pipelineDropzone: 'Assemble pipeline with filters and pipes',
      diffTitle: 'Difference from target',
      diffMissing: 'Missing lines',
      diffExtra: 'Extra lines',
      diffOrder: 'Incorrect line order',
      matchSuccess: 'Output matches target exactly!',
    },
    score: {
      score: 'Score',
      points: 'pts',
      streak: 'Streak',
      time: 'Time',
      completed: 'Completed',
      stars: 'Stars',
      shareCard: 'Copy for Google Classroom',
      exportCsv: 'Download CSV results (self-export)',
      offlineCode: 'Offline teacher handoff code',
      copyCode: 'Copy code',
      codeCopied: 'Code copied!',
      selfExportNote: 'CSV is for student personal records. To submit to teacher, display QR or copy offline code.',
    },
    teacher: {
      title: 'Teacher Dashboard',
      selectPack: 'Select topic to present',
      qrTitle: 'QR Code for students',
      qrInstruction: 'Scan with mobile camera to start',
      openLink: 'Open direct link',
      editorTitle: 'Content Editor',
      pasteJson: 'Paste JSON pack',
      loadPack: 'Load into app',
      exportJson: 'Export JSON',
      testSolutions: 'Test all solutions',
      allTestsPassed: 'All solutions passed validation and emulator!',
      testsFailed: 'Some solutions failed validation',
      importStudentCode: 'Import student offline code',
      importCodeBtn: 'Record result',
      studentTable: 'Submitted student results',
    },
  },
};
