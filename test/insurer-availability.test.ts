// Insurers paused in the app (request of 26 November 2026: New India, Star Health and Tata AIG
// taken out "such that they can be brought back any time"; New India brought back on 1 December
// 2026, Tata AIG on 8 December 2026): one list, read everywhere; a paused insurer's quote is refused before anything is
// touched.
import { describe, expect, it } from 'vitest';
import {
  isInsurerNamePaused,
  isInsurerPaused,
  isPagePaused,
  isProductRemoved,
  PAUSED_INSURERS,
} from '../src/shared/insurers/availability';
import { INSURER_PORTALS } from '../src/shared/insurers/portals';
import { createQuoteService } from '../src/main/quotes/service';
import { createLogger } from '../src/main/logging/logger';

describe('paused insurers', () => {
  it('are Star Health and Royal Sundaram (9 December 2026), known insurers (New India and Tata AIG are back)', () => {
    expect([...PAUSED_INSURERS]).toEqual(['star-health', 'royal-sundaram']);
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
    expect(isInsurerNamePaused('Royal Sundaram')).toBe(true);
    expect(isInsurerNamePaused('Tata AIG')).toBe(false);
    expect(isInsurerNamePaused('United India')).toBe(false);
    expect(isInsurerNamePaused('ICICI Lombard')).toBe(false);
  });

  it('keep the Rural, Marine and Property pages removed (9 December 2026); the others shown', () => {
    expect(isPagePaused('rural')).toBe(true);
    expect(isPagePaused('marine')).toBe(true);
    expect(isPagePaused('properties')).toBe(true);
    expect(isPagePaused('clients')).toBe(false);
    expect(isPagePaused('travellers')).toBe(false);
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

  it("refuse New India's removed products and its health policies not offered (9 December 2026)", async () => {
    expect(isProductRemoved('nia-pa')).toBe(true);
    expect(isProductRemoved('nia-travel')).toBe(true);
    expect(isProductRemoved('nia-health')).toBe(false);
    expect(isProductRemoved('motor')).toBe(false);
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
      insurerId: 'new-india',
      policy: 'top-up-mediclaim',
      goodHealthConfirmed: true,
    });
    expect(result).toMatchObject({ outcome: 'refused' });
    expect(result.message).toContain('not offered');
    expect(touched).toEqual([]);
  });
});
