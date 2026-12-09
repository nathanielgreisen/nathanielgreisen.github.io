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

export function choiceOrder(question, savedOrder) {
  return restoreOrder(question.choices.map((_, index) => index), savedOrder);
}

export function orderedQuestions(course, savedOrder) {
  const questions = new Map(course.questions.map(question => [question.id, question]));
  return restoreOrder([...questions.keys()], savedOrder).map(id => questions.get(id));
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

export function shuffleChoices(questions, previousOrders) {
  return Object.fromEntries(questions.map(question => {
    const lastOrder = choiceOrder(question, previousOrders?.[question.id]);
    const lastCorrectPosition = lastOrder.indexOf(question.correct);
    const otherChoices = shuffle(lastOrder.filter(index => index !== question.correct));
    const otherPosition = Math.floor(Math.random() * otherChoices.length);
    const correctPosition = otherPosition < lastCorrectPosition ? otherPosition : otherPosition + 1;
    otherChoices.splice(correctPosition, 0, question.correct);
    return [question.id, otherChoices];
  }));
}

export function relabelExplanation(explanation, order) {
  return explanation.replace(/\[\[([A-Z])\]\]/g, (_, sourceLetter) => {
    return choiceLetters[order.indexOf(choiceLetters.indexOf(sourceLetter))] ?? sourceLetter;
  });
}
