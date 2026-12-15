import { describe, expect, it } from 'vitest';
import {
  extractWebhookPaths,
  normalizeN8nUrl,
  sanitizeWorkflowPayload,
} from '../../src/infrastructure/n8n/urlUtils.js';

describe('n8n URL & workflow payload utilities', () => {
  it('normalizes relative webhook paths', () => {
    expect(
      normalizeN8nUrl('/webhook/blog-hitl', 'http://n8n:5678', 'http://localhost:5678'),
    ).toBe('http://n8n:5678/webhook/blog-hitl');
    expect(
      normalizeN8nUrl('webhook/blog-hitl', 'http://n8n:5678/', 'http://localhost:5678/'),
    ).toBe('http://n8n:5678/webhook/blog-hitl');
  });

  it('rewrites Docker Compose browser-facing Wait resumeUrl to internal n8n base URL', () => {
    expect(
      normalizeN8nUrl(
        'http://localhost:24300/webhook-waiting/42?token=abc',
        'http://n8n:5678',
        'http://localhost:24300',
      ),
    ).toBe('http://n8n:5678/webhook-waiting/42?token=abc');

    expect(
      normalizeN8nUrl(
        'http://127.0.0.1:24300/webhook-waiting/99',
        'http://n8n:5678',
        'http://localhost:24300',
      ),
    ).toBe('http://n8n:5678/webhook-waiting/99');

    expect(
      normalizeN8nUrl(
        'http://192.168.0.10:24300/webhook-waiting/55',
        'http://n8n:5678',
        'http://192.168.0.10:24300',
      ),
    ).toBe('http://n8n:5678/webhook-waiting/55');
  });

  it('preserves unrelated external hosts unchanged', () => {
    const ext = 'https://n8n.example.com/webhook-waiting/777';
    expect(normalizeN8nUrl(ext, 'http://n8n:5678', 'http://localhost:5678')).toBe(ext);
  });

  it('extracts webhook paths and sanitizes workflow payload', () => {
    const wf = {
      id: 'readonly-id',
      active: true,
      name: 'Demo',
      nodes: [
        { type: 'n8n-nodes-base.webhook', parameters: { path: '/content-test' } },
        { type: 'n8n-nodes-base.code', parameters: {} },
      ],
      connections: { A: {} },
    };

    expect(extractWebhookPaths(wf)).toEqual(['content-test']);
    const sanitized = sanitizeWorkflowPayload(wf, 'Cloned Demo');
    expect(sanitized.name).toBe('Cloned Demo');
    expect('id' in sanitized).toBe(false);
    expect('active' in sanitized).toBe(false);
  });
});
