import { LectureDeck, Slide } from '../../core/types/presentation';
import { StudyDocument, DocumentSection, ReviewQuestion } from '../../core/types/document';
import { createId } from '../../core/utils/ids';

/**
 * Converts a LectureDeck into a rich structured StudyDocument (Výpisky)
 */
export function deckToStudyDocument(deck: LectureDeck, existingDoc?: StudyDocument): StudyDocument {
  const sections: DocumentSection[] = deck.slides.map((slide, index) => {
    return {
      id: `sec-${slide.id || index + 1}`,
      title: `${index + 1}. ${slide.title}`,
      level: 1,
      content: `Podrobný výklad k tématu ${slide.title} probraný v rámci předmětu ${deck.subject}.`,
      bullet_points: slide.content.bullet_points,
      code: slide.content.code,
      terminal: slide.content.terminal,
      mermaid_diagram: slide.content.mermaid_diagram,
      table: slide.content.table,
      embed: slide.content.embed,
      callout: undefined,
    };
  });

  const reviewQuestions: ReviewQuestion[] = existingDoc?.review_questions?.length
    ? existingDoc.review_questions
    : [
        {
          id: 'q-auto-1',
          question: `Vysvětlete hlavní cíl a princip tématu ${deck.title}.`,
          answer: `Téma ${deck.title} rozebírá klíčové koncepty v rámci předmětu ${deck.subject}.`,
          difficulty: 'medium',
          category: 'teorie',
        },
        {
          id: 'q-auto-2',
          question: `Jaké jsou praktické kroky a postupy ověření prezentované v této lekci?`,
          answer: `Postupy zahrnují práci v terminálu, systémová volání a ověření konfigurace podle technických standardů.`,
          difficulty: 'easy',
          category: 'konfigurace',
        },
      ];

  return {
    id: existingDoc?.id || createId('doc'),
    title: deck.title,
    subtitle: `Výuková skripta a výpisky k přednášce — ${deck.subject}`,
    subject: deck.subject,
    author: deck.author || existingDoc?.author || 'KrizikPrez Engine',
    school: existingDoc?.school || 'Střední průmyslová škola elektrotechnická (SPŠE)',
    date: existingDoc?.date || new Date().getFullYear().toString(),
    tags: existingDoc?.tags || [deck.subject, 'Výpisky', 'SPŠE', 'Maturita'],
    summary: existingDoc?.summary || `Ucelený souhrnný studijní materiál k tématu ${deck.title} pro střední průmyslové školy elektrotechnické.`,
    learning_objectives: existingDoc?.learning_objectives || [
      `Zvládnout teoretické koncepty tématu ${deck.title}.`,
      'Aplikovat praktické ukázky kódu a diagnostiky.',
      'Připravit se na kontrolní test a maturitní otázky.',
    ],
    sections,
    review_questions: reviewQuestions,
    ...(existingDoc?.quiz_bank ? { quiz_bank: existingDoc.quiz_bank } : {}),
    ...(deck.sources ? { sources: deck.sources.map((source) => ({ ...source })) } : (existingDoc?.sources ? { sources: existingDoc.sources } : {})),
  };
}

/**
 * Converts a StudyDocument into a presentation LectureDeck
 */
export function studyDocumentToDeck(doc: StudyDocument): LectureDeck {
  const slides: Slide[] = doc.sections.map((sec, idx) => {
    let slideType: Slide['type'] = 'theory';
    if (sec.code) slideType = 'code_walkthrough';
    else if (sec.terminal) slideType = 'terminal_output';
    else if (sec.mermaid_diagram) slideType = 'network_topology';
    else if (sec.table) slideType = 'table';
    else if (sec.embed) slideType = 'embed';

    return {
      id: `slide-${sec.id || idx + 1}`,
      title: sec.title.replace(/^\d+\.\s*/, ''),
      type: slideType,
      content: {
        bullet_points: sec.bullet_points || [sec.content],
        code: sec.code,
        terminal: sec.terminal,
        mermaid_diagram: sec.mermaid_diagram,
        table: sec.table,
        embed: sec.embed,
      },
      teacher_notes: sec.callout?.content,
    };
  });

  return {
    title: doc.title,
    subject: doc.subject,
    author: doc.author,
    slides,
    ...(doc.sources ? { sources: doc.sources.map((source) => ({ ...source })) } : {}),
  };
}
