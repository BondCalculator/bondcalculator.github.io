const test=require('node:test');
const assert=require('node:assert/strict');
const {encodeLineup,decodeLineup}=require('../share.js');
const people=new Set([100100,100200]),cards=new Set([11,12]);
const value='100100.1.11.12_100200.0.0.0_0.0.0.0_0.0.0.0_0.0.0.0_0.1.12.11_117';
test('小程序分享参数可往返，助战库存独立，锁定不随链接传递',()=>{
  const {board,budget}=decodeLineup(value,people,cards);
  assert.equal(board[0].extra,'12-1');
  assert.equal(board[5].normal,'12-1');
  board[0].locked=true;
  assert.equal(encodeLineup(board,budget),value);
});
test('拒绝重复、未知条目、非法冠位、空队伍和不完整的分享参数',()=>{
  for(const invalid of [
    value.replace('100200','100100'),value.replace('100100','100101'),
    value.replace('.11.12','.11.11'),value.replace('.11.12','.11.99'),
    value.replace('1.11.12','0.11.12'),value.replace('100100','0'),
    value.replace('_0.1.12','_100100.1.12'),value+'x',value.slice(2,40),
    '0.0.0.0_'.repeat(6)+'117',value.replace('_117','_9999999999999999999')
  ])assert.equal(decodeLineup(invalid,people,cards),undefined,invalid);
});
