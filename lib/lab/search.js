/**
 * بحث واحد في المعمل كله: العناصر، التفاعلات، الكروت، والقوانين.
 * بيدوّر في العربي والإنجليزي والرموز.
 */

import { ELEMENTS } from './elements.js';
import { REACTIONS, REACTION_TYPES } from './reactions.js';
import { FLASHCARDS } from './flashcards.js';
import { LAWS } from './laws.js';
import { DICTIONARY } from './dictionary.js';
import { SUBSTANCES, PROPERTY_CATEGORIES } from './properties.js';
import { MOLECULES, GEOMETRIES } from './molecules.js';

export const LAB_SECTIONS = {
  element: 'عنصر',
  reaction: 'تفاعل',
  card: 'كارت',
  law: 'قانون',
  term: 'مصطلح',
  substance: 'مادة',
  molecule: 'جزيء',
};

export function buildIndex() {
  const index = [];

  for (const element of ELEMENTS) {
    index.push({
      type: 'element',
      id: `element-${element.number}`,
      title: `${element.ar} (${element.symbol})`,
      subtitle: `عنصر رقم ${element.number} · كتلة ${element.mass}`,
      href: `/lab/periodic-table?element=${element.number}`,
      keywords: `${element.ar} ${element.symbol} ${element.en || ''} ${element.category || ''} ${element.number}`.toLowerCase(),
    });
  }

  for (const reaction of REACTIONS) {
    index.push({
      type: 'reaction',
      id: `reaction-${reaction.id}`,
      title: reaction.title,
      subtitle: reaction.eq,
      href: `/lab/reactions?q=${encodeURIComponent(reaction.title)}`,
      keywords: `${reaction.title} ${reaction.eq} ${reaction.observation} ${reaction.conditions || ''} ${REACTION_TYPES[reaction.type] || ''}`.toLowerCase(),
    });
  }

  for (const card of FLASHCARDS) {
    index.push({
      type: 'card',
      id: `card-${card.id}`,
      title: card.front,
      subtitle: card.back,
      href: '/lab/flashcards',
      keywords: `${card.front} ${card.back}`.toLowerCase(),
    });
  }

  for (const law of LAWS) {
    index.push({
      type: 'law',
      id: `law-${law.id}`,
      title: law.name,
      subtitle: law.formula,
      href: '/lab/laws',
      keywords: `${law.name} ${law.formula} ${law.vars} ${law.use}`.toLowerCase(),
    });
  }

  for (const term of DICTIONARY) {
    index.push({
      type: 'term',
      id: `term-${term.id}`,
      title: `${term.ar} — ${term.en}`,
      subtitle: term.def,
      href: `/lab/dictionary?q=${encodeURIComponent(term.ar)}`,
      keywords: `${term.ar} ${term.en} ${term.def} ${term.example}`.toLowerCase(),
    });
  }

  for (const item of SUBSTANCES) {
    index.push({
      type: 'substance',
      id: `substance-${item.id}`,
      title: `${item.ar} (${item.formula})`,
      subtitle: `${item.state} · ${item.color}`,
      href: `/lab/properties?q=${encodeURIComponent(item.ar)}`,
      keywords: `${item.ar} ${item.en} ${item.formula} ${item.state} ${PROPERTY_CATEGORIES[item.category] || ''} ${item.uses}`.toLowerCase(),
    });
  }

  for (const molecule of MOLECULES) {
    index.push({
      type: 'molecule',
      id: `molecule-${molecule.id}`,
      title: `${molecule.ar} (${molecule.formula})`,
      subtitle: `${GEOMETRIES[molecule.geometry] || molecule.geometry}${molecule.angle ? ` · ${molecule.angle}°` : ''}`,
      href: `/lab/structures?m=${molecule.id}`,
      keywords: `${molecule.ar} ${molecule.en} ${molecule.formula} ${GEOMETRIES[molecule.geometry] || ''} ${molecule.polarity} ${molecule.bondType}`.toLowerCase(),
    });
  }

  return index;
}

export function searchLab(query, limitPerType = 8) {
  const text = String(query || '').trim().toLowerCase();
  if (!text) return [];
  const words = text.split(/\s+/).filter(Boolean);
  const index = buildIndex();

  // الكلمات القصيرة (زي رمز عنصر) لازم تطابق كلمة كاملة، مش أي جزء من كلمة
  const matches = (haystack, word) => {
    if (word.length > 3) return haystack.includes(word);
    return new RegExp(`(^|[^a-z\u0621-\u064a])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z\u0621-\u064a]|$)`).test(haystack);
  };

  const scored = index
    .map((item) => {
      let score = 0;
      const title = item.title.toLowerCase();
      for (const word of words) {
        if (matches(title, word)) score += 3;
        else if (matches(item.keywords, word)) score += 1;
      }
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const counts = {};
  const results = [];
  for (const entry of scored) {
    const used = counts[entry.item.type] || 0;
    if (used >= limitPerType) continue;
    counts[entry.item.type] = used + 1;
    results.push(entry.item);
  }
  return results;
}
