import type { LectureDeck, Slide, SlideContent } from '../../core/types/presentation';
import { isSlideType } from '../presenter/registry';
import {
  readBlocks,
  readBlocksStyle,
  readCodeBlock,
  readEmbedBlock,
  readImages,
  readTableBlock,
  readTerminalBlock,
} from '../ingest/jsonContentGuards';
import { isRecord, isUnknownArray, passthroughTextArray } from '../ingest/jsonGuards';

export type SingleSlideJsonResult =
  | { ok: true; slide: Slide }
  | { ok: false; message: string };

const slideKeys = new Set(['id', 'title', 'type', 'content', 'teacher_notes', 'show_bullet_markers', 'watermark', 'watermark_opacity', 'font_heading', 'font_body', 'text_color', 'color_heading', 'color_body', 'op2_color_scheme']);
const contentKeys = new Set(['bullet_points', 'code', 'terminal', 'mermaid_diagram', 'table', 'embed', 'images', 'blocks', 'blocks_style']);

/**
 * Jednosnímkový editor nepoužívá tolerantní import celé prezentace: chybná
 * struktura se odmítne, nikoli nahradí prázdným obsahem či odhadnutým typem.
 * Ověřené čtení médií zachovává i starší neúplné bloky a číselné buňky.
 */
export function parseSingleSlideJson(text: string, original: Slide): SingleSlideJsonResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, message: 'Neplatný JSON. Zkontrolujte uvozovky, čárky a závorky. Snímek se nezměnil.' };
  }

  if (!isRecord(value) || 'slides' in value || 'deck' in value || 'presentation' in value) {
    return { ok: false, message: 'Vložte pouze jeden objekt snímku s poli "title", "type" a "content", ne celou prezentaci ani pole snímků.' };
  }
  const unknownSlideKey = Object.keys(value).find((key) => !slideKeys.has(key));
  if (unknownSlideKey) {
    return { ok: false, message: `Nepodporované pole snímku "${unknownSlideKey}". Metadata prezentace upravujte v JSONu celé prezentace.` };
  }
  if (typeof value.title !== 'string' || !value.title.trim()) {
    return { ok: false, message: 'Pole "title" musí obsahovat neprázdný název snímku.' };
  }
  if (typeof value.type !== 'string' || !isSlideType(value.type)) {
    return { ok: false, message: 'Pole "type" musí být theory, code_walkthrough, terminal_output, network_topology, table, embed nebo image.' };
  }
  if (!isRecord(value.content)) {
    return { ok: false, message: 'Pole "content" musí být objekt s obsahem snímku.' };
  }
  if ('id' in value && typeof value.id !== 'string') {
    return { ok: false, message: 'Pole "id" musí být text, nebo ho vynechte. ID vybraného snímku zůstane zachováno.' };
  }
  if ('teacher_notes' in value && typeof value.teacher_notes !== 'string') {
    return { ok: false, message: 'Pole "teacher_notes" musí být text, nebo ho vynechte.' };
  }
  if ('show_bullet_markers' in value && typeof value.show_bullet_markers !== 'boolean') {
    return { ok: false, message: 'Pole "show_bullet_markers" musí být true nebo false. Pro nastavení dle prezentace ho vynechte.' };
  }
  if ('watermark' in value && typeof value.watermark !== 'boolean') {
    return { ok: false, message: 'Pole "watermark" musí být true nebo false. Pro nastavení dle prezentace ho vynechte.' };
  }
  if ('watermark_opacity' in value && (typeof value.watermark_opacity !== 'number' || Number.isNaN(value.watermark_opacity))) {
    return { ok: false, message: 'Pole "watermark_opacity" musí být číslo (např. 0.04 nebo 0.15).' };
  }
  if ('font_heading' in value && typeof value.font_heading !== 'string') {
    return { ok: false, message: 'Pole "font_heading" musí být text.' };
  }
  if ('font_body' in value && typeof value.font_body !== 'string') {
    return { ok: false, message: 'Pole "font_body" musí být text.' };
  }
  if ('text_color' in value && typeof value.text_color !== 'string') {
    return { ok: false, message: 'Pole "text_color" musí být text s barvou.' };
  }
  if ('color_heading' in value && typeof value.color_heading !== 'string') {
    return { ok: false, message: 'Pole "color_heading" musí být text s barvou.' };
  }
  if ('color_body' in value && typeof value.color_body !== 'string') {
    return { ok: false, message: 'Pole "color_body" musí být text s barvou.' };
  }
  if ('op2_color_scheme' in value && value.op2_color_scheme !== 'white' && value.op2_color_scheme !== 'blue') {
    return { ok: false, message: 'Pole "op2_color_scheme" musí mít hodnotu "white" nebo "blue".' };
  }

  const input = value.content;
  const unknownContentKey = Object.keys(input).find((key) => !contentKeys.has(key));
  if (unknownContentKey) {
    return { ok: false, message: `Nepodporované pole "content.${unknownContentKey}". Obsah snímku se nezměnil.` };
  }

  const invalidContent = (key: string): SingleSlideJsonResult => ({
    ok: false,
    message: `Pole "content.${key}" má neplatnou strukturu. Snímek se nezměnil.`,
  });
  const content: SlideContent = {};
  if ('bullet_points' in input) {
    if (!isUnknownArray(input.bullet_points) || !input.bullet_points.every((item) =>
      item === null || typeof item === 'string' || typeof item === 'boolean' ||
      (typeof item === 'number' && Number.isFinite(item)))) {
      return invalidContent('bullet_points');
    }
    content.bullet_points = passthroughTextArray(input.bullet_points);
  }
  if ('code' in input) {
    const code = readCodeBlock(input.code);
    if (!code) return invalidContent('code');
    content.code = code;
  }
  if ('terminal' in input) {
    const terminal = readTerminalBlock(input.terminal);
    if (!terminal) return invalidContent('terminal');
    content.terminal = terminal;
  }
  if ('mermaid_diagram' in input) {
    if (typeof input.mermaid_diagram !== 'string') return invalidContent('mermaid_diagram');
    content.mermaid_diagram = input.mermaid_diagram;
  }
  if ('table' in input) {
    const table = readTableBlock(input.table);
    if (!table) return invalidContent('table');
    content.table = table;
  }
  if ('embed' in input) {
    const embed = readEmbedBlock(input.embed);
    if (!embed) return invalidContent('embed');
    content.embed = embed;
  }
  if ('images' in input) {
    const images = readImages(input.images);
    if (!images) return invalidContent('images');
    content.images = images;
  }
  if ('blocks' in input) {
    const blocks = readBlocks(input.blocks);
    if (!blocks) return invalidContent('blocks');
    content.blocks = blocks;
  }
  if ('blocks_style' in input) {
    const blocksStyle = readBlocksStyle(input.blocks_style);
    if (!blocksStyle) return invalidContent('blocks_style');
    content.blocks_style = blocksStyle;
  }

  // Neodvozujeme typ z médií: i teorie může uchovávat dočasně skrytý kód.
  const slide: Slide = {
    id: original.id,
    title: value.title,
    type: value.type,
    content,
  };
  if (typeof value.teacher_notes === 'string') slide.teacher_notes = value.teacher_notes;
  if (typeof value.show_bullet_markers === 'boolean') slide.show_bullet_markers = value.show_bullet_markers;
  if (typeof value.watermark === 'boolean') slide.watermark = value.watermark;
  if (typeof value.watermark_opacity === 'number') slide.watermark_opacity = value.watermark_opacity;
  if (typeof value.font_heading === 'string' && value.font_heading) slide.font_heading = value.font_heading;
  if (typeof value.font_body === 'string' && value.font_body) slide.font_body = value.font_body;
  if (typeof value.text_color === 'string' && value.text_color) slide.text_color = value.text_color;
  if (typeof value.color_heading === 'string' && value.color_heading) slide.color_heading = value.color_heading;
  if (typeof value.color_body === 'string' && value.color_body) slide.color_body = value.color_body;
  if (value.op2_color_scheme === 'blue' || value.op2_color_scheme === 'white') slide.op2_color_scheme = value.op2_color_scheme;
  return { ok: true, slide };
}

/** Mění pouze danou pozici. Metadata, zdroje a ostatní objekty zůstávají stejné. */
export function replaceSingleSlide(deck: LectureDeck, index: number, replacement: Slide): LectureDeck {
  if (!Number.isInteger(index) || !deck.slides[index]) {
    throw new RangeError('Vybraný snímek už v prezentaci neexistuje.');
  }
  const slides = [...deck.slides];
  // ID je identita původní pozice, nikoli ID vloženého JSONu.
  slides[index] = { ...replacement, id: deck.slides[index].id };
  return { ...deck, slides };
}
