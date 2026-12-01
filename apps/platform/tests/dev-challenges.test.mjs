import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeDevChallenge,challengeMove,devGames} from '../public/dev-challenges.mjs';
const bytes=createHash('sha256').update('test').digest();
const advance=(game,b,index,n)=>{const x=challengeMove(game,b,index,n);assert.ok(x);return x;};
test('five Dev challenges solve with deterministic skill, validate moves',()=>{
 assert.equal(Object.keys(devGames).length,5);
 let b=makeDevChallenge('overclock',bytes),n=0,x;for(const value of [4,7,10]){x=advance('overclock',b,b.values.indexOf(value),++n);b=x.board}assert.equal(x.done,true);assert.equal(x.reward,12);
 b=makeDevChallenge('reels',bytes);n=0;while(n<18){const i=b.positions.findIndex((p,j)=>p!==b.target[j]);if(i<0)break;const f=(b.target[i]-b.positions[i]+6)%6;x=advance('reels',b,2*i+Number(f<=3),++n);b=x.board}assert.equal(x.done,true);assert.equal(x.reward,12);
 b=makeDevChallenge('symbols',bytes);for(let i=0;i<3;i++){const counts=Array.from({length:6},(_,k)=>b.rounds[b.stage].filter(v=>v===k).length);x=advance('symbols',b,counts.indexOf(Math.max(...counts)),i+1);b=x.board}assert.equal(x.reward,12);
 b=makeDevChallenge('wheel',bytes);n=0;while(b.stage<3&&n<16){const delta=(b.targets[b.stage]-b.position+12)%12;x=advance('wheel',b,delta>=3?1:0,++n);b=x.board}assert.equal(x.done,true);assert.equal(x.reward,12);
 b=makeDevChallenge('packets',bytes);n=0;for(let stage=0;stage<3;stage++){const r=b.rounds[stage];let chosen;for(let a=0;a<6;a++)for(let c=a+1;c<6;c++)for(let d=c+1;d<6;d++){const cards=[r.cards[a],r.cards[c],r.cards[d]];if(new Set(cards.map(z=>z.type)).size===3&&cards.reduce((s,z)=>s+z.value,0)===r.target)chosen=[a,c,d]}assert.ok(chosen);for(const i of chosen){x=advance('packets',b,i,++n);b=x.board}}assert.equal(x.done,true);assert.equal(x.reward,12);
 for(const game of Object.keys(devGames))assert.equal(challengeMove(game,makeDevChallenge(game,bytes),999,1),null);
});
