/**
 * Zvýraznění syntaxe přes highlight.js.
 *
 * Knihovna se všemi jazyky má ~1 MB, proto se načítá dynamicky až při prvním
 * použití (stejně jako mermaid). Pro Reveal.js export se highlight.js
 * načítá z CDN – viz export/revealHtml.ts.
 */

import type { HLJSApi } from 'highlight.js';

let hljsPromise: Promise<HLJSApi> | null = null;

async function loadHljs(): Promise<HLJSApi> {
  if (!hljsPromise) {
    hljsPromise = (async () => {
      const [
        coreModule,
        c,
        cpp,
        python,
        bash,
        json,
        xml,
        css,
        sql,
        markdown,
        apache,
        nginx
      ] = await Promise.all([
        import('highlight.js/lib/core'),
        import('highlight.js/lib/languages/c'),
        import('highlight.js/lib/languages/cpp'),
        import('highlight.js/lib/languages/python'),
        import('highlight.js/lib/languages/bash'),
        import('highlight.js/lib/languages/json'),
        import('highlight.js/lib/languages/xml'),
        import('highlight.js/lib/languages/css'),
        import('highlight.js/lib/languages/sql'),
        import('highlight.js/lib/languages/markdown'),
        import('highlight.js/lib/languages/apache'),
        import('highlight.js/lib/languages/nginx'),
      ]);

      const core = (coreModule.default || coreModule) as unknown as HLJSApi;

      core.registerLanguage('c', c.default || c);
      core.registerLanguage('cpp', cpp.default || cpp);
      core.registerLanguage('c++', cpp.default || cpp);
      core.registerLanguage('python', python.default || python);
      core.registerLanguage('py', python.default || python);
      core.registerLanguage('bash', bash.default || bash);
      core.registerLanguage('sh', bash.default || bash);
      core.registerLanguage('json', json.default || json);
      core.registerLanguage('xml', xml.default || xml);
      core.registerLanguage('html', xml.default || xml);
      core.registerLanguage('css', css.default || css);
      core.registerLanguage('sql', sql.default || sql);
      core.registerLanguage('markdown', markdown.default || markdown);
      core.registerLanguage('md', markdown.default || markdown);
      core.registerLanguage('apache', apache.default || apache);
      core.registerLanguage('nginx', nginx.default || nginx);

      return core;
    })();
  }
  return hljsPromise;
}

/**
 * Zvýrazní všechny bloky `pre code` v kontejneru.
 * Vrací promise – volající typicky výsledek nečeká (useEffect).
 */
export async function highlightCodeIn(container: HTMLElement | null): Promise<void> {
  if (!container) return;
  const blocks = container.querySelectorAll<HTMLElement>('pre code');
  if (blocks.length === 0) return;
  const hljs = await loadHljs();
  // Kontejner mohl mezitím zmizet (přepnutí snímku / odpojení komponenty)
  if (!container.isConnected) return;
  blocks.forEach((block) => {
    if (block.isConnected) hljs.highlightElement(block);
  });
}
