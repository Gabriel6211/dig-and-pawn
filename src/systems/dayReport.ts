/**
 * The end-of-day report (E2): who came, what sold, and which items got looks
 * but no sale. Pure, tested in dayReport.test.ts. It lives only for the shop
 * day (not saved: reloading during a day ends it).
 */
import { REPORT_MIN_LOOKS } from '../data/balance';
import type { ItemInstance } from '../types/items';
import { CUSTOMER_TYPE_IDS, type CustomerType } from './customers';
import type { Haggle } from './haggle';
import type { Reaction } from './pricing';
import type { Visit } from './shop';

export interface ItemLooks {
  item: ItemInstance;
  looks: number;
  sold: boolean;
  reactions: Record<Reaction, number>;
}

export interface DayReport {
  visitors: Record<CustomerType, number>;
  /** Items sold, in the order they sold. */
  sales: { item: ItemInstance; price: number }[];
  earned: number;
  /** Looks per item, by uid. */
  looks: Record<string, ItemLooks>;
  /** E4: haggles that sold, and clients who stormed out. */
  haggles: { won: number; lost: number };
}

export function createDayReport(): DayReport {
  const visitors = Object.fromEntries(
    CUSTOMER_TYPE_IDS.map((type) => [type, 0]),
  ) as Record<CustomerType, number>;
  return {
    visitors,
    sales: [],
    earned: 0,
    looks: {},
    haggles: { won: 0, lost: 0 },
  };
}

/** Counts a customer walking in. */
export function recordVisitor(report: DayReport, type: CustomerType): void {
  report.visitors[type]++;
}

/** Counts a customer looking at a shelf (and buying, if they did). */
export function recordLook(report: DayReport, visit: Visit): void {
  const entry = (report.looks[visit.item.uid] ??= {
    item: visit.item,
    looks: 0,
    sold: false,
    reactions: { steal: 0, fair: 0, pricey: 0, tooPricey: 0 },
  });
  entry.looks++;
  entry.reactions[visit.reaction]++;
  if (visit.buys) {
    entry.sold = true;
    report.sales.push({ item: visit.item, price: visit.price });
    report.earned += visit.price;
  }
}

/**
 * Counts how a haggle ended (E4). A sale also goes in the sales list and
 * marks the item as sold. Call it after recordLook for the same visit.
 */
export function recordHaggle(report: DayReport, haggle: Haggle): void {
  if (haggle.status === 'angry') report.haggles.lost++;
  if (haggle.status !== 'sold' || haggle.price === null) return;
  report.haggles.won++;
  report.sales.push({ item: haggle.item, price: haggle.price });
  report.earned += haggle.price;
  const entry = report.looks[haggle.item.uid];
  if (entry) entry.sold = true;
}

export function totalVisitors(report: DayReport): number {
  return CUSTOMER_TYPE_IDS.reduce((sum, t) => sum + report.visitors[t], 0);
}

/**
 * Items that got at least REPORT_MIN_LOOKS looks and didn't sell, most looked
 * at first: the ones whose price probably needs a change.
 */
export function lookedButUnsold(report: DayReport): ItemLooks[] {
  return Object.values(report.looks)
    .filter((entry) => !entry.sold && entry.looks >= REPORT_MIN_LOOKS)
    .sort((a, b) => b.looks - a.looks);
}

/** The reaction an item got most often (the worse one on a tie). */
export function commonestReaction(entry: ItemLooks): Reaction {
  const order: Reaction[] = ['tooPricey', 'pricey', 'fair', 'steal'];
  return order.reduce((best, r) =>
    entry.reactions[r] > entry.reactions[best] ? r : best,
  );
}
