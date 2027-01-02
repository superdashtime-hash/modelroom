// The cover of each binder: one color and one small drawing for each broad subject.
export const COVERS = {
  math: { color: '#1d5a80', icon: ['M5 7h6', 'M8 4v6', 'M14 7h5', 'M5.5 14.5l5 5', 'M10.5 14.5l-5 5', 'M14 15.5h5', 'M14 18.5h5'] },
  english: { color: '#9a2a2a', icon: ['M12 6.5C10 5 7 4.5 3.5 4.8V18c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.7V4.8C17 4.5 14 5 12 6.5z', 'M12 6.5v13'] },
  science: { color: '#2b6340', icon: ['M9.5 3.5h5', 'M10.5 3.5v6L5 18.5c-.7 1.3.1 2.5 1.5 2.5h11c1.4 0 2.2-1.2 1.5-2.5l-5.5-9v-6', 'M7.5 15h9'] },
  social: { color: '#8f4310', icon: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M3.5 12h17', 'M12 3.5c5 5 5 12 0 17', 'M12 3.5c-5 5-5 12 0 17'] },
  arts: { color: '#8a2560', icon: ['M9 18V6l10-2v12', 'M6.5 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 'M16.5 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'] },
  computing: { color: '#14605c', icon: ['M4 5h16v11H4z', 'M9 20h6', 'M12 16v4', 'M10 8.5l-2 2 2 2', 'M14 8.5l2 2-2 2'] },
  languages: { color: '#6a5410', icon: ['M4 5h16v11h-8l-4 4v-4H4z', 'M8 9h8', 'M8 12h5'] },
  work: { color: '#4a4560', icon: ['M4 8h16v11H4z', 'M9 8V5h6v3', 'M4 13h16'] },
  health: { color: '#a02c4e', icon: ['M12 20C6 16 3.5 12.5 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3.5-2.5 7-8.5 11z'] },
};
const RULES = [[/computer|computing|cyber/i, 'computing'], [/nursing/i, 'health'], [/business|economics|engineering|seminar|research/i, 'work'], [/psychology|social|history|government|geography|american studies/i, 'social'], [/\barts?\b|music/i, 'arts'], [/math|calculus|statistics/i, 'math'], [/english|humanities/i, 'english'], [/spanish|french|german|italian|chinese|japanese|latin|language/i, 'languages']];
export const coverOf = b => RULES.find(r => r[0].test(b.name))?.[1] || 'science';
