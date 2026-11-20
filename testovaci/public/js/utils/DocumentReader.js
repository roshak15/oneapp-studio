// ============================================================
// DocumentReader.js – Klientská týmová podpora pro čtení PDF, DOCX, TXT a MD
// ============================================================

/**
 * Extrahuje čistý text ze souboru (PDF, DOCX, TXT, MD) v prohlížeči
 * @param {File} file
 * @returns {Promise<{text: string, fileName: string, fileType: string, charCount: number}>}
 */
export async function extractTextFromDocument(file) {
  const name = file.name;
  const ext = name.split(".").pop().toLowerCase();
  const arrayBuffer = await file.arrayBuffer();
  let text = "";

  if (ext === "pdf") {
    if (typeof window.pdfjsLib === "undefined") {
      throw new Error("Knihovna PDF.js se nepodařilo načíst z CDN.");
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let pagesText = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageStrings = content.items.map(item => item.str);
      pagesText.push(pageStrings.join(" "));
    }
    text = pagesText.join("\n\n");
  } else if (ext === "docx") {
    if (typeof window.mammoth === "undefined") {
      throw new Error("Knihovna Mammoth.js pro DOCX se nepodařilo načíst.");
    }
    const result = await window.mammoth.extractRawText({ arrayBuffer: arrayBuffer });
    text = result.value;
  } else if (["txt", "md", "csv", "json"].includes(ext)) {
    const decoder = new TextDecoder("utf-8");
    text = decoder.decode(arrayBuffer);
  } else {
    throw new Error(`Podporované formáty jsou .pdf, .docx, .txt, .md a .json (váš soubor: .${ext})`);
  }

  text = text.trim();
  if (!text) {
    throw new Error(`Soubor "${name}" je prázdný nebo neobsahuje čitelný text.`);
  }

  // Pokud jde o JSON, pokusíme se detekovat a zformátovat RAG strukturu
  let ragData = null;
  if (ext === "json") {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object") {
        ragData = {
          raw: parsed,
          meta: parsed.meta || null,
          slidesCount: Array.isArray(parsed.slides) ? parsed.slides.length : 0,
          formattedText: formatRAGJsonToText(parsed)
        };
      }
    } catch (e) {
      console.warn("JSON parsing warning:", e);
    }
  }

  return {
    text,
    fileName: name,
    fileType: ext.toUpperCase(),
    charCount: text.length,
    ragData
  };
}

/**
 * Převede strukturovaný RAG JSON (slidy, meta, key_points, kód) na čistý text pro AI
 * @param {Object} jsonData
 * @returns {string}
 */
export function formatRAGJsonToText(jsonData) {
  if (!jsonData || typeof jsonData !== "object") return String(jsonData || "");

  let out = [];
  if (jsonData.meta) {
    out.push("=== METADATA UČEBNÍHO MATERIÁLU ===");
    if (jsonData.meta.topic) out.push(`Téma: ${jsonData.meta.topic}`);
    if (jsonData.meta.subject) out.push(`Předmět: ${jsonData.meta.subject}`);
    if (jsonData.meta.target_slides_count) out.push(`Počet slidů: ${jsonData.meta.target_slides_count}`);
    out.push("===================================\n");
  }

  if (Array.isArray(jsonData.slides)) {
    jsonData.slides.forEach((s, idx) => {
      const num = s.slide_number || (idx + 1);
      const title = s.title || `Slide ${num}`;
      const type = s.type ? ` [Typ: ${s.type}]` : "";
      out.push(`--- SLIDE ${num}: ${title}${type} ---`);

      if (Array.isArray(s.key_points) && s.key_points.length > 0) {
        out.push("Klíčové body a fakta:");
        s.key_points.forEach(p => out.push(`  • ${p}`));
      } else if (s.content) {
        out.push(`Obsah: ${s.content}`);
      }

      if (s.code_block) {
        const lang = s.code_block.language || "kód";
        const snip = s.code_block.snippet || s.code_block;
        out.push(`Ukázka kódu (${lang}):\n${snip}`);
      }

      if (s.mermaid_diagram) {
        out.push(`Diagram / Schéma:\n${s.mermaid_diagram}`);
      }

      out.push("");
    });
  } else {
    out.push(JSON.stringify(jsonData, null, 2));
  }

  return out.join("\n").trim();
}
