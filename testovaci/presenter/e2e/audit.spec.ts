import { expect, test, type Page } from '@playwright/test';

function attachRuntimeErrorListeners(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignoruj pouze offline síťové dotazy třetích stran v izolovaném běhu (např. fonty/Firebase)
      if (!text.includes('ERR_NAME_NOT_RESOLVED')) {
        errors.push(`console.error: ${text}`);
      }
    }
  });
  return errors;
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(2);
}

test.describe('OneAPP-krz v2 — Audit funkčnosti, přirozenosti a designu', () => {
  test('Knihovna, tmavý režim, responzivita (390px) a ŠVP Matice', async ({ page }) => {
    const errors = attachRuntimeErrorListeners(page);

    await page.goto('/library');
    await expect(page.getByRole('heading', { name: 'Plány & Knihovna' })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Ověření přirozeného českého UX bez vývojářského žargonu
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Zero-JSON Ingest Engine');
    expect(bodyText).not.toContain('Local-First Knihovna');

    // Přepnutí na tmavý režim a ověření reálné změny pozadí i data-theme atributu
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.getByTitle('Přepnout na tmavý režim').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe(lightBg);

    // Přepnutí zpět na světlý režim
    await page.getByTitle('Přepnout na světlý režim').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Mobilní šířka (390×844) bez přetékání
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // ŠVP Matice a korektní hierarchie nadpisů
    await page.goto('/curriculum');
    await expect(page.getByRole('heading', { name: 'Plány & Knihovna' })).toBeVisible();
    const h2Count = await page.locator('h2').count();
    expect(h2Count).toBeGreaterThan(0);

    expect(errors).toEqual([]);
  });

  test('Import 4.Op (Servery a klienti), Editor snímků (přepínání režimů, Ctrl+S, Undo) a Promítání', async ({
    page,
  }) => {
    const errors = attachRuntimeErrorListeners(page);

    await page.goto('/create?sample=4op_servery_a_klienti');
    await expect(page.getByText('Přehled připraveného obsahu')).toBeVisible();

    const textarea = page.locator('textarea').first();
    await expect(textarea).toHaveValue(/Servery a klienti/i, { timeout: 10_000 });

    await page.getByRole('button', { name: /Vytvořit výukové materiály/i }).click();
    await page.waitForURL(/\/lessons\/.+\/edit/);

    const slideTypeSelect = page.getByLabel('Typ snímku');
    await expect(slideTypeSelect).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /Nastavení prezentace/i }).click();
    await expect(page.getByTestId('input-deck-title')).toBeVisible();

    // Ověření ručního uložení Ctrl+S i tlačítka stavu
    await page.keyboard.press('ControlOrMeta+s');
    await expect(page.getByRole('button', { name: /Uloženo ✓|Auto-uloženo ✓/ })).toBeVisible();

    // Ověření přepínání typu snímku a rozvržení v Editoru
    await slideTypeSelect.selectOption('terminal_output');
    await expect(slideTypeSelect).toHaveValue('terminal_output');
    await expect(page.getByText('Editor terminálu')).toBeVisible();

    await slideTypeSelect.selectOption('table');
    await expect(slideTypeSelect).toHaveValue('table');
    await expect(page.getByText(/Vizuální editor tabulky/)).toBeVisible();

    const layoutSelect = page.getByLabel('Rozvržení víceblokového snímku');
    await layoutSelect.selectOption('table_focus');
    await expect(layoutSelect).toHaveValue('table_focus');

    // Zpět (Undo) musí vrátit předchozí stav bez chyb
    await page.getByRole('button', { name: 'Zpět' }).first().click();

    // Přechod do režimu Výuky a navigace šipkou doprava
    await page.getByRole('main').getByRole('link', { name: 'Výuka', exact: true }).click();
    await page.waitForURL(/\/lessons\/.+\/present/);
    await page.keyboard.press('ArrowRight');
    await assertNoHorizontalOverflow(page);

    expect(errors).toEqual([]);
  });

  test('Studentský portál (/play) a CmdLab terminálový trenažér (/play/lab)', async ({ page }) => {
    const errors = attachRuntimeErrorListeners(page);

    await page.goto('/play');
    await expect(page.getByText('Studentský portál')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto('/play/lab');
    const skipBtn = page.getByRole('button', { name: 'Přeskočit', exact: true });
    await skipBtn.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
    if (await skipBtn.isVisible()) {
      await skipBtn.click();
    }

    // Kliknutí na první blok v paletě a ověření vložení do terminálového řádku
    const paletteButtons = page.locator('[aria-label*="Kliknutím vložíte do řádku."]');
    await expect(paletteButtons.first()).toBeVisible();
    await paletteButtons.first().click();
    await expect(page.getByText('1 blok', { exact: true })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    expect(errors).toEqual([]);
  });
});
