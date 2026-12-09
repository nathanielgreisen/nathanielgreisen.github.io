import { QuestionScripture } from './QuestionScripture';
import { useReviewViews } from './study-activity';
import { choiceLetters, choiceOrder, relabelExplanation } from './quiz-order';

function QuestionFigure({ figure, lazy = false }) {
  return <img className="quiz-figure" src={figure.image} alt={figure.alt} loading={lazy ? 'lazy' : undefined} />;
}

export function QuestionContext({ course, question, lazy }) {
  return (
    <>
      {course.scriptureAttribution && <QuestionScripture question={question} attribution={course.scriptureAttribution} />}
      {question.figure && <QuestionFigure figure={question.figure} lazy={lazy} />}
      {question.code && <pre className="question-code" tabIndex={0}><code>{question.code}</code></pre>}
    </>
  );
}

export function QuizText({ text }) {
  // Draw each combining macron over its own glyph to keep adjacent negations distinct.
  return text.split(/([a-zA-Z]\u0304)/).map((part, index) => {
    if (index % 2 === 0) return part;
    const letter = part[0];
    return (
      <span key={index} className="boolean-negation">
        <span aria-hidden="true">{letter}</span>
        <span className="visually-hidden">{` not ${letter} `}</span>
      </span>
    );
  });
}

export function AnswerContent({ answer, code, lazy }) {
  if (typeof answer !== 'string') return <QuestionFigure figure={answer} lazy={lazy} />;
  if (code) return <code className="answer-code">{answer}</code>;
  return <span><QuizText text={answer} /></span>;
}

export function AnswerReview({ course, mode, questions, answers, guesses, orders, statistics }) {
  const list = useReviewViews(statistics, course, mode);
  return (
    <ol className="review" ref={list}>
      {questions.map(item => {
        const answer = answers[item.id];
        const order = choiceOrder(item, orders?.[item.id]);
        return (
          <li key={item.id} data-question={item.id}>
            <h3><QuizText text={item.prompt} /></h3>
            <QuestionContext course={course} question={item} lazy />
            <div className="review-answer">
              <p>{answer === item.correct ? 'Correct' : 'Your answer'} · {choiceLetters[order.indexOf(answer)]}{guesses[item.id] ? ' · Guessed' : ''}</p>
              <AnswerContent answer={item.choices[answer]} code={item.codeChoices} lazy />
            </div>
            {answer !== item.correct && (
              <div className="review-answer">
                <p>Correct answer · {choiceLetters[order.indexOf(item.correct)]}</p>
                <AnswerContent answer={item.choices[item.correct]} code={item.codeChoices} lazy />
              </div>
            )}
            {item.explanation && <p className="explanation"><QuizText text={relabelExplanation(item.explanation, order)} /></p>}
            <details className="review-options">
              <summary>All choices</summary>
              <ul>
                {order.map((number, position) => (
                  <li key={number}><span className="choice-letter">{choiceLetters[position]}.</span>{' '}
                    <AnswerContent answer={item.choices[number]} code={item.codeChoices} lazy />
                  </li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
