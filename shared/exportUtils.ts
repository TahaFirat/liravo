import type { VaultItem } from './types.js';

function escapeCsv(value: string | number | boolean): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportVaultToCsv(items: VaultItem[]): string {
  const headers = [
    'Chunk',
    'IPA',
    'TurkishMeaning',
    'CEFR',
    'Language',
    'Scene',
    'ExampleSentence',
    'PatternNote',
    'RetrievabilityPct',
    'StabilityDays',
    'Difficulty',
    'Status',
    'PinnedForTomorrow',
  ];

  const rows = items.map((item) =>
    [
      item.chunkText,
      item.ipa,
      item.translationTr,
      item.cefrLevel,
      item.lang,
      item.sceneTitle,
      item.exampleSentence,
      item.patternNoteTr,
      item.retrievability,
      item.stabilityDays.toFixed(1),
      item.difficulty.toFixed(2),
      item.status,
      item.pinnedForStory ? 'yes' : 'no',
    ]
      .map(escapeCsv)
      .join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

/**
 * Generates an Anki-ready tab-separated import file with #separator:tab & #html:true directives
 * so users can import directly via File -> Import in Anki Desktop / AnkiMobile.
 */
export function exportVaultToAnkiTsv(items: VaultItem[]): string {
  const directives = [
    '#separator:tab',
    '#html:true',
    '#notetype:Basic',
    '#deck:Sarmal::Kelime ve Kalip Deposu',
    '#tags column:3',
  ];

  const lines = items.map((item) => {
    const front = `<b>${item.chunkText}</b><br><small style="color:#666">${item.ipa}</small><br><i>${item.exampleSentence}</i>`;
    const back = `<b>${item.translationTr}</b><br><small>${item.patternNoteTr}</small><br><span style="color:#0F766E">Sahne: ${item.sceneTitle} (${item.cefrLevel}) · FSRS R:%${item.retrievability}</span>`;
    const tags = `sarmal lang_${item.lang} cefr_${item.cefrLevel} status_${item.status}`;
    return `${front.replace(/\t/g, ' ')}\t${back.replace(/\t/g, ' ')}\t${tags}`;
  });

  return [...directives, ...lines].join('\n');
}
