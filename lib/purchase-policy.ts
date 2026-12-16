export const SALE_VERSION = "final-sale-2026-12-16-v1";
export const SALE_NOTICE = "All sales are final and nonrefundable, except as required by law or under our posted exceptions.";
export const SALE_AGREEMENT = "I confirm my selection and understand that this purchase is nonrefundable, subject to those exceptions.";
export type PurchaseSummary = {
  item: string;
  cents: number;
  taxable: boolean;
  gift?: boolean;
};
