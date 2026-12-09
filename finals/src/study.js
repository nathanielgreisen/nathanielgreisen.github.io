import { questionsById, shuffleChoices, shuffleQuestions } from './quiz-order.js';

export function needsPractice(questions, answers, guesses) {
  return questions.filter(question => Object.hasOwn(answers, question.id) &&
    (answers[question.id] !== question.correct || guesses?.[question.id]));
}

export function createRound(course, questions, previous) {
  const pool = { ...course, questions };
  return {
    answers: {},
    question_order: shuffleQuestions(pool, previous?.question_order),
    choice_order: shuffleChoices(questions, previous?.choice_order),
  };
}

export function openRound(round) {
  return round && round.question_order.some(id => !Object.hasOwn(round.answers, id));
}

export function retryRound(course, record) {
  const targets = needsPractice(course.questions, record?.answers ?? {}, record?.study?.guesses);
  return targets.length ? createRound(course, targets, record) : null;
}

export function roundQuestions(course, round) {
  return questionsById(course, round?.question_order ?? []);
}
