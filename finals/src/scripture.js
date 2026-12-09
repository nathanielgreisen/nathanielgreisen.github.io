const books = [
  'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth',
  '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther',
  'Job', 'Psalms?', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations',
  'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk',
  'Zephaniah', 'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans',
  '1 Corinthians', '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians',
  '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon',
  'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation',
];
const referencePattern = new RegExp(
  `\\b(?:${books.join('|')}) \\d{1,3}(?::\\d{1,3})?(?:[–—-]\\d{1,3}(?::\\d{1,3})?)?\\b`,
  'g',
);

export function scriptureReferences(prompt, excerptReference) {
  const references = prompt.match(referencePattern) ?? [];
  if (!references.length && excerptReference) references.push(excerptReference);
  return [...new Set(references)];
}

export function scriptureUrls(reference) {
  const path = encodeURIComponent(reference.replace(/[–—]/g, '-')).replaceAll('%20', '+');
  const colors = new URLSearchParams({
    header_font_color: 'D4E3DA',
    body_font_color: 'DFE7E2',
    footer_font_color: 'A7B9AD',
    header_background_color: '101411',
    body_background_color: '101411',
    footer_background_color: '101411',
    body_font_size: '16',
  });
  return {
    embed: `https://www.esv.org/crossref/${path}/?${colors}`,
    source: `https://www.esv.org/verses/${path}/`,
  };
}
