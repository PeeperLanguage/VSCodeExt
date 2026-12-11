import assert from 'node:assert/strict';
import tm from 'vscode-textmate';
import { readFile } from 'fs/promises';
import onig from 'vscode-oniguruma-wasm';

const wasm = await readFile('node_modules/vscode-oniguruma-wasm/release/onig.wasm');
await onig.loadWASM(wasm.buffer);

const registry = new tm.Registry({
  onigLib: Promise.resolve({ createOnigScanner: s => new onig.OnigScanner(s), createOnigString: s => new onig.OnigString(s) }),
  loadGrammar: async () => JSON.parse(await readFile('syntaxes/peeper.tmLanguage.json', 'utf8')),
});

const grammar = await registry.loadGrammar('source.peeper');
if (!grammar) throw new Error('grammar failed to load');
console.log('grammar loaded OK');

const type = 'entity.name.type.peeper';
const builtin = 'support.type.primitive.peeper';
const plain = 'source.peeper';
const delimiter = 'punctuation.delimiter.peeper';
const bracket = 'punctuation.bracket.peeper';
const operator = 'keyword.operator.peeper';
const cases = [
  ['a << b >> c ^ d | e & ~f', [['<<', operator], ['>>', operator], ['^', operator], ['|', operator], ['&', operator], ['~', operator]]],
  ['p.* = @x', [['.', delimiter], ['*', operator], ['@', operator]]],
  ['fn f(p: rawptr i32) -> rawptr cstr {}', [['rawptr', builtin], ['i32', builtin], ['cstr', builtin]]],
  ['Point::{ x = 1 }', [['Point', type], ['::', operator], ['{', bracket], ['=', operator]]],
  ['Box::<i32>::{ value = 1 }', [['Box', type], ['i32', builtin], ['<', operator], ['>', operator]]],
  // Without `::`, `<` compares: no type there.
  ['Box<i32>::{}', [['Box', plain]]],
  ['pkg::Point::{}', [['pkg', type], ['Point', type], ['::', operator]]],
  ['Pkg::Point::{}', [['Pkg', type], ['Point', type], ['::', operator]]],
  ['Outer::<i32>::Inner::<Point>::{}', [['Outer', type], ['i32', builtin], ['Inner', type], ['Point', type], ['::', operator]]],
  ['pkg :: Outer::<Box<i32>> :: Inner::<Point>::{}', [['pkg', type], ['Outer', type], ['Box', type], ['Inner', type], ['Point', type], ['::', operator]]],
  ['pkg::Box::<other::Box<i32>>::{}', [['pkg', type], ['Box', type], ['other', type], ['i32', builtin]]],
  ['Outer::{ child = Inner::{ x = 1 }, inferred = .{} }', [['Outer', type], ['Inner', type], ['child', 'source.peeper'], ['inferred', 'source.peeper']]],
  ['.{}', [['.', delimiter], ['{', bracket], ['}', bracket]]],
  ['point::{}', [['point', type]]],
  ['Point :: { x = 1 }', [['Point', type]]],
  // `.` before `{` reads a field: no literal type there.
  ['point.{ x = 1 }', [['point', plain]]],
  ['.Point{ x = 1 }', [['Point', 'source.peeper']]],
  ['.Box<i32>{ value = 1 }', [['Box', 'source.peeper']]],
  ['.pkg::Point{}', [['Point', 'source.peeper']]],
  ['.Point.{}', [['Point', 'source.peeper']]],
  ['Box::<Box<i32>>::{}', [['Box', type], ['i32', builtin]]],
  ['Outer::{ child = .{ x = 1 } }', [['Outer', type], ['child', 'source.peeper'], ['=', operator]]],
  ['Point { x = 1 }', [['Point', 'source.peeper']]],
  ['value.field', [['field', 'source.peeper']]],
  ['left < right > other', [['left', 'source.peeper'], ['right', 'source.peeper']]],
  ['// Point::{}', [['Point', 'comment.line.double-slash.peeper']]],
  ['"Point::{}"', [['Point', 'string.quoted.double.peeper']]],
  ['/* Box::<i32>::{} */', [['Box', 'comment.block.peeper']]],
  ['struct Point { x: i32 }', [['Point', type], ['struct', 'keyword.control.peeper'], ['i32', builtin]]],
  ['fn main() { call() }', [['main', 'entity.name.function.peeper'], ['call', 'entity.name.function.call.peeper']]],
  ['let count = maybe orelse 0;', [['let', 'keyword.control.peeper'], ['orelse', 'keyword.control.peeper'], ['maybe', 'source.peeper']]],
  ['Slot::Value::(none) => {}', [['Slot', type], ['Value', plain], ['none', 'constant.language.peeper'], ['=>', operator]]],
  ['Slot::Inner::(.{ radius, scale as factor }) => {}', [['Inner', plain], ['as', 'keyword.control.peeper'], ['radius', plain], ['factor', plain]]],
  ['Slot::Inner::(Shape::Circle::(r)) => {}', [['Slot', type], ['Inner', plain], ['Shape', type], ['Circle', plain], ['r', plain]]],
  ['let a = Maybe::<i32>::Some::(1);', [['Maybe', type], ['i32', builtin], ['Some', plain]]],
  ['let with = 1;', [['with', plain]]],
  ['let .{ first as head, .. } = pair;', [['let', 'keyword.control.peeper'], ['as', 'keyword.control.peeper'], ['head', 'source.peeper']]],
  ['if &shape is Shape::Circle { }', [['is', 'keyword.control.peeper'], ['Shape', type], ['&', operator]]],
  // Types where they are named: after `:` and `->`, and in an alias.
  ['fn f(p: Point) -> Line {}', [['p', plain], ['Point', type], ['Line', type], ['->', operator]]],
  ['let p: Point = q;', [['p', plain], ['Point', type], ['q', plain]]],
  ['let mut p: point = q;', [['p', plain], ['point', type]]],
  ['const Limit: Meters = 3;', [['Limit', plain], ['Meters', type]]],
  ['struct Line { start: Point, end: Point }', [['Line', type], ['start', plain], ['Point', type], ['end', plain]]],
  ['fn f(a: &Point, b: &mut Point) -> *Point {}', [['a', plain], ['Point', type], ['mut', 'keyword.control.peeper'], ['*', operator]]],
  ['fn f(a: [3]Point, b: [&]Point, c: [&mut]Point) {}', [['Point', type], ['3', 'constant.numeric.dec.peeper'], ['mut', 'keyword.control.peeper']]],
  ['fn f(p: geometry::Point) -> Pkg::Line {}', [['geometry', plain], ['Point', type], ['Pkg', type], ['Line', type], ['::', operator]]],
  ['fn f(x: i64) -> i32 {}', [['i64', builtin], ['i32', builtin]]],
  ['fn f(x: [3]i32, y: &bool) {}', [['i32', builtin], ['bool', builtin], ['3', 'constant.numeric.dec.peeper']]],
  ['fn f(values: range[i32]) -> range[u8] {}', [['range', type], ['i32', builtin], ['u8', builtin]]],
  // Type parameters and a function's constraints.
  ['fn f<T>(a: T, b: T) -> T where T: Shape {}', [['a', plain], ['T', type], ['where', 'keyword.control.peeper'], ['Shape', type]]],
  ['fn f() where T: Sized(8), N: math::Positive {}', [['T', type], ['Sized', 'entity.name.function.call.peeper'], ['8', 'constant.numeric.dec.peeper'], ['N', type], ['Positive', type]]],
  ['fn f(list: &[]T, at: *U) {}', [['&', operator], ['T', type], ['U', type]]],
  // A call, with the types it is given after `::`; without `::`, `<` and `>` compare.
  ['let a = Max::<f64>(1, 2.5);', [['Max', 'entity.name.function.call.peeper'], ['f64', builtin], ['<', operator]]],
  ['list::Sum::<u8, &mut [3]Point>();', [['Sum', 'entity.name.function.call.peeper'], ['u8', builtin], ['Point', type]]],
  // A method's type arguments follow `::` too; a struct pattern's rest is `...`.
  ['p.With::<f64>(2);', [['With', 'entity.name.function.call.peeper'], ['f64', builtin], ['<', operator]]],
  ['let .{ ..., z } = p;', [['...', operator], ['z', plain]]],
  ['if big < 10 && big > (2) {}', [['big', plain], ['10', 'constant.numeric.dec.peeper']]],
  ['let x = a < b == c > (d);', [['a', plain]]],
  ['f(a < b, c > (d));', [['a', plain], ['b', plain]]],
  ['Max<f64>(1);', [['Max', plain]]],
  ['Largest(1, 2)', [['Largest', 'entity.name.function.call.peeper']]],
  ['fn Point::Max<T, U>(a: T) {}', [['Max', 'entity.name.function.peeper'], ['T', type], ['U', type]]],
  ['fn apply(callback: fn(_: Point, x: i32)) {}', [['fn', 'keyword.control.peeper'], ['Point', type], ['i32', builtin], ['callback', plain]]],
  // A type's functions: the owner is a type; `self` takes no type.
  ['fn Point::Sum(&self) -> i32 {}', [['Point', type], ['::', operator], ['Sum', 'entity.name.function.peeper'], ['self', 'variable.language.self.peeper'], ['i32', builtin]]],
  ['fn Point::Shift(&mut self, by: i32) {}', [['mut', 'keyword.control.peeper'], ['self', 'variable.language.self.peeper'], ['by', plain], ['i32', builtin]]],
  ['fn Point::Grow(mut self) -> Point { return self; }', [['Grow', 'entity.name.function.peeper'], ['self', 'variable.language.self.peeper']]],
  ['fn Box<T>::get(&self) -> &T {}', [['Box', type], ['<', operator], ['T', type], ['::', operator], ['get', 'entity.name.function.peeper']]],
  ['fn Pair<A, B>::swapped<U>(self) {}', [['Pair', type], ['A', type], ['B', type], ['swapped', 'entity.name.function.peeper'], ['U', type]]],
  ['let b = Box::<u8>::new(255);', [['Box', type], ['u8', builtin], ['new', 'entity.name.function.call.peeper']]],
  ['return self.x + p.y;', [['self', 'variable.language.self.peeper'], ['x', plain]]],
  ['type Origin = Point;', [['type', 'keyword.control.peeper'], ['Origin', type], ['=', operator], ['Point', type]]],
  ['type Size = [3]i32;', [['Size', type], ['i32', builtin]]],
  ['struct point { x: i32 }', [['point', type]]],
  ['let a: [2]Point = [p, q];', [['Point', type], ['a', plain], ['p', plain]]],
  ['let a: [1]geometry::Point = [p];', [['geometry', plain], ['Point', type], ['p', plain]]],
  ['let [first, _, ...] = values;', [['first', plain], ['values', plain]]],
  // What only looks like a type.
  ['for v in 0..end:step {}', [['end', plain], ['step', plain]]],
  ['for v in 0..=end:step {}', [['end', plain], ['step', plain]]],
  ['for i, v in from..to:step {}', [['to', plain], ['step', plain]]],
  ['return (start..end:step);', [['step', plain]]],
  ['for v in 0..a + b:step {}', [['b', plain], ['step', plain]]],
  ['for v in 0..a+b:step {}', [['step', plain]]],
  ['for v in 0..p.size:step {}', [['size', plain], ['step', plain]]],
  ['for v in 0..n as i32:step {}', [['i32', builtin], ['step', plain]]],
  ['for v in 0..10:3 {}', [['3', 'constant.numeric.dec.peeper']]],
  ['let total = geometry::Side;', [['geometry', plain], ['Side', plain]]],
  ['if values[0] { }', [['values', plain]]],
  ['for i in 0..a[0] * count { }', [['count', plain]]],
  ['for i in 0..a[0]*count { }', [['count', plain]]],
  ['if a[0] & mask { }', [['mask', plain]]],
  ['x = a - b > c;', [['b', plain], ['c', plain]]],
  ['// let p: Point', [['Point', 'comment.line.double-slash.peeper']]],
  ['println("x: Point -> Line");', [['x: Point -> Line', 'string.quoted.double.peeper']]],
  ['let x = values[0] orelse { };', [['orelse', 'keyword.control.peeper']]],
  // After one `.`, a number is a tuple's part, plain as a field name.
  ['let y = t.0.1;', [['0', plain], ['1', plain]]],
  ['let r = 0..5;', [['5', 'constant.numeric.dec.peeper']]],
  ['let f = 1.5;', [['1.5', 'constant.numeric.dec.peeper']]],
  ['let (a, [b, _]) = (1, [2, 3]);', [['(', bracket], ['1', 'constant.numeric.dec.peeper']]],
];
for (const [line, checks] of cases) {
  const { tokens } = grammar.tokenizeLine(line, tm.INITIAL);
  for (const [text, scope] of checks) {
    const start = line.indexOf(text);
    assert.notEqual(start, -1, `missing test text: ${text}`);
    const token = tokens.find(t => t.startIndex <= start && t.endIndex >= start + text.length);
    assert.equal(token?.scopes.at(-1), scope, `${line}: ${text}`);
  }
}
console.log(`${cases.length} grammar regression cases passed`);

const text = process.argv[2]
  ? await readFile(process.argv[2], 'utf8')
  : 'Outer::{\n child = Box::<i32>::{\n value = 1\n },\n inferred = .{}\n}\nfn after() {}';
let ruleStack = tm.INITIAL;
const counts = {};
for (const line of text.split('\n')) {
  const r = grammar.tokenizeLine(line, ruleStack);
  ruleStack = r.ruleStack;
  for (const t of r.tokens) {
    const scope = t.scopes[t.scopes.length - 1];
    counts[scope] = (counts[scope] || 0) + 1;
  }
}
if (!process.argv[2]) {
  const rootStack = grammar.tokenizeLine('', tm.INITIAL).ruleStack;
  assert.equal(ruleStack.equals(rootStack), true, 'grammar state leaked after literal body');
  assert.equal(counts[type], 2, 'multiline body lost named literal types');
  assert.equal(counts['entity.name.function.peeper'], 1, 'declaration after literal body lost scope');
}
console.log('token scopes found:', Object.keys(counts).sort().join(', '));
