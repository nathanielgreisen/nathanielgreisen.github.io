import christianFaith from './banks/christian-faith.json' with { type: 'json' };
import { dataExtraChoices, dataQuestions } from './banks/data.js';
import { discreteExtraChoices, discreteQuestions } from './banks/discrete.js';
import { dataExtreme } from './banks/data-extreme.js';
import { discreteExtreme } from './banks/discrete-extreme.js';
import { choiceLetters } from './quiz-order.js';

// Keep question IDs stable within a version. Increment the version when replacing a bank.
function practiceCourse(code, title, version, questions, details) {
  return {
    code,
    title,
    version,
    slug: code.toLowerCase(),
    questions,
    shuffleQuestions: true,
    ...details,
  };
}

function engineeringBank(entries, extraChoices) {
  return entries.map(([number, topic, prompt, choices, answer, explanation, materials]) => ({
    id: String(number), topic, prompt, choices: [...choices, extraChoices[number]], hasOptionalChoice: true,
    correct: choiceLetters.indexOf(answer), explanation, ...materials,
  }));
}

function withExtremeChallenge(course, variants) {
  const questions = course.questions.map((official, index) => {
    const [prompt, correctAnswer, distractors, explanation, materials] = variants[index];
    const choices = [...distractors];
    choices.splice(official.correct, 0, correctAnswer);
    return {
      id: official.id, topic: official.topic, choices, correct: official.correct, hasOptionalChoice: true,
      prompt, explanation, ...materials,
    };
  });
  // Generated and official attempts have independent bank versions.
  return {
    ...course,
    extremeCourse: { ...course, version: 1000 + course.version, questions, isExtremeChallenge: true },
  };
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
  withExtremeChallenge(practiceCourse('ENGR2250', 'Discrete Structures', 2, engineeringBank(discreteQuestions, discreteExtraChoices), {
    supportsExtraChoice: true,
    mockSize: 30,
    conventions: 'P(n, r) denotes permutations and C(n, r) denotes combinations. In Boolean expressions, + means OR, juxtaposition means AND, and an overbar or ¬ means NOT. Integer division uses the floor quotient.',
  }), discreteExtreme),
  withExtremeChallenge(practiceCourse('ENGR2270', 'Data Structures', 2, engineeringBank(dataQuestions, dataExtraChoices), {
    supportsExtraChoice: true,
    mockSize: 30,
    conventions: 'Use zero-based array indices, distinct keys, and tree height measured in edges (empty tree height −1). In pseudocode, = denotes equality in conditions and assignment in updates. Diagrams are not to scale.',
  }), dataExtreme),
  practiceCourse('CHST3700', 'The Christian Faith', 2, christianQuestions, {
    mockSize: 50,
    scriptureAttribution: christianFaith.esv_attribution,
  }),
];

export function answeredCount(course, answers = {}) {
  return course.questions.filter(question => Object.hasOwn(answers, question.id)).length;
}
