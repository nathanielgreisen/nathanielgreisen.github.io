// Keep question IDs stable within a version. Increment the version when replacing a bank.
// The number after the choices is the zero-based index of the correct answer.
function course(code, title, version, entries) {
  return {
    code,
    title,
    version,
    slug: code.toLowerCase(),
    questions: entries.map(([id, prompt, choices, correct, explanation]) => ({ id, prompt, choices, correct, explanation })),
  };
}

export const courses = [
  course('ENGR2250', 'Discrete Structures', 1, [
    ['logic', 'When is the implication P → Q false?',
      ['P and Q are both true', 'P is true and Q is false', 'P is false and Q is true', 'P and Q are both false'], 1,
      'An implication fails only when its premise is true and its conclusion is false.'],
    ['sets', 'How many subsets does a four-element set have?',
      ['4', '8', '12', '16'], 3,
      'Each element can be included or excluded independently, giving 2⁴ = 16 subsets.'],
    ['quantifiers', 'What is the negation of “Every student submitted the assignment”?',
      ['At least one student did not submit the assignment', 'No student submitted the assignment', 'Every student submitted late', 'At least one student submitted the assignment'], 0,
      'Negating a universal statement produces an existential statement with the predicate negated.'],
    ['graphs', 'What is the sum of the vertex degrees of an undirected graph with seven edges?',
      ['7', '10', '14', '21'], 2,
      'Each edge contributes two to the total degree.'],
    ['combinations', 'How many ways can you choose two people from five if order is irrelevant?',
      ['5', '10', '15', '20'], 1,
      'There are 5 × 4 ordered selections, and each unordered pair appears twice.'],
    ['relations', 'Which properties define an equivalence relation?',
      ['Reflexive, antisymmetric, and transitive', 'Symmetric and transitive only', 'Reflexive and symmetric only', 'Reflexive, symmetric, and transitive'], 3,
      'An equivalence relation satisfies reflexivity, symmetry, and transitivity.'],
  ]),
  course('ENGR2270', 'Data Structures', 1, [
    ['stack', 'Which structure removes the most recently added item first?',
      ['Queue', 'Hash table', 'Stack', 'Min-heap'], 2,
      'A stack follows last in, first out (LIFO) order.'],
    ['binary-search', 'What is the worst-case running time of binary search in a sorted array?',
      ['O(log n)', 'O(1)', 'O(n)', 'O(n log n)'], 0,
      'Each comparison cuts the remaining search interval roughly in half.'],
    ['queue', 'What is the standard order for removing items from a queue?',
      ['Highest priority first', 'Smallest item first', 'Last in, first out', 'First in, first out'], 3,
      'A queue removes the oldest remaining item.'],
    ['tree', 'Which traversal visits a binary search tree’s keys in sorted order?',
      ['Preorder', 'Inorder', 'Postorder', 'Level order'], 1,
      'Inorder traversal visits the left subtree, then the node, then the right subtree.'],
    ['hashing', 'When do two keys collide in a hash table?',
      ['They have equal lengths', 'They were inserted consecutively', 'They map to the same bucket', 'They are stored in different buckets'], 2,
      'A collision occurs when distinct keys map to the same initial bucket.'],
    ['bfs', 'Which structure is normally used to track waiting vertices in breadth-first search?',
      ['Queue', 'Stack', 'Binary search tree', 'Min-heap'], 0,
      'The queue processes vertices in discovery order, exploring the graph one level at a time.'],
  ]),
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
