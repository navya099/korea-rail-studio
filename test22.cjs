// Exercise the production grade solver without a browser or map pack.
const assert = require("node:assert/strict");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const solve = eval(require("fs").readFileSync("geometry.js", "utf8") + "\nverticalProfile");
const flat = Array(201).fill(100);
const type = flat.map((_, i) => i > 40 && i < 160 ? 1 : 0);
const stops = flat.map((_, i) => Math.abs(i-70)<8);
const roof = flat.map((v,i) => v + type[i]*560);
assert.deepEqual(solve(roof,type,stops,true),solve(flat,type,stops,true));
assert.equal(solve(roof,type.map(()=>1),stops,true).datum,null);
assert.equal(solve(roof,type,stops,false).datum,0);
const deck = solve(flat,type.map(()=>2),stops,true);
assert(Math.abs(deck.datum-109.5)<1e-6);
assert(deck.pitch.every(p => p===0));
const result = solve(roof.map((v,i)=>v+(i>80?140:0)),type,stops,true);
assert(result.pitch.some(p=>p>10));
assert.equal(result.pitch.at(-1),0);
result.pitch.forEach((p,i)=>{
  assert(Math.abs(p)<=(stops[i]?1.5:25));
  assert(Math.abs(p-(result.pitch[i-1]||0))<0.80001);
});
console.log("Vertical alignment OK");
