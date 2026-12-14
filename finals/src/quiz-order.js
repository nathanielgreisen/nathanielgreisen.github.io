export const choiceLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function restoreOrder(canonical, savedOrder) {
  if (!Array.isArray(savedOrder) || savedOrder.length !== canonical.length) return canonical;

  const indexes = new Set(savedOrder);
  return canonical.every(index => indexes.has(index)) ? savedOrder : canonical;
}

export function shuffle(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

function choiceIndexes(question, extraChoice) {
  const count = question.choices.length - Number(Boolean(question.hasOptionalChoice && !extraChoice));
  return Array.from({ length: count }, (_, index) => index);
}

export function choiceOrder(question, savedOrder, extraChoice) {
  const savedExtra = Boolean(question.hasOptionalChoice && savedOrder?.length === question.choices.length);
  const order = restoreOrder(choiceIndexes(question, savedExtra), savedOrder);
  if (!question.hasOptionalChoice || extraChoice === undefined || extraChoice === savedExtra) return order;

  const optional = question.choices.length - 1;
  if (!extraChoice) return order.filter(index => index !== optional);

  // Use the existing shuffle to place the extra choice consistently when resuming a four-choice round.
  const slot = order.reduce((seed, index) => seed * 7 + index, Number(question.id)) % question.choices.length;
  return [...order.slice(0, slot), optional, ...order.slice(slot)];
}

export function orderedQuestions(course, savedOrder) {
  if (!Array.isArray(savedOrder)) return course.questions;

  const remaining = new Map(course.questions.map(question => [question.id, question]));
  const ordered = [];
  for (const id of savedOrder) {
    const question = remaining.get(id);
    if (!question) return course.questions;
    ordered.push(question);
    remaining.delete(id);
  }
  // An existing practice attempt can predate questions added to the bank.
  return [...ordered, ...remaining.values()];
}

export function questionsById(course, ids) {
  const questions = new Map(course.questions.map(question => [question.id, question]));
  return ids.map(id => questions.get(id)).filter(Boolean);
}

export function shuffleQuestions(course, previousOrder) {
  if (!course.shuffleQuestions) return null;

  const ids = orderedQuestions(course, previousOrder).map(question => question.id);
  const previousFirst = ids[0];
  const next = shuffle(ids);
  if (next.length > 1 && next[0] === previousFirst) {
    const swap = 1 + Math.floor(Math.random() * (next.length - 1));
    [next[0], next[swap]] = [next[swap], next[0]];
  }
  return next;
}

export function shuffleChoices(questions, previousOrders, extraChoice = false) {
  return Object.fromEntries(questions.map(question => {
    const lastCorrectPosition = choiceOrder(question, previousOrders?.[question.id]).indexOf(question.correct);
    const indexes = choiceIndexes(question, extraChoice);
    const otherChoices = shuffle(indexes.filter(index => index !== question.correct));
    const allowedPositions = indexes.filter(position => position !== lastCorrectPosition);
    const correctPosition = allowedPositions[Math.floor(Math.random() * allowedPositions.length)] ?? 0;
    otherChoices.splice(correctPosition, 0, question.correct);
    return [question.id, otherChoices];
  }));
}

export function relabelExplanation(explanation, order) {
  return explanation.replace(/\[\[([A-Z])\]\]/g, (_, sourceLetter) => {
    return choiceLetters[order.indexOf(choiceLetters.indexOf(sourceLetter))] ?? sourceLetter;
  });
}
