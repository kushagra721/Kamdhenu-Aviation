/**
 * TDZ check for React hook dependency arrays.
 *
 * A `useMemo`/`useCallback`/`useEffect` deps array is EVALUATED DURING RENDER,
 * so listing a `const` that is declared further down the component body throws
 * "Cannot access 'x' before initialization" — a blank page at runtime that a
 * clean build says nothing about, and that the scope-check misses because the
 * identifier genuinely is defined, just later.
 */
const fs = require('fs'), path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = process.argv[2];
const HOOKS = new Set(['useMemo', 'useCallback', 'useEffect', 'useLayoutEffect']);
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.jsx?$/.test(e.name)) files.push(p);
  }
})(ROOT);

let problems = 0;
for (const file of files) {
  const code = fs.readFileSync(file, 'utf8');
  let ast;
  try { ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] }); } catch { continue; }

  traverse(ast, {
    CallExpression(p) {
      const callee = p.node.callee;
      if (!callee || callee.type !== 'Identifier' || !HOOKS.has(callee.name)) return;
      const deps = p.node.arguments[1];
      if (!deps || deps.type !== 'ArrayExpression') return;
      const hookLine = p.node.loc.start.line;

      for (const dep of deps.elements) {
        // Handles `x` and `x?.y` / `x.y`.
        let root = dep;
        while (root && (root.type === 'MemberExpression' || root.type === 'OptionalMemberExpression')) root = root.object;
        if (!root || root.type !== 'Identifier') continue;

        const binding = p.scope.getBinding(root.name);
        if (!binding || !binding.path.node.loc) continue;
        const kind = binding.path.parent && binding.path.parent.kind;
        if (kind !== 'const' && kind !== 'let') continue;      // var hoists; params fine
        const declLine = binding.path.node.loc.start.line;
        if (declLine > hookLine) {
          problems++;
          console.log(`TDZ  ${path.relative(ROOT, file)}  '${root.name}' used in deps at line ${hookLine} but declared at line ${declLine}`);
        }
      }
    },
  });
}
console.log(problems ? `\n${problems} TDZ hazard(s)` : `\nchecked ${files.length} files — no TDZ hazards in hook deps`);
process.exit(problems ? 1 : 0);
