export const extremeDiagramSpecs = new Map();

function diagram(name, nodes, edges, { directed = false, alt } = {}) {
  extremeDiagramSpecs.set(name, { nodes, edges, directed });
  const connections = edges.map(([a, b, weight]) =>
    `${a}${directed ? ' → ' : '–'}${b}${weight === undefined ? '' : ` weight ${weight}`}`);
  return { image: `/figures/extreme/${name}.png`, alt: alt ?? `Edges: ${connections.join('; ')}.` };
}

function tree(name, slots) {
  const nodes = {};
  const edges = [];
  const descriptions = [];
  for (const [index, value] of slots.entries()) {
    if (value == null) continue;
    const level = Math.floor(Math.log2(index + 1));
    const position = index + 1 - 2 ** level;
    const spread = level === 1 ? 0.73 : 0.88;
    nodes[index] = [0.5 + spread * ((position + 0.5) / 2 ** level - 0.5), level, value];
    if (index > 0) edges.push([Math.floor((index - 1) / 2), index]);
    const left = slots[2 * index + 1];
    const right = slots[2 * index + 2];
    if (left != null && right != null) descriptions.push(`node ${value} has left child ${left} and right child ${right}`);
    else if (left != null) descriptions.push(`node ${value} has left child ${left}`);
    else if (right != null) descriptions.push(`node ${value} has right child ${right}`);
  }
  return diagram(name, nodes, edges, { alt: [`Root ${slots[0]}`, ...descriptions].join('; ') + '.' });
}

// A common seven-node reference tree and its one-level extension.
const bst = tree('bst', [57, 37, 82, 22, 47, 67, 97]);
const deepBst = tree('bst-deep', [57, 37, 82, 22, 47, 67, 97, 16]);
const treeSketch = tree('tree-sketch', ['T', 'L', 'R']);
const split32 = tree('split-32', [32, 16, 16, 8, 8, 8, 8]);
const split256 = tree('split-256', [256, 128, 128, 64, 64, 64, 64]);
const heap = tree('heap', [102, 79, 90, 38, 62, 71, 47]);
const square = { A: [0.12, 0], B: [0.88, 0], C: [0.12, 2], D: [0.88, 2] };
const weighted = diagram('weighted', { A: [0.12, 0], B: [0.43, 0], C: [0.88, 2], D: [0.12, 2] },
  [['A', 'B', 8], ['A', 'D', 2], ['B', 'D', 1], ['B', 'C', 2], ['D', 'C', 6]]);
const directedEdges = diagram('directed-weighted', square,
  [['A', 'B', 3], ['B', 'C', -7], ['C', 'A', 2], ['C', 'D', 4], ['D', 'B', 1]], { directed: true });
const directedSketch = diagram('directed-sketch', { P: [0.12, 0], Q: [0.5, 0], R: [0.88, 0] },
  [['P', 'Q'], ['Q', 'R']], { directed: true });
const undirected = diagram('undirected', square, [['A', 'B'], ['B', 'D'], ['D', 'C'], ['C', 'A']]);

function treeVariants(number, prompt, answer, distractors, explanation, figure, code) {
  return [
    prompt,
    tree(`q${number}-target`, answer),
    distractors.map((slots, index) => tree(`q${number}-d${index + 1}`, slots)),
    explanation,
    { figure, code },
  ];
}

function graphChoice(number, edges) {
  const labelsByPosition = {
    P: [0.13, 0], Q: [0.87, 0], R: [0.50, 1.5], S: [0.50, 2.9],
  };
  const labels = [...new Set(edges.flat())];
  const triangle = [[0.13, 0], [0.87, 0], [0.50, 1.5]];
  const nodes = Object.fromEntries(labels.map((label, index) => [label,
    labels.length === 3 ? triangle[index] : labelsByPosition[label]]));
  return diagram(`q57-${number}`, nodes, edges, { directed: true });
}

const context = (figure, code) => ({ figure, code });
const insertionCode = 'INSERT(n,k)\n  if n = NULL: return NEW(k)\n  if k < n.key: n.left = INSERT(n.left,k)\n  else: n.right = INSERT(n.right,k)\n  return n';

export const dataExtreme = [
  ['How many calls, including the initial call, are made when searching for 82?',
    '2', ['1', '3', '4', '5'], 'Compare at 57, recurse right to 82, and stop on equality. There are two calls.', context(bst)],
  ['Insert 14 and then 102. Count calls to INSERT, including calls on NULL, using the pseudocode.',
    '9', ['7', '8', '10', '11'], 'The paths are 57 → 37 → 22 → 16 → NULL and 57 → 82 → 97 → NULL. That is 5 + 4 calls.', context(deepBst, insertionCode)],
  ['Which statement replaces XXX?',
    'return FIND(n.left,target)', ['return FIND(n.right,target)', 'return FIND(n,target)', 'return NULL', 'return FIND(n.left,n.key)'],
    'A target smaller than the current key belongs in the left subtree.',
    context(bst, 'FIND(n,target)\n  if n = NULL: return NULL\n  if target = n.key: return n\n  if target < n.key: XXX\n  return FIND(n.right,target)')],
  ['What is the height of the illustrated tree, measured in edges?',
    '3', ['1', '2', '4', '5'], 'The longest path is 57 → 37 → 22 → 16, containing three edges.', context(deepBst)],
  ['Insert 11 into the illustrated BST. What is the new height?',
    '4', ['2', '3', '5', '1'], '11 follows four left links from 57, becoming the left child of 16. The longest path now has four edges.', context(deepBst)],
  ['Which keys are visited first and last in inorder?',
    '22 and 97', ['57 and 97', '22 and 57', '37 and 82', '97 and 22'], 'Inorder visits the left subtree, root, and right subtree. The extremes are the leftmost and rightmost keys.', context(bst)],
  ['Which statement replaces XXX?',
    'WALK(p.left)', ['WALK(p)', 'WALK(p.right)', 'WALK(NULL)', 'VISIT(p.left.key)'], 'Inorder must visit the entire left subtree before visiting the root.',
    context(bst, 'WALK(p)\n  if p = NULL: return\n  XXX\n  VISIT(p.key)\n  WALK(p.right)')],
  ['Which sequence is postorder?',
    '22, 47, 37, 67, 97, 82, 57', ['22, 37, 47, 57, 67, 82, 97', '57, 37, 22, 47, 82, 67, 97',
      '97, 67, 82, 47, 22, 37, 57', '67, 97, 82, 22, 47, 37, 57'], 'Finish the left subtree, then the right subtree, then visit 57.', context(bst)],
  ['Which link changes when deleting 67?',
    '82.left becomes NULL', ['82.right becomes NULL', '57.left becomes NULL', '67 becomes the root', '57.right becomes NULL'],
    '67 is a leaf and the left child of 82. Clear only 82’s left link.', context(bst)],
  treeVariants(10, 'Delete 32 from the BST. Which tree results?', [52, 17, 77],
    [[52, null, 77], [52, 77, 17], [17, null, 52, null, null, null, 77], [77, 52, null, 17]],
    '32 has one child, 17. Change the left link of 52 to point directly to 17.', tree('delete-single', [52, 32, 77, 17])),
  treeVariants(11, 'Delete 57 using its inorder successor. Which tree results?', [67, 37, 82, 22, 47, null, 97],
    [[97, 37, 82, 22, 47, 67], [67, 37, 82, 22, 47, 67, 97], [47, 37, 82, 22, null, 67, 97], [67, 37, 97, 22, 47, 82]],
    '67 is the minimum key of the right subtree. Move it to the root and remove it from the left link of 82.', bst),
  ['At node 22, which condition permits attaching key 19 as its left child?',
    'k < n.key AND n.left = NULL', ['k > n.key AND n.left = NULL', 'k < n.key AND n.left != NULL', 'k = n.key', 'k < n.key AND n.right != NULL'],
    '19 is smaller than 22 and the left link is empty.', context(bst)],
  ['Where is 71 inserted?',
    'Right child of 67', ['Left child of 67', 'Left child of 82', 'Right child of 97', 'Right child of 82'],
    '71 is greater than 57, less than 82, and greater than 67. The right link of 67 is empty.', context(bst)],
  ['Which existing nodes are visited when inserting 91?',
    '57, 82, 97', ['57, 37, 47', '82, 97, 57', '57, 82, 67', '57, 82'],
    '91 is greater than 57 and 82, then less than 97. It becomes the left child of 97.', context(bst)],
  ['Which update replaces XXX?',
    'p = p.right', ['p = p.left', 'p = root', 'return NULL', 'p = p.right.right'], 'When the target is larger, advance exactly one link to the right subtree.',
    context(bst, 'p = root\nwhile p != NULL\n  if target = p.key: return p\n  if target > p.key: XXX\n  else: p = p.left\nreturn NULL')],
  ['What is the maximum number of node-key comparisons in a successful search (one comparison per visited node)?',
    '4', ['2', '3', '5', '8'], 'Searching for the deepest leaf, 16, visits four nodes before equality.', context(deepBst)],
  ['Which nodes are visited searching for 97?',
    '57, 82, 97', ['57, 37, 97', '82, 97', '57, 82, 67, 97', '57, 97'],
    'Go right from 57 and right from 82, then stop when you find 97.', context(bst)],
  treeVariants(18, 'Which diagram is a valid BST?', [47, 27, 67, 17, 37, 57, 77],
    [[47, 27, 67, 17, 52, 57, 77], [47, 67, 27], [47, 27, 67, 37, 17], [47, 27, 67, 17, 37, 42, 77]],
    'Every left-subtree key must be below its ancestor, and every right-subtree key above it. Only one tree satisfies all ancestor bounds.', treeSketch),
  ['What are the inorder predecessor and successor of 57?',
    '47 and 67', ['37 and 82', '22 and 97', '67 and 47', '22 and 67'], 'Use the maximum in the left subtree and the minimum in the right subtree.', context(bst)],
  ['What is the depth of node 82?',
    '1', ['0', '2', '3', '4'], '82 is one edge away from the root.', context(bst)],
  ['Eight distinct keys must be stored in an AVL tree. The diagram shows available positions. What is the minimum height?',
    '3', ['1', '2', '4', '5'], 'Height two holds at most seven nodes. A perfect seven-node tree with one leaf added at depth three is an AVL tree of height three.',
    context(tree('avl-eight', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']))],
  ['The diagram shows a balanced tree and a chain. What is the asymptotic worst-case height of an AVL tree with n keys?',
    'Θ(log n)', ['Θ(n)', 'Θ(1)', 'Θ(n²)', 'Θ(√n)'], 'The minimum number of nodes an AVL tree needs grows exponentially with height, so its worst-case height is logarithmic.',
    context(diagram('avl-versus-chain', { 42:[0.28,0], 28:[0.15,1], 56:[0.41,1], 14:[0.06,2], 34:[0.21,2], 49:[0.35,2], 63:[0.50,2],
      11:[0.64,0], 16:[0.75,1], 19:[0.86,2], 23:[0.96,3] },
    [[42,28],[42,56],[28,14],[28,34],[56,49],[56,63],[11,16],[16,19],[19,23]]))],
  ['Which rotation restores balance?',
    'Right at 67', ['Left at 67', 'Right at 27', 'Left at 47', 'Right at 47'],
    '67 is left-heavy and its left child is also left-heavy. Rotate right at 67 to promote 47.', context(tree('avl-right', [67, 47, null, 27]))],
  treeVariants(24, 'Which tree results from rebalancing?', [47, 27, 67, 17, null, 57, 87],
    [[67, 47, 87, 27, 57, null, null, 17], [47, 27, 67, 17, 57, null, 87], [27, 17, 47, null, null, null, 67],
      [47, 27, 87, 17, null, 67, null, null, null, null, null, 57]],
    'Rotate right at 67. Promote 47 and transfer the middle subtree rooted at 57 to the left of 67.',
    tree('avl-transfer', [67, 47, 87, 27, 57, null, null, 17])),
  treeVariants(25, 'Insert 102 and rebalance at the lowest unbalanced node.', [57, 37, 92, null, null, 77, 102],
    [[57, 37, 77, null, null, null, 92, null, null, null, null, null, null, null, 102],
      [92, 57, 102, 37, 77], [57, 37, 102, null, null, 92, 77], [77, 57, 92, 37, null, null, 102]],
    '102 attaches to the right of 92. The lowest unbalanced node is 77, so rotate left there to promote 92.',
    tree('avl-insert', [57, 37, 77, null, null, null, 92])),
  ['Which rotations restore balance?',
    'Left at 27, then right at 67', ['Right at 67 only', 'Left at 67 only', 'Right at 27, then left at 67', 'Left at 27 only'],
    'The heavy path is left then right. Straighten it with a left rotation at 27, then rotate right at 67.',
    context(tree('avl-double', [67, 27, null, null, 47]))],
  treeVariants(27, 'Delete 72 and rebalance.', [37, 27, 57, 17, null, 47, 87],
    [[57, 37, 87, 27, 47, null, null, 17], [37, 27, 57, 17, 47, null, 87], [47, 37, 57, 27, null, null, 87],
      [37, 27, 87, 17, null, 57, null, null, null, null, null, 47]],
    'Deleting 72 makes 57 left-heavy by two. Rotate right at 57 and transfer 47 to its left.',
    tree('avl-delete', [57, 37, 87, 27, 47, 72, null, 17])),
  ['Using height(left) minus height(right), what is the balance factor of 57?',
    '−1', ['1', '2', '0', '−2'], 'The left subtree has height one and the right subtree has height two. The balance factor is 1 − 2 = −1.',
    context(tree('avl-factor', [57, 27, 77, null, 37, 67, 87, null, null, null, null, null, null, null, 97]))],
  ['Which key can be inserted without requiring a rotation?',
    '47', ['17', '22', '32', '29'], '47 fills the empty right side of 37. Each other candidate extends the subtree under 27 and leaves 37 too left-heavy.',
    context(tree('avl-no-rotation', [57, 37, 77, 27]))],
  treeVariants(30, 'Which tree is not AVL balanced?', [57, 37, 77, 27, null, null, null, 17],
    [[57, 37, 77, 27], [57, 37, 77], [57, 37, 77, null, 47, 67], [57, 37, 77, 27, 47, null, 87]],
    'The subtree rooted at 37 has a left child of height one and no right child. Its balance factor is two.', treeSketch),
  ['With pivot 26, which groups contain the keys smaller and larger than the pivot (excluding pivot)?',
    '12, 5 and 37, 43', ['37, 12 and 5, 43', '5, 43 and 37, 12', '12, 26 and 37, 43', '12, 37 and 5, 43'],
    '12 and 5 are below 26. 37 and 43 are above it. Exclude 26 itself.', context(undefined, 'A = [37, 12, 26, 5, 43]')],
  ['If the last key is always chosen as pivot, what is the worst-case runtime on this pattern of increasing arrays?',
    'Θ(n²)', ['Θ(n)', 'Θ(log n)', 'Θ(n log n)', 'Θ(n² log n)'], 'The largest key produces partitions of size n − 1 and 0. The linear costs form a quadratic sum.',
    context(undefined, 'A = [3, 8, 13, 21, 34, 55]')],
  ['PARTITION returns the final pivot index p. Which condition replaces XXX?',
    'first < last', ['first > last', 'first = last', 'first != first', 'first + 1 < last'],
    'Only a range with at least two entries needs partitioning. Empty or one-entry ranges are already done.',
    context(undefined, 'A = [11, 6, 15, 4]\n\nQUICKSORT(A,first,last)\n  if XXX\n    p = PARTITION(A,first,last)\n    QUICKSORT(A,first,p-1)\n    QUICKSORT(A,p+1,last)')],
  ['For a two-pointer partition that scans inward until pointers meet or cross, when does scanning stop?',
    'low ≥ high', ['low < high', 'low = 0', 'high = length(A)', 'low + 1 = high'],
    'Stop once the pointers meet or cross. Here 5 exceeds 4, so they have already crossed.',
    context(undefined, 'A = [9, 2, 12, 5, 19, 6, 3]\nlow = 5; high = 4')],
  ['The diagram shows equal-size Quicksort subproblems after partitioning. What is the best-case runtime?',
    'Θ(n log n)', ['Θ(n²)', 'Θ(n)', 'Θ(log n)', 'Θ(log² n)'], 'Balanced partitions give logarithmically many levels, with linear partition work per level.', context(split32)],
  ['Which sorted lists are merged in the final step? Split into equal halves first.',
    '4, 12, 18 and 6, 13, 27', ['18, 4, 12 and 27, 6, 13', '4, 6, 12 and 13, 18, 27', '4, 18, 27 and 6, 12, 13', '4, 12, 18 and 27, 13, 6'],
    'Sort each original half independently. The final merge combines [4, 12, 18] and [6, 13, 27].',
    context(undefined, 'A = [18, 4, 12, 27, 6, 13]')],
  ['How many more splitting levels are needed for 256 items than for 16 items?',
    '4', ['2', '3', '8', '16'], 'The splitting depths are log₂(256) = 8 and log₂(16) = 4, so the difference is four.', context(split256)],
  ['What is the standard runtime of Merge Sort for an input split as illustrated?',
    'Θ(n log n)', ['Θ(n²)', 'Θ(n)', 'Θ(1)', 'Θ(n² log n)'], 'Merge work is linear per level and the number of levels grows logarithmically.', context(split32)],
  ['Which block replaces XXX?',
    'SORT(A,first,m)\nSORT(A,m+1,last)\nMERGE(A,first,m,last)',
    ['MERGE(A,first,m,last)\nSORT(A,first,m)\nSORT(A,m+1,last)', 'SORT(A,first,last)\nMERGE(A,first,m,last)',
      'SORT(A,first,m)\nMERGE(A,first,m,last)', 'SORT(A,first,m-1)\nSORT(A,m+1,last)\nMERGE(A,first,m,last)'],
    'Sort both halves before merging. The left recursive range includes m and the right range starts at m + 1.',
    { code: 'A = [17, 3, 10, 6]\n\nSORT(A,first,last)\n  if first < last\n    m = FLOOR((first+last)/2)\n    XXX', codeChoices: true }],
  ['Which array results from swapping indices 0 and 3?',
    '[2, 9, 24, 17, 31]', ['[17, 2, 24, 9, 31]', '[2, 9, 24, 2, 31]', '[31, 9, 24, 2, 17]', '[24, 9, 17, 2, 31]'],
    'Index 0 holds 17 and index 3 holds 2. Exchange just those entries.', context(undefined, 'A = [17, 9, 24, 2, 31]')],
  treeVariants(41, 'Which complete tree is a max-heap?', [97, 52, 77],
    [[52, 97, 77], [77, 52, 97], [52, 77, 97], [77, 97, 52]], 'The root of this three-node max-heap must be the largest key, 97.', treeSketch),
  treeVariants(42, 'Which complete tree is a min-heap?', [19, 42, 31],
    [[42, 19, 31], [31, 42, 19], [42, 31, 19], [31, 19, 42]], 'The root of this three-node min-heap must be the smallest key, 19.', treeSketch),
  treeVariants(43, 'Insert 95 into the heap. Which tree results?', [102, 79, 95, 38, 62, 90],
    [[102, 79, 90, 38, 62, 95], [102, 95, 90, 38, 62, 79], [95, 79, 102, 38, 62, 90], [102, 79, 95, 38, 62, null, 90]],
    'Append 95 as the left child of 90, swap it with 90, and stop below 102.', tree('heap-insert', [102, 79, 90, 38, 62])),
  treeVariants(44, 'Remove the maximum. Which tree results?', [90, 79, 71, 38, 62, 47],
    [[47, 79, 90, 38, 62, 71], [79, 62, 90, 38, 47, 71], [90, 79, 47, 38, 62, 71], [90, 79, 71, 38, 47, 62]],
    'Move 47 to the root. Swap it down with 90, then with 71.', heap),
  treeVariants(45, 'Apply bottom-up max-heapify, choosing the larger child at each swap.', [92, 67, 77, 57, 42, 17, 27],
    [[92, 77, 67, 57, 42, 17, 27], [92, 67, 27, 57, 42, 17, 77], [77, 67, 92, 57, 42, 17, 27], [92, 67, 77, 57, 27, 17, 42]],
    'Sift down from indices 2, 1, and 0. The root swap promotes 92, then 27 swaps down again with 77.',
    undefined, 'A = [27, 42, 77, 57, 67, 17, 92]'),
  ['Which zero-based array represents the heap?',
    '[102, 79, 90, 38, 62, 71, 47]', ['[102, 90, 79, 38, 62, 71, 47]', '[38, 79, 62, 102, 71, 90, 47]',
      '[102, 79, 38, 62, 90, 71, 47]', '[102, 79, 90, 38, 62, 47, 71]'],
    'Read each level left to right, starting at the root.', context(heap)],
  ['What are the parent and child indices of key 79?',
    'Parent 0; children 3, 4', ['Parent 0; children 5, 6', 'Parent 1; children 4, 5', 'Parent 2; children 3, 4', 'Parent 0; children 2, 3'],
    '79 is at index 1. Its parent index is floor((1 − 1)/2) = 0, and its child indices are 2·1 + 1 and 2·1 + 2.', context(heap)],
  ['Count top-level PERCOLATE_DOWN calls in the shown algorithm for this array.',
    '12', ['8', '9', '13', '4'], 'For n = 9, there are four calls during construction and eight during extraction. Count only these top-level calls.',
    context(undefined, 'A = [12, 5, 9, 2, 14, 4, 8, 1, 7]\n\nfor i = FLOOR(n/2)-1 down to 0\n  PERCOLATE_DOWN(A,i,n)\nfor end = n-1 down to 1\n  SWAP(A[0],A[end])\n  PERCOLATE_DOWN(A,0,end)')],
  ['Which indices are the children of index 5, if present?',
    '11 and 12', ['10 and 11', '5 and 6', '12 and 13', '10 and 12'],
    'The zero-based formulas 2i + 1 and 2i + 2 give 11 and 12.', context(undefined, 'A = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]')],
  ['Which neighbor of B has the largest incident edge weight?',
    'A', ['C', 'D', 'B', 'Two neighbors tie for the largest edge weight'],
    'Edges from B to A, C, and D weigh 8, 2, and 1 respectively. The largest is the edge to A.', context(weighted)],
  ['Which path from A to C has minimum total weight?',
    'A, D, B, C', ['A, D, C', 'A, B, C', 'A, B, D, C', 'A, C'],
    'A → D → B → C costs 2 + 1 + 2 = 5. The other valid listed paths cost 8, 10, and 15.', context(weighted)],
  ['How many distinct simple negative-weight directed cycles exist (ignore starting-point rotations)?',
    '2', ['0', '1', '3', '4'], 'A → B → C → A and B → C → D → B each weigh −2. Any route combining them revisits a vertex, so it is not another simple cycle.', context(directedEdges)],
  ['What is the total weight of cycle A, B, C, A?',
    '−2', ['2', '−7', '0', '1'], 'Add just the edges of the stated cycle: 3 − 7 + 2 = −2.', context(directedEdges)],
  ['What is the terminating vertex of the outgoing edge from D?',
    'B', ['A', 'C', 'D', 'D has no outgoing edge'], 'The arrow leaving D points to B. The edge joining C and D enters D.', context(directedEdges)],
  ['Which statement is true?',
    'D has an outgoing edge to B', ['D has an outgoing edge to C', 'B has an outgoing edge to A',
      'A has an outgoing edge to C', 'C has an outgoing edge to B'], 'Follow the arrowheads. D points to B; the other statements reverse or invent edges.', context(directedEdges)],
  ['Which sequence is a directed cycle?',
    'B, C, D, B', ['B, D, C, B', 'A, B, C, D', 'A, C, D, A', 'A, B, D, A'],
    'B → C, C → D, and D → B are all present, and the sequence returns to its starting vertex.', context(directedEdges)],
  ['Which directed graph is acyclic?',
    graphChoice('target', [['P','Q'], ['Q','R'], ['P','R']]),
    [graphChoice('d1', [['P','Q'], ['Q','R'], ['R','P']]), graphChoice('d2', [['P','S'], ['S','R'], ['R','P']]),
      graphChoice('d3', [['P','Q'], ['Q','S'], ['S','P']]), graphChoice('d4', [['P','R'], ['R','Q'], ['Q','P']])],
    'In the acyclic graph all edges follow the ordering P, Q, R. Each other choice contains a directed triangle.', context(directedSketch)],
  ['Which matrix represents the undirected graph in vertex order A, B, C, D?',
    '⎡0 1 1 0⎤\n⎢1 0 0 1⎥\n⎢1 0 0 1⎥\n⎣0 1 1 0⎦',
    ['⎡0 1 0 1⎤\n⎢1 0 1 0⎥\n⎢0 1 0 1⎥\n⎣1 0 1 0⎦',
      '⎡0 1 1 0⎤\n⎢1 0 0 1⎥\n⎢1 0 0 0⎥\n⎣0 1 0 0⎦',
      '⎡1 0 0 1⎤\n⎢0 1 1 0⎥\n⎢0 1 1 0⎥\n⎣1 0 0 1⎦',
      '⎡0 1 1 0⎤\n⎢1 0 1 1⎥\n⎢1 1 0 1⎥\n⎣0 1 1 0⎦'],
    'Place a 1 wherever an edge connects two vertices. The four edges are A–B, A–C, B–D, and C–D.',
    { figure: undirected, codeChoices: true }],
  ['Which vertices are adjacent to C?',
    'A and D', ['A and B', 'B and D', 'A, B and D', 'D only'],
    'C is connected to A and D. There is no edge between B and C.', context(undirected)],
  ['For an undirected graph with V vertices and E edges, what is the asymptotic adjacency-list storage?',
    'Θ(V + E)', ['Θ(V²)', 'Θ(E²)', 'Θ(1)', 'Θ(E)'],
    'Each vertex contributes one list header and each undirected edge contributes two entries. For example the shown graph has 4 headers and 8 entries.', context(undirected)],
];
