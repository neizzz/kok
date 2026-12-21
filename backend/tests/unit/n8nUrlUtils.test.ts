import { describe, expect, it } from 'vitest';
import { normalizeN8nUrl } from '../../src/infrastructure/n8n/urlUtils.js';

describe('n8n URL normalization utilities', () => {
  it('normalizes relative webhook paths', () => {
    expect(
      normalizeN8nUrl('/webhook/blog-hitl', 'http://n8n:5678', 'http://localhost:5678'),
    ).toBe('http://n8n:5678/webhook/blog-hitl');
    expect(
      normalizeN8nUrl('webhook/blog-hitl', 'http://n8n:5678/', 'http://localhost:5678/'),
    ).toBe('http://n8n:5678/webhook/blog-hitl');
  });

  it('rewrites browser-facing Wait resumeUrl to internal n8n base URL', () => {
    expect(
      normalizeN8nUrl(
        'http://localhost:5678/webhook-waiting/42?token=abc',
        'http://n8n:5678',
        'http://localhost:5678',
      ),
    ).toBe('http://n8n:5678/webhook-waiting/42?token=abc');

    expect(
      normalizeN8nUrl(
        'http://127.0.0.1:5678/webhook-waiting/99',
        'http://n8n:5678',
        'http://localhost:5678',
      ),
    ).toBe('http://n8n:5678/webhook-waiting/99');

    expect(
      normalizeN8nUrl(
        'http://192.168.0.10:5678/webhook-waiting/55',
        'http://n8n:5678',
        'http://192.168.0.10:5678',
      ),
    ).toBe('http://n8n:5678/webhook-waiting/55');
  });

  it('preserves unrelated external hosts unchanged', () => {
    const ext = 'https://n8n.example.com/webhook-waiting/777';
    expect(normalizeN8nUrl(ext, 'http://n8n:5678', 'http://localhost:5678')).toBe(ext);
  });
});
