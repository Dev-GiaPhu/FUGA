import test from 'node:test';import assert from 'node:assert/strict';import {makeSheetFetch} from '../sheets.mjs';
test('Sheet errors identify phase without exposing key or provider body',async()=>{
 const id='fixture-sheet-1234567890';
 await assert.rejects(makeSheetFetch({FG_SHEET_ID:id,FG_SHEETS_SERVICE_EMAIL:'fixture@example.test',FG_SHEETS_PRIVATE_KEY:'SECRET-INVALID-KEY'})(),e=>e.sheetCode==='SHEET_KEY'&&!e.message.includes('SECRET'));
 await assert.rejects(makeSheetFetch({FG_SHEET_ID:id,FG_SHEETS_ACCESS_TOKEN:'secret'},async()=>{throw Error('sensitive detail')})(),e=>e.sheetCode==='SHEET_READ'&&!e.message.includes('sensitive'));
});
