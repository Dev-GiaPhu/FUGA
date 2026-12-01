import test from 'node:test';
import assert from 'node:assert/strict';
import {snake,tickSnake,replaySnake,turnAllowed} from '../public/snake.mjs';
test('Snake replay xác minh nước đi và kết thúc, không nhận score client',()=>{
 const seed='12345678',s=snake(seed);assert.equal(turnAllowed(s,'left'),false);assert.throws(()=>tickSnake(s,'left'),/Hướng/);while(!s.done)tickSnake(s);const replay=replaySnake(seed,s.ticks,[]);assert.equal(replay.eaten,s.eaten);assert.deepEqual(replay.body,s.body);assert.throws(()=>replaySnake(seed,1,[]),/Chưa kết thúc/);assert.throws(()=>replaySnake(seed,s.ticks+1,[]),/kết thúc/);assert.throws(()=>replaySnake(seed,s.ticks,[{tick:1,direction:'left'}]),/Hướng/);
});
