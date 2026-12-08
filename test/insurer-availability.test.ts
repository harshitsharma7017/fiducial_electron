// Insurers paused in the app (request of 26 November 2026: New India, Star Health and Tata AIG
// taken out "such that they can be brought back any time"; New India brought back on 1 December
// 2026, Tata AIG on 8 December 2026): one list, read everywhere; a paused insurer's quote is refused before anything is
// touched.
import { describe, expect, it } from 'vitest';
import {
  isInsurerNamePaused,
  isInsurerPaused,
  isPagePaused,
  PAUSED_INSURERS,
} from '../src/shared/insurers/availability';
import { INSURER_PORTALS } from '../src/shared/insurers/portals';
import { createQuoteService } from '../src/main/quotes/service';
import { createLogger } from '../src/main/logging/logger';

describe('paused insurers', () => {
  it('are Star Health only, a known insurer (New India and Tata AIG are back)', () => {
    expect([...PAUSED_INSURERS]).toEqual(['star-health']);
    for (const id of PAUSED_INSURERS) {
      expect(INSURER_PORTALS.some((p) => p.id === id)).toBe(true);
    }
    expect(isInsurerPaused('united-india')).toBe(false);
    expect(isInsurerPaused('new-india')).toBe(false);
    expect(isInsurerPaused('tata-aig')).toBe(false);
  });

  it('are known by the names the screens show', () => {
    expect(isInsurerNamePaused('New India Assurance')).toBe(false);
    expect(isInsurerNamePaused('New India')).toBe(false);
    expect(isInsurerNamePaused('Star Health')).toBe(true);
    expect(isInsurerNamePaused('Tata AIG')).toBe(false);
    expect(isInsurerNamePaused('United India')).toBe(false);
    expect(isInsurerNamePaused('ICICI Lombard')).toBe(false);
  });

  it('bring back the pages quoted with New India only, with New India', () => {
    expect(isPagePaused('rural')).toBe(false);
    expect(isPagePaused('marine')).toBe(false);
    expect(isPagePaused('properties')).toBe(false);
    expect(isPagePaused('clients')).toBe(false);
    expect(isPagePaused('vehicles')).toBe(false);
  });

  it("refuse a paused insurer's quote before anything is read or touched", async () => {
    const touched: string[] = [];
    const service = createQuoteService({
      enabled: true,
      clients: {
        get: () => {
          touched.push('client');
          return Promise.reject(new Error('not read'));
        },
      } as never,
      windowsOf: () => {
        touched.push('windows');
        return [];
      },
      logger: createLogger([]),
    });
    const result = await service.run({
      product: 'nia-health',
      clientId: '00000000-0000-4000-8000-000000000000',
      insurerId: 'star-health',
      policy: 'arogya-sanjeevani',
      goodHealthConfirmed: true,
    });
    expect(result).toMatchObject({ outcome: 'refused' });
    expect(result.message).toContain('Star Health is paused');
    expect(touched).toEqual([]);
  });
});
