// The small, declarative rule language used by `reach` challenges.
// { measure: "eccentricity", op: "<=", value: 0.03 } — also accepts `param` in place of `measure`.
const OPS = {
  '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '==': (a, b) => a === b, '!=': (a, b) => a !== b, 'between': (a, b) => a >= b[0] && a <= b[1],
};
export function test(cond, ctx) {
  if (cond.all) return cond.all.every(c => test(c, ctx));
  if (cond.any) return cond.any.some(c => test(c, ctx));
  const v = cond.param ? ctx.params[cond.param] : ctx.measures[cond.measure]?.value;
  return v !== undefined && v !== null && OPS[cond.op](v, cond.value);
}
