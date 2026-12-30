import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DecisionInFlightRegistry } from '../../src/ui/state/decisionRegistry.ts';

describe('DecisionInFlightRegistry', () => {
  it('begins and ends in-flight decisions keyed by checkpoint', () => {
    const registry = new DecisionInFlightRegistry();
    registry.begin('job-1', 'cp-1', 1000);

    assert.equal(registry.isPending('cp-1', 1500), true);
    assert.deepEqual(registry.activeJobIds(1500), ['job-1']);

    registry.end('cp-1');

    assert.equal(registry.isPending('cp-1', 1500), false);
    assert.deepEqual(registry.activeJobIds(1500), []);
  });

  it('blocks duplicate submissions for the same checkpoint across remounts', () => {
    const registry = new DecisionInFlightRegistry();
    registry.begin('job-1', 'cp-1', 1000);

    assert.equal(registry.isPending('cp-1', 2000), true);
    registry.begin('job-1', 'cp-1', 2000);
    assert.deepEqual(registry.activeJobIds(2000), ['job-1']);
  });

  it('keeps distinct checkpoints of different jobs in flight together', () => {
    const registry = new DecisionInFlightRegistry();
    registry.begin('job-1', 'cp-1', 1000);
    registry.begin('job-2', 'cp-2', 1200);

    assert.deepEqual(registry.activeJobIds(1500), ['job-1', 'job-2']);
    registry.end('cp-1');
    assert.deepEqual(registry.activeJobIds(1500), ['job-2']);
  });

  it('prunes entries older than the safety window so locks cannot stick forever', () => {
    const registry = new DecisionInFlightRegistry();
    registry.begin('job-1', 'cp-1', 0);

    assert.equal(registry.isPending('cp-1', 29_000), true);
    assert.equal(registry.isPending('cp-1', 30_000), false);
    assert.deepEqual(registry.activeJobIds(30_000), []);
  });
});
