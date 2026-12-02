import {randomInt} from 'node:crypto';
// Classic 21, free practice only: no point entry, payout, betting, doubles or splits.
export const blackjackInfo={name:'Overclock 21',description:'Rút thẻ hoặc dừng để đấu với máy Dealer AI. Đến gần 21 nhất mà không vượt quá.',rule:'A tính 1 hoặc 11; J/Q/K tính 10. Máy rút đến ít nhất 17, dừng cả soft 17. Hai thẻ đầu đạt 21 là blackjack. Hòa khi bằng điểm.',art:'21',practice:true};
export function total(cards){let n=0,aces=0;for(const c of cards){const rank=c%13+1;if(rank===1)aces++;n+=Math.min(rank,10)}if(aces&&n+10<=21)n+=10;return n}
export function shuffledDeck(){const deck=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=randomInt(i+1);[deck[i],deck[j]]=[deck[j],deck[i]]}return deck;}
const natural=cards=>cards.length===2&&total(cards)===21;
function settle(b){const p=total(b.player),d=total(b.dealer);b.outcome=p>21?'bust':natural(b.player)&&natural(b.dealer)?'push':natural(b.player)?'blackjack':natural(b.dealer)?'lose':d>21||p>d?'win':p===d?'push':'lose';return b;}
export function deal21(deck=shuffledDeck()){const rest=[...deck],player=[rest.shift()],dealer=[rest.shift()];player.push(rest.shift());dealer.push(rest.shift());const b={player,dealer,deck:rest,outcome:null};if(natural(player)||natural(dealer))settle(b);return b;}
export function play21(board,index){if(board.outcome||![0,1].includes(index))return null;const b={...board,player:[...board.player],dealer:[...board.dealer],deck:[...board.deck]};if(index===0){b.player.push(b.deck.shift());if(total(b.player)>21)return settle(b);if(total(b.player)<21)return b;}while(total(b.dealer)<17)b.dealer.push(b.deck.shift());return settle(b);}
export function visible21(b,reveal=false){const show=reveal||!!b.outcome;return {player:b.player,dealer:show?b.dealer:[b.dealer[0],null],playerTotal:total(b.player),dealerTotal:show?total(b.dealer):total([b.dealer[0]]),outcome:b.outcome};}
