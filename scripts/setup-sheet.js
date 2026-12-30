#!/usr/bin/env node
'use strict';
// 구글 시트 초기 설정 (여러 번 실행해도 안전: 기존 데이터는 덮어쓰거나 지우지 않음)
//   - ISSUE_000 탭이 없으면 만들고, 1행이 비어 있을 때만 머리글을 씀
//   - 첫 행 고정 / 필터 / 헤더 색 / 줄바꿈 / 열 너비 / 제출일시 서식
// 사용: .env.local 에 값을 채운 뒤  npm run setup-sheet
const fs = require('fs');
const path = require('path');
const sheets = require('../lib/sheets');

// .env.local 을 직접 읽음 (값은 화면에 출력하지 않음)
for (const f of ['.env.local', '.env']) {
  const p = path.join(__dirname, '..', f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const HEADERS = ['제출일시 (한국시간)', '응답 고유 ID', '이름', '팀 이름 선택', '직접 제안한 팀 이름', '마음에 담은 페이지 번호', '마음에 담은 페이지 제목', '듣고 싶은 말', '매거진 버전', '팀 이름에 대한 의견', '기다려지는 팀'];
const WIDTHS = [150, 190, 110, 170, 150, 120, 260, 420, 120, 360, 420];
const rgb = (hex) => ({ red: parseInt(hex.slice(1, 3), 16) / 255, green: parseInt(hex.slice(3, 5), 16) / 255, blue: parseInt(hex.slice(5, 7), 16) / 255 });

(async () => {
  const cfg = sheets.getConfig();
  if (!cfg) { console.error('환경변수가 비어 있어요. GOOGLE_SHEET_ID / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY 를 .env.local 에 입력하세요.'); process.exit(1); }
  try {
    let meta = await sheets.api(cfg, '?fields=properties.title,sheets.properties');
    let tab = meta.sheets.find(s => s.properties.title === cfg.tab);
    if (!tab) {
      await sheets.api(cfg, ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: cfg.tab } } }] }) });
      meta = await sheets.api(cfg, '?fields=properties.title,sheets.properties');
      tab = meta.sheets.find(s => s.properties.title === cfg.tab);
      console.log(`✓ 탭 "${cfg.tab}" 을(를) 만들었어요.`);
    }
    const sid = tab.properties.sheetId;
    const first = await sheets.api(cfg, `/values/${encodeURIComponent(`'${cfg.tab}'!A1:K1`)}`);
    if (!first.values || !first.values[0] || first.values[0].every(c => !String(c).trim())) {
      await sheets.api(cfg, `/values/${encodeURIComponent(`'${cfg.tab}'!A1:K1`)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [HEADERS] }) });
      console.log('✓ 머리글을 입력했어요.');
    } else if (first.values[0].slice(9).every(c => !String(c).trim())) {
      // 예전(9열) 시트: 기존 머리글은 그대로 두고 새 J·K 열 머리글만 추가
      await sheets.api(cfg, `/values/${encodeURIComponent(`'${cfg.tab}'!J1:K1`)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [HEADERS.slice(9)] }) });
      console.log('✓ 새 열(J, K) 머리글을 추가했어요.');
    } else console.log('• 1행에 이미 내용이 있어 머리글은 건드리지 않았어요.');

    const range = (a, b, c, d) => ({ sheetId: sid, startRowIndex: a, endRowIndex: b, startColumnIndex: c, endColumnIndex: d });
    const requests = [
      { updateSheetProperties: { properties: { sheetId: sid, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
      { setBasicFilter: { filter: { range: { sheetId: sid, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: 11 } } } },
      { repeatCell: { range: range(0, 1, 0, 11), cell: { userEnteredFormat: { backgroundColor: rgb('#1D5B73'), horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE', textFormat: { bold: true, foregroundColor: rgb('#FFFFFF') } } }, fields: 'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)' } },
      { repeatCell: { range: range(1, 5000, 0, 11), cell: { userEnteredFormat: { wrapStrategy: 'WRAP', verticalAlignment: 'TOP' } }, fields: 'userEnteredFormat(wrapStrategy,verticalAlignment)' } },
      { repeatCell: { range: range(1, 5000, 0, 1), cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' }, horizontalAlignment: 'LEFT' } }, fields: 'userEnteredFormat(numberFormat,horizontalAlignment)' } },
      ...WIDTHS.map((w, i) => ({ updateDimensionProperties: { range: { sheetId: sid, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize: w }, fields: 'pixelSize' } })),
      { updateDimensionProperties: { range: { sheetId: sid, dimension: 'ROWS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 36 }, fields: 'pixelSize' } }
    ];
    await sheets.api(cfg, ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) });
    console.log('✓ 서식을 적용했어요 (첫 행 고정, 필터, 헤더 색, 줄바꿈, 열 너비).');
    console.log(`\n완료! 스프레드시트 "${meta.properties.title}" 에 연결되었어요. (시트 이름 확인: THE FLOW PROJECT 2027 | 팀원 의견)`);
  } catch (e) {
    const s = e.status;
    console.error('\n✗ 실패:', s === 403 ? '권한이 없어요. 시트를 서비스 계정 이메일에 "편집자"로 공유했는지 확인하세요.'
      : s === 404 ? '시트를 찾지 못했어요. GOOGLE_SHEET_ID 를 확인하세요.' : String(e.message));
    process.exit(1);
  }
})();
