import { questionsById, shuffle, shuffleChoices, shuffleQuestions } from './quiz-order.js';

const retryDelay = 20 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;
const reviewIntervals = [1, 3, 7, 14];

export function needsPractice(questions, answers, guesses) {
  return questions.filter(question => Object.hasOwn(answers, question.id) &&
    (answers[question.id] !== question.correct || guesses?.[question.id]));
}

export function extraChoiceEnabled(course, record) {
  return Boolean(course.supportsExtraChoice && record?.study?.extraChoice === true);
}

export function createRound(course, questions, previous, extraChoice = extraChoiceEnabled(course, previous)) {
  const pool = { ...course, questions };
  return {
    answers: {},
    question_order: shuffleQuestions(pool, previous?.question_order),
    choice_order: shuffleChoices(questions, previous?.choice_order, extraChoice),
  };
}

export function openRound(round) {
  return round && round.question_order.some(id => !Object.hasOwn(round.answers, id));
}

export function retryRound(course, record) {
  const targets = needsPractice(course.questions, record?.answers ?? {}, record?.study?.guesses);
  return targets.length ? createRound(course, targets, record) : null;
}

export function mockRound(course, record) {
  const questions = shuffle([...course.questions]).slice(0, course.mockSize);
  const previous = { ...record?.choice_order, ...record?.study?.mock?.choice_order };
  return {
    answers: {},
    question_order: questions.map(question => question.id),
    choice_order: shuffleChoices(questions, previous, extraChoiceEnabled(course, record)),
  };
}

export function completedMock(course, record) {
  const mock = record?.study?.mock;
  const ids = mock?.question_order;
  return ids?.length === course.mockSize && new Set(ids).size === course.mockSize &&
    course.questions.filter(question => ids.includes(question.id) &&
      Number.isInteger(mock.answers?.[question.id]) && question.choices[mock.answers[question.id]] !== undefined
    ).length === course.mockSize ? mock : null;
}

export function roundQuestions(course, sequence) {
  return questionsById(course, sequence ?? []);
}

function reviewEntry(record, question) {
  const tracked = record?.study?.schedule?.[question.id];
  const answer = record?.answers?.[question.id];
  // Give questions missed before scheduling was introduced a first review.
  return tracked ?? (answer !== undefined && answer !== question.correct ? { dueAt: 0, step: 0 } : null);
}

export function dueQuestions(course, record, now) {
  return course.questions.filter(question => {
    const review = reviewEntry(record, question);
    return review && review.dueAt <= now;
  });
}

export function retainSchedule(course, record) {
  return Object.fromEntries(course.questions.flatMap(question => {
    const entry = reviewEntry(record, question);
    return entry ? [[question.id, entry]] : [];
  }));
}

export function scheduleAnswer(record, question, confident, now, mode) {
  const schedule = record?.study?.schedule ?? {};
  const previous = reviewEntry(record, question);
  if (!confident) return { ...schedule, [question.id]: { dueAt: now + retryDelay, step: 0 } };
  if (!previous || (mode !== 'retry' && previous.dueAt > now)) return schedule;
  const delay = reviewIntervals[previous.step] * day;
  const step = Math.min(previous.step + 1, reviewIntervals.length - 1);
  return { ...schedule, [question.id]: { dueAt: now + delay, step } };
}

export function scheduleMockMisses(record, questions, answers, now) {
  const schedule = { ...record?.study?.schedule };
  for (const question of questions) {
    if (answers[question.id] === question.correct) continue;
    const dueAt = Math.min(reviewEntry(record, question)?.dueAt ?? Infinity, now + retryDelay);
    schedule[question.id] = { dueAt, step: 0 };
  }
  return schedule;
}
