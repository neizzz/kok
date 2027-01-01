import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_SAVED_FILTER_KEY,
  isSavedFilterActive,
  isSavedFilterKey,
  savedFilterKeyFromSearchParams,
  savedFilterLabel,
  savedFilterNavLabel,
  savedFilterQueryStatus,
  savedFilterSearchParams,
} from '../../src/ui/components/savedStatusFilter.ts';

describe('저장함 상태 필터 (URL 단일 진실)', () => {
  it('파라미터 없으면 기본(저장됨), view=all 은 전체, status 는 그 상태', () => {
    assert.equal(savedFilterKeyFromSearchParams(new URLSearchParams('')), 'completed');
    assert.equal(savedFilterKeyFromSearchParams(new URLSearchParams('view=all')), 'all');
    assert.equal(
      savedFilterKeyFromSearchParams(new URLSearchParams('view=all&status=discarded')),
      'discarded',
    );
  });

  it('인박스·스와이프가 심는 view=all&status=… 딥링크를 그대로 읽는다', () => {
    assert.equal(
      savedFilterKeyFromSearchParams(new URLSearchParams('view=all&status=running')),
      'running',
    );
    assert.equal(savedFilterKeyFromSearchParams(new URLSearchParams('status=failed')), 'completed');
  });

  it('알 수 없는 status 는 전체로 안전하게 처리되고, 필터 값은 스스로 가린다', () => {
    assert.equal(
      savedFilterKeyFromSearchParams(new URLSearchParams('view=all&status=nope')),
      'all',
    );
    assert.equal(isSavedFilterKey('all'), true);
    assert.equal(isSavedFilterKey('completed'), true);
    assert.equal(isSavedFilterKey(''), false);
    assert.equal(isSavedFilterKey(undefined), false);
  });

  it('필터 교체는 무관한 파라미터를 유지하고, 기본값으로 돌아가면 파라미터를 지운다', () => {
    const base = new URLSearchParams('page=2&view=all&status=queued');

    const discarded = savedFilterSearchParams(base, 'discarded');
    assert.equal(discarded.get('page'), '2');
    assert.equal(discarded.get('view'), 'all');
    assert.equal(discarded.get('status'), 'discarded');

    const all = savedFilterSearchParams(base, 'all');
    assert.equal(all.get('view'), 'all');
    assert.equal(all.has('status'), false);

    const home = savedFilterSearchParams(base, DEFAULT_SAVED_FILTER_KEY);
    assert.equal(home.has('view'), false);
    assert.equal(home.has('status'), false);
    assert.equal(home.get('page'), '2');
  });

  it('고른 필터를 다시 읽어도 같은 값으로 왕복한다', () => {
    for (const key of ['completed', 'all', 'queued', 'failed'] as const) {
      const written = savedFilterSearchParams(new URLSearchParams(''), key);
      assert.equal(savedFilterKeyFromSearchParams(written), key);
    }
  });

  it('목록 쿼리는 전체만 빈 상태, 그 외에는 상태 그대로', () => {
    assert.equal(savedFilterQueryStatus('all'), '');
    assert.equal(savedFilterQueryStatus('waiting_review'), 'waiting_review');
  });

  it('하단 메뉴명은 항상 선택된 상태명 (기본은 저장됨)', () => {
    assert.equal(savedFilterNavLabel('completed'), '저장됨');
    assert.equal(savedFilterNavLabel('discarded'), '폐기됨');
    assert.equal(savedFilterNavLabel('all'), '전체');
    assert.equal(savedFilterLabel('waiting_review'), '검토 대기');
  });

  it('기본 여부 판정: 저장됨만 꺼진 상태, 그 외에는 필터가 걸린 상태', () => {
    assert.equal(isSavedFilterActive(DEFAULT_SAVED_FILTER_KEY), false);
    assert.equal(isSavedFilterActive('all'), true);
    assert.equal(isSavedFilterActive('discarded'), true);

    // 필터 메뉴에서 기본(저장됨)을 고르면 파라미터를 지우고 돌아간다
    assert.deepEqual(
      [...savedFilterSearchParams(new URLSearchParams('view=all&status=failed'), DEFAULT_SAVED_FILTER_KEY)],
      [],
    );
  });
});
