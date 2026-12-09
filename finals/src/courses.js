import { dataQuestions } from './banks/data.js';
import { discreteQuestions } from './banks/discrete.js';
import { choiceLetters } from './quiz-order.js';

// Keep question IDs stable within a version. Increment the version when replacing a bank.
// The number after the choices is the zero-based index of the correct answer.
function course(code, title, version, entries) {
  return {
    code,
    title,
    version,
    slug: code.toLowerCase(),
    questions: entries.map(([id, prompt, choices, correct, explanation, materials]) => ({
      id, prompt, choices, correct, explanation, ...materials,
    })),
  };
}


function practiceCourse(code, title, entries, conventions) {
  const bank = course(code, title, 2, entries.map(([number, topic, prompt, choices, answer, explanation, materials]) => {
    return [String(number), prompt, choices, choiceLetters.indexOf(answer), explanation, { topic, ...materials }];
  }));
  return { ...bank, conventions, shuffleChoices: true, shuffleQuestions: true };
}

export const courses = [
  practiceCourse('ENGR2250', 'Discrete Structures', discreteQuestions,
    'P(n, r) denotes permutations and C(n, r) denotes combinations. In Boolean expressions, + means OR, juxtaposition means AND, and an overbar or ¬ means NOT. Integer division uses the floor quotient.'),
  practiceCourse('ENGR2270', 'Data Structures', dataQuestions,
    'Use zero-based array indices, distinct keys, and tree height measured in edges (empty tree height −1). In pseudocode, = denotes equality in conditions and assignment in updates. Diagrams are not to scale.'),
  course('CHST3700', 'The Christian Faith', 1, [
    ['gospels', 'Which book is one of the four canonical Gospels?',
      ['Acts', 'Mark', 'Romans', 'Revelation'], 1,
      'The four Gospels are Matthew, Mark, Luke, and John.'],
    ['incarnation', 'What does the Incarnation refer to in Christian theology?',
      ['The creation of the world', 'The formation of the biblical canon', 'The Son of God becoming human in Jesus Christ', 'The founding of the first church council'], 2,
      'The Incarnation is the Christian claim that the Son of God took on human nature in Jesus.'],
    ['easter', 'What event does Easter celebrate?',
      ['The birth of Jesus', 'The baptism of Jesus', 'The conversion of Paul', 'The resurrection of Jesus'], 3,
      'Easter celebrates Jesus rising from the dead.'],
    ['parable', 'Which parable features a traveler who helps a wounded stranger?',
      ['The Good Samaritan', 'The Sower', 'The Lost Coin', 'The Talents'], 0,
      'In Luke 10, a Samaritan cares for an injured traveler after others pass him by.'],
    ['epistle', 'What is an epistle?',
      ['A hymn', 'A letter', 'A parable', 'A council'], 1,
      'An epistle is a letter. Many books of the New Testament are written in this form.'],
    ['creed', 'Which creed takes its name from the council held in 325 CE?',
      ['Apostles’ Creed', 'Athanasian Creed', 'Nicene Creed', 'Chalcedonian Definition'], 2,
      'The Nicene Creed takes its name from the First Council of Nicaea.'],
  ]),
];

export function answeredCount(course, answers = {}) {
  return course.questions.filter(question => Object.hasOwn(answers, question.id)).length;
}
