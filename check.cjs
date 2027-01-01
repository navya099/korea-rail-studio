const directions = require("./directions.json");
const fs = require("fs"),
  dataset = JSON.parse(
    require("zlib").gunzipSync(fs.readFileSync("network.gz")),
  );
eval(
  fs.readFileSync("engine.js", "utf8") +
    `
console.log(groups.size,houses.length)
for(let [a,b,l] of [['서울','수원','경부선'],['강남','잠실','서울지하철 2호선'],['대전','부산','경부고속선'],['익산','여수엑스포','전라선'],['서면','부산','부산 도시철도 1호선']]){
try{let r=route(groups.get(a+' · '+l),groups.get(b+' · '+l),lines.indexOf(l));console.log(a,b,r.len,r.buildings.length,r.list.map(x=>x.name).join(','))}catch(e){console.log(e.message)}}
`,
);
eval(
  fs.readFileSync("engine.js", "utf8") +
    `
let count=0
for(let l=0;l<lines.length;l++){
 const [a,b]=endpoints(l)
 let path=search({ids:[a],l,virtual:true},{ids:new Set([b]),l,virtual:true},l)
 if(path.reduce((d,e)=>d+e[3],0)>=100)count++
 else console.log('short',lines[l])
}
console.log(count,lines.length)
`,
);
