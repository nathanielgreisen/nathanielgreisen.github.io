import christianFaith from './banks/christian-faith.json' with { type: 'json' };
import { dataQuestions } from './banks/data.js';
import { discreteQuestions } from './banks/discrete.js';
import { choiceLetters } from './quiz-order.js';

// Keep question IDs stable within a version. Increment the version when replacing a bank.
function practiceCourse(code, title, version, questions, details) {
  return {
    code,
    title,
    version,
    slug: code.toLowerCase(),
    questions,
    shuffleChoices: true,
    shuffleQuestions: true,
    ...details,
  };
}

function engineeringBank(entries) {
  return entries.map(([number, topic, prompt, choices, answer, explanation, materials]) => ({
    id: String(number), topic, prompt, choices, correct: choiceLetters.indexOf(answer), explanation, ...materials,
  }));
}

const christianQuestions = christianFaith.questions.map(question => {
  const choices = Object.entries(question.choices);
  return {
    id: question.id,
    prompt: question.question,
    choices: choices.map(([, text]) => text),
    correct: choices.findIndex(([letter]) => letter === question.correct_choice),
    explanation: question.explanation,
    passage: question.passage,
  };
});

export const courses = [
  practiceCourse('ENGR2250', 'Discrete Structures', 2, engineeringBank(discreteQuestions), {
    mockSize: 30,
    conventions: 'P(n, r) denotes permutations and C(n, r) denotes combinations. In Boolean expressions, + means OR, juxtaposition means AND, and an overbar or ¬ means NOT. Integer division uses the floor quotient.',
  }),
  practiceCourse('ENGR2270', 'Data Structures', 2, engineeringBank(dataQuestions), {
    mockSize: 30,
    conventions: 'Use zero-based array indices, distinct keys, and tree height measured in edges (empty tree height −1). In pseudocode, = denotes equality in conditions and assignment in updates. Diagrams are not to scale.',
  }),
  practiceCourse('CHST3700', 'The Christian Faith', 2, christianQuestions, {
    scriptureAttribution: christianFaith.esv_attribution,
  }),
];

export function answeredCount(course, answers = {}) {
  return course.questions.filter(question => Object.hasOwn(answers, question.id)).length;
}
