const fs=require('fs');const src=fs.readFileSync(__dirname+"/../public/js/engine.js",'utf8');
const {Engine,SPELLS}=new Function(src+';return {Engine,SPELLS}')();const A=require('assert');
let seed=7;Engine.rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296};
const total=S=>S.used.reduce((a,b)=>a+b)+S.pile.length+S.secret.length+S.seats.reduce((a,p)=>a+p.hand.length+p.secrets.length,0);
const mk=(hands,o={})=>{const S=Engine.newGame(hands.map((_,i)=>({name:'P'+i,bot:1})),1);S.turn=0;hands.forEach((h,i)=>S.seats[i].hand=h.map(n=>({n,not:[]})));Object.assign(S,o);return S};
let S;
// targets
S=mk([[6,7,5,2,8],[1],[1],[1]]);Engine.cast(S,0,6);A.deepEqual(S.seats.map(p=>p.hp),[6,5,6,6]);
A.equal(Engine.cast(S,0,5),false);Engine.cast(S,0,7);A.deepEqual(S.seats.map(p=>p.hp),[6,5,6,5]);
Engine.cast(S,0,8);A.equal(S.seats[0].hp,6);A(Engine.endTurn(S,0));A.equal(S.seats[0].hand.length,5);A.equal(S.turn,1);A.equal(Engine.endTurn(S,1),false);
S=mk([[5,1],[1,1]]);Engine.cast(S,0,5);A.deepEqual(S.seats.map(p=>p.hp),[6,5]);
S=mk([[2,1],[1],[1]]);S.seats[0].hp=3;Engine.cast(S,0,2);A.deepEqual(S.seats.map(p=>p.hp),[4,5,5]);
S=mk([[3,1],[1],[1]]);S.seats[0].hp=5;Engine.cast(S,0,3);A.equal(S.seats[0].hp,6);
// fail
S=mk([[3,3],[1],[1]]);Engine.cast(S,0,6);A.equal(S.seats[0].hp,5);A.equal(S.turn,1);A(S.seats[0].hand[0].not.includes(6));
S=mk([[3,3],[1],[1]]);S.seats[0].hp=1;S.seats[1].secrets=[4];Engine.cast(S,0,1);A.deepEqual(S.res.gain,[0,2,1]);A.equal(S.res.w,-1);
// kill, stones
S=mk([[7,3],[1],[1]]);S.seats[2].hp=1;S.seats[0].secrets=[8];Engine.cast(S,0,7);A.deepEqual(S.res.gain,[4,1,0]);A.equal(S.phase,'roundEnd');
S=mk([[8],[1],[1]]);S.seats[1].secrets=[8];Engine.cast(S,0,8);A.deepEqual(S.res.gain,[3,0,0]);
// champion tiebreak: most gained this round
S=mk([[7,3],[1],[1]]);S.seats[2].hp=1;S.seats[0].score=5;S.seats[1].score=7;Engine.cast(S,0,7);A.deepEqual(S.res.champs,[0]);A.equal(S.phase,'gameEnd');
// view hides own hand
A(Engine.view(mk([[7,3],[1]]),0).seats[0].hand.every(s=>s.n===0));
// full bot games
for(const N of[2,3,4,5]){let g=300,turns=0,rounds=0,ok=0,c=0,wins=Array(N).fill(0);for(let k=0;k<g;k++){S=Engine.newGame(Array.from({length:N},(_,i)=>({name:'b'+i,bot:1})),1);let st=0;
while(S.phase!=='gameEnd'){A(++st<5000);A.equal(total(S),36);if(S.phase==='roundEnd'){Engine.next(S);continue}
const i=S.turn,v=Engine.view(S,i),n=Engine.think(v,k%2?(i?0:2):1);if(n){c++;A(Engine.cast(S,i,n));ok+=S.evs.at(-1).ok}else A(Engine.endTurn(S,i));A(JSON.stringify(Engine.view(S,0)).length<3000)}
rounds+=S.round;if(k%2)S.res.champs.forEach(j=>wins[j]++)}console.log(N,'players rounds/game',(rounds/g).toFixed(1),'casts/round',(c/rounds).toFixed(1),'hit',(ok/c).toFixed(2),'hard-vs-easy wins',wins.join())}
console.log('ENGINE OK');
