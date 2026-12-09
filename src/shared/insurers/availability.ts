// Insurers paused in the app (request of 26 November 2026: "remove New India, Star Health and Tata
// AIG from the product, such that they can be brought back any time"). A paused insurer is hidden
// everywhere the advisor works (Insurer portals, every quote list and menu, Compare quotes, its
// tab in a client's Additional details) and its runs are refused; nothing of it is deleted: its
// automation, saved sign-ins, client details and tests all stay as they are.
//
// To bring one back, take its id out of PAUSED_INSURERS. That is all. New India Assurance was
// brought back on 1 December 2026 ("bring back New India Assurance"), with its Rural, Marine and
// Property pages. Tata AIG was brought back on 8 December 2026, with its OTP sign-in filled.
// Royal Sundaram was taken out on 9 December 2026 ("remove royal sundaram"): its sign-in page,
// which opens in the normal browser, is kept to bring back.
//
// Rural, Marine and Property clients are quoted with New India only: their pages are paused with
// it (NEW_INDIA_PAGES) and come back with it.
//
// Removed pages (request of 9 December 2026: "remove property, rural and marine clients"): hidden
// from the navigation, the Overview and the page list, whatever New India's state. Nothing is
// deleted: the saved clients, their automation and tests stay. To bring a page back, take its id
// out of REMOVED_PAGES.
//
// Removed products (request of 9 December 2026: "for New India Assurance all motor quotes; in
// health only New India Mediclaim and Yuva Bharat; remove all others"): New India's Personal
// Accident (on a health client) and overseas travel (on a traveller) are hidden from the quote
// lists, and their runs refused; their automation and tests stay. New India's health policies
// offered are NIA_HEALTH_OFFERED (shared/insurers/nia-health.ts). To bring a product back, take
// its key out of REMOVED_PRODUCTS.
import { INSURER_PORTALS } from './portals';

export const PAUSED_INSURERS: readonly string[] = ['star-health', 'royal-sundaram'];

export function isInsurerPaused(insurerId: string): boolean {
  return PAUSED_INSURERS.includes(insurerId);
}

/** Other names the screens give an insurer ("New India" in headings). */
const ALSO_NAMED: Record<string, string[]> = { 'new-india': ['New India'] };

/** By the name a screen shows ("New India Assurance"), for lists that carry no id. */
export function isInsurerNamePaused(name: string): boolean {
  const n = name.trim().toLowerCase();
  return INSURER_PORTALS.some(
    (p) =>
      isInsurerPaused(p.id) &&
      [p.displayName, ...(ALSO_NAMED[p.id] ?? [])].some((x) => x.toLowerCase() === n),
  );
}

/** The client pages quoted with New India only: paused with it. */
export const NEW_INDIA_PAGES = ['rural', 'marine', 'properties'] as const;

/** Client pages taken out of the app (kept, with their records, to bring back any time). */
export const REMOVED_PAGES: readonly string[] = ['rural', 'marine', 'properties'];

export function isPagePaused(page: string): boolean {
  if (REMOVED_PAGES.includes(page)) return true;
  return (NEW_INDIA_PAGES as readonly string[]).includes(page) && isInsurerPaused('new-india');
}

/** Quote products taken out of the app (kept, with their automation, to bring back any time). */
export const REMOVED_PRODUCTS: readonly string[] = ['nia-pa', 'nia-travel'];

export function isProductRemoved(product: string): boolean {
  return REMOVED_PRODUCTS.includes(product);
}
