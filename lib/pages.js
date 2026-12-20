'use strict';
// 서버가 신뢰하는 페이지 목록. 클라이언트가 보낸 제목은 절대 사용하지 않고, 번호로만 이 목록에서 찾는다.
// ※ public/index.html 의 tocTitles 와 동일하게 유지할 것 (test/ 에서 일치 여부를 검사함).
const PAGE_TITLES = [
  'THE FLOW PROJECT',
  '우리, 뭐부터 해볼까요?',
  '다음 모임이 기다려진다면?',
  '기도는?',
  '우리는 먼저 공동체입니다',
  '우리에게 맡겨진 것들',
  '포스터 한장 부탁드려요',
  '포스터 한 장이 어디까지 갈 수 있을까요?',
  '우리에게서 멈추지 않도록.',
  'FLOW 3 WAYS',
  '1년 뒤에서 온 편지',
  '함께하는 시간에도 쉼표가 필요하니까',
  '아직 완성되지 않은 이야기',
  '마지막 페이지는 여러분의 몫입니다'
];
const VOTE_LABELS = {
  flow: 'FLOW 좋아요',
  keep: '지금의 홍보팀이 좋아요',
  new: '다른 이름을 제안하고 싶어요',
  undecided: '조금 더 생각해 보고 싶어요'
};
module.exports = { PAGE_TITLES, VOTE_LABELS };
