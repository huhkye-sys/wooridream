'use strict';
// 서버가 신뢰하는 페이지 목록. 클라이언트가 보낸 제목은 절대 사용하지 않고, 번호로만 이 목록에서 찾는다.
// ※ public/index.html 의 tocTitles 와 동일하게 유지할 것 (test/ 에서 일치 여부를 검사함).
const PAGE_TITLES = [
  'The FLOW Project',
  '왜 FLOW인가',
  '다음 모임이 기다려지는 팀',
  '한 사람을 헤아리는 팀',
  '이야기를 이어 주는 팀',
  '청지기 정신',
  '우리가 기억하고 싶은 세 가지',
  '우리의 첫걸음',
  '여러분의 이야기'
];
const VOTE_LABELS = {
  flow: 'FLOW 좋아요',
  keep: '지금의 홍보팀이 좋아요',
  new: '다른 이름을 제안하고 싶어요',
  undecided: '조금 더 생각해 보고 싶어요'
};
module.exports = { PAGE_TITLES, VOTE_LABELS };
