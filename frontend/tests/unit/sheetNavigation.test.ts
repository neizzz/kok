import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isTopSheet,
  nextSheetHistoryId,
  readSheetStack,
  stateWithClosedSheet,
  stateWithOpenedSheet,
} from '../../src/ui/components/sheetHistory.ts';
import { NAV_TABS, resolveActiveNavTab } from '../../src/ui/components/bottomNav.ts';

describe('BottomSheet 히스토리 스택 (뒤로가기 = 시트 닫기)', () => {
  it('시트를 열면 location.state 에 depth 1 개가 쌓이고 최상단으로 인식된다', () => {
    const id = nextSheetHistoryId();
    const state = stateWithOpenedSheet(null, id);

    assert.deepEqual(readSheetStack(state), [id]);
    assert.equal(isTopSheet(state, id), true);
  });

  it('뒤로가기는 가장 마지막에 열린 시트 하나만 내린다', () => {
    const first = nextSheetHistoryId();
    const second = nextSheetHistoryId();
    let state = stateWithOpenedSheet(null, first);
    state = stateWithOpenedSheet(state, second);

    assert.deepEqual(readSheetStack(state), [first, second]);
    assert.equal(isTopSheet(state, second), true);
    assert.equal(isTopSheet(state, first), false);

    // pop 은 스택 맨 끝만 제거하므로, 아래 시트는 살아 있어야 한다
    const popped = { uiSheetStack: readSheetStack(state).slice(0, -1) };
    assert.deepEqual(readSheetStack(popped), [first]);
    assert.equal(isTopSheet(popped, first), true);
  });

  it('위에 시트가 있을 때 아래 시트를 닫으면 위 시트의 depth 가 보존된다', () => {
    const below = nextSheetHistoryId();
    const above = nextSheetHistoryId();
    let state = stateWithOpenedSheet(null, below);
    state = stateWithOpenedSheet(state, above);

    state = stateWithClosedSheet(state, below);
    assert.deepEqual(readSheetStack(state), [above]);
    assert.equal(isTopSheet(state, above), true);
  });

  it('시트 항목이 모두 사라지면 스택 키 자체를 지운다', () => {
    const id = nextSheetHistoryId();
    const state = stateWithClosedSheet(stateWithOpenedSheet(null, id), id);
    assert.deepEqual(state, {});
  });

  it('라우터가 담당한 다른 state 값은 그대로 유지한다', () => {
    const id = nextSheetHistoryId();
    const state = stateWithOpenedSheet({ from: 'saved' }, id);
    assert.equal(state.from, 'saved');
    assert.deepEqual(readSheetStack(state), [id]);
  });

  it('없는 state / 다른 종류 state 도 안전하게 빈 스택으로 읽는다', () => {
    assert.deepEqual(readSheetStack(undefined), []);
    assert.deepEqual(readSheetStack('nope'), []);
    assert.deepEqual(readSheetStack({ uiSheetStack: ['1', 2] }), [2]);
  });
});

describe('하단 메뉴는 항상 한 개 선택 상태', () => {
  it('각 섹션 경로와 마지막 섹션이 메뉴 항목과 1:1 로 대응한다', () => {
    assert.deepEqual(
      NAV_TABS.map((tab) => tab.key),
      ['feed', 'saved', 'studio', 'settings'],
    );
    assert.equal(resolveActiveNavTab('/', null), 'feed');
    assert.equal(resolveActiveNavTab('/saved', null), 'saved');
    assert.equal(resolveActiveNavTab('/studio/holobox', null), 'studio');
    assert.equal(resolveActiveNavTab('/settings', null), 'settings');
  });

  it('메뉴와 무관한 depth 에서는 마지막으로 머물렀던 섹션 선택을 유지한다', () => {
    assert.equal(resolveActiveNavTab('/jobs/abc', 'saved'), 'saved');
    assert.equal(resolveActiveNavTab('/jobs/abc', 'studio'), 'studio');
    assert.equal(resolveActiveNavTab('/jobs/abc/child', 'feed'), 'feed');
  });

  it('기억 값이 없거나 잘못된 경우에도 반드시 유효한 항목이 선택된다', () => {
    assert.equal(resolveActiveNavTab('/jobs/abc', null), 'feed');
    assert.equal(resolveActiveNavTab('/unknown/route', 'ghost'), 'feed');
    const keys = new Set(NAV_TABS.map((tab) => tab.key));
    assert.equal(keys.has(resolveActiveNavTab('/jobs/abc', null)), true);
  });
});
