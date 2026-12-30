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
  flow: 'FLOW, 우리 팀과 잘 어울려요',
  develop: 'FLOW를 조금 더 발전시켜 보고 싶어요',
  new: '새로운 이름을 제안하고 싶어요',
  explore: '다른 이름도 함께 찾아보고 싶어요',
  // 아래 두 개는 예전 화면에서 보낸 응답도 받기 위해 남겨 둠
  keep: '지금의 홍보팀이 좋아요',
  undecided: '조금 더 생각해 보고 싶어요'
};
module.exports = { PAGE_TITLES, VOTE_LABELS };
