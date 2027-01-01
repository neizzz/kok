import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canGoBackInHistory,
  jobDetailBackLabel,
  jobDetailBackTo,
} from '../../src/ui/components/jobDetailNav.ts';
import { nextSheetHistoryId, stateWithOpenedSheet } from '../../src/ui/components/sheetHistory.ts';

describe('피드 상세의 뒤로 목적지 (저장/버리기 후 자동 되돌아가기 포함)', () => {
  it('저장된 컨텐츠는 저장함으로, 그 외 상태는 컨텐츠 피드로 돌아간다', () => {
    assert.equal(jobDetailBackTo('completed'), '/saved');
    assert.equal(jobDetailBackTo('waiting_review'), '/');
    assert.equal(jobDetailBackTo('queued'), '/');
    assert.equal(jobDetailBackTo('running'), '/');
    assert.equal(jobDetailBackTo('discarded'), '/');
    assert.equal(jobDetailBackTo('failed'), '/');
    assert.equal(jobDetailBackTo(undefined), '/');
  });

  it('돌아가는 곳과 같은 의미를 담는 라벨을 쓴다', () => {
    assert.equal(jobDetailBackLabel('completed'), '저장함으로 돌아가기');
    assert.equal(jobDetailBackLabel('waiting_review'), '컨텐츠 피드로 돌아가기');
  });

  it('앱 안에서 들어온 상세는 히스토리 1 step 으로 이전 화면에 돌아간다', () => {
    assert.equal(canGoBackInHistory({ key: 'default', state: null }), false);
    assert.equal(canGoBackInHistory({ key: 'r4nd0m', state: null }), true);
  });

  it('바로 열린 링크(첫 항목)는 되돌아갈 항목이 없어 목록 경로로 대체한다', () => {
    assert.equal(canGoBackInHistory({ key: 'default', state: { from: 'saved' } }), false);
  });

  it('바텀시트가 히스토리를 점유 중이면 뒤로가기가 화면을 옮기지 못한다', () => {
    const state = stateWithOpenedSheet(null, nextSheetHistoryId());
    assert.equal(canGoBackInHistory({ key: 'r4nd0m', state }), false);
  });
});
