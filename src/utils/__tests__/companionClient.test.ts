import { describe, expect, it, vi } from 'vitest';
import {
  fetchCompanionCritiquesWithStatus,
  normalizeCompanionBaseUrl,
  validateCompanionUrl
} from '../sync/companionClient';

describe('companionClient', () => {
  it('validates loopback URLs and rejects remote, userinfo, query, hash, and IPv6', () => {
    expect(validateCompanionUrl('http://127.0.0.1:4177')).toBeNull();
    expect(validateCompanionUrl('http://localhost:4177/')).toBeNull();
    expect(validateCompanionUrl('https://example.com')).not.toBeNull();
    expect(validateCompanionUrl('http://user:pass@127.0.0.1:4177')).not.toBeNull();
    expect(validateCompanionUrl('http://127.0.0.1:4177?foo=bar')).not.toBeNull();
    expect(validateCompanionUrl('http://127.0.0.1:4177#frag')).not.toBeNull();
    expect(validateCompanionUrl('http://[::1]:4177')).not.toBeNull();
  });

  it('normalizes trailing whitespace and slashes to origin', () => {
    expect(normalizeCompanionBaseUrl('  http://127.0.0.1:4177///  ')).toBe('http://127.0.0.1:4177');
  });

  it('returns HTTP status on 401/429 so callers can back off instead of hammering', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 }));

    const res = await fetchCompanionCritiquesWithStatus({
      enabled: true,
      baseUrl: 'http://127.0.0.1:4177 ',
      token: 'abc',
      includeProofImage: true,
      sessionOnly: true
    });

    expect(res.critiques).toBeNull();
    expect(res.status).toBe(429);
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:4177/api/critiques',
      expect.objectContaining({ credentials: 'omit', cache: 'no-store' })
    );
    fetchSpy.mockRestore();
  });

  it('sanitizes malformed critiques instead of crashing downstream rubric UI', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          critiques: [
            null,
            { id: 'bad-missing-critique', courseId: 'c1', exerciseId: 'e1' },
            {
              id: 'ok-1',
              courseId: 'c1',
              exerciseId: 'e1',
              critique: {
                feedbackMarkdown: 'Looks good',
                criteriaIds: 'not-an-array',
                mistakeIds: [123, 'm1'],
                suggestedRating: 'invalid-rating'
              }
            }
          ]
        }),
        { status: 200 }
      )
    );

    const res = await fetchCompanionCritiquesWithStatus({
      enabled: true,
      baseUrl: 'http://127.0.0.1:4177',
      token: 'abc',
      includeProofImage: true,
      sessionOnly: true
    });

    expect(res.critiques).toHaveLength(1);
    expect(res.critiques![0].critique.criteriaIds).toEqual([]);
    expect(res.critiques![0].critique.mistakeIds).toEqual(['m1']);
    expect(res.critiques![0].critique.suggestedRating).toBeUndefined();
    fetchSpy.mockRestore();
  });
});
