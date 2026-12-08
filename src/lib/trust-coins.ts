/**
 * Trust Coins pricing.
 *
 * USDT / USDC: ₦150 per coin (1 coin = 1 token), any amount.
 * BTC / ETH:   bulk only — minimum 10 units, ₦7,700 per unit.
 */

export type TrustCoinType = "USDT" | "USDC" | "BTC" | "ETH";

export const TRUST_COIN_TYPES: TrustCoinType[] = ["USDT", "USDC", "BTC", "ETH"];

/** Naira per coin for USDT/USDC (₦15,000 per 100). */
export const STABLE_COIN_PRICE_NAIRA = 150;

/** Naira per unit for BTC/ETH bulk purchases (₦77,000 per 10). */
export const MAJOR_COIN_PRICE_NAIRA = 7_700;

/** Minimum BTC/ETH order size in coin units. */
export const MAJOR_COIN_MIN_UNITS = 10;

/** Maximum single order, in Naira. */
export const TRUST_COIN_MAX_NAIRA = 5_000_000;

export function isTrustCoinType(value: unknown): value is TrustCoinType {
  return typeof value === "string" && (TRUST_COIN_TYPES as string[]).includes(value.toUpperCase());
}

export function normalizeCoinType(value: string): TrustCoinType {
  return value.toUpperCase() as TrustCoinType;
}

/**
 * Validates the requested amount for a coin type and returns the Naira price in kobo.
 * `amount` is in coin units: tokens for USDT/USDC, BTC/ETH units for BTC/ETH.
 */
export function priceTrustCoinOrder(coinType: TrustCoinType, amount: number): { amountKobo: number; naira: number } {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Enter a valid amount");
  }

  const isMajor = coinType === "BTC" || coinType === "ETH";
  if (isMajor) {
    if (amount < MAJOR_COIN_MIN_UNITS) {
      throw new Error(`Minimum order is ${MAJOR_COIN_MIN_UNITS} ${coinType} (bulk purchases only)`);
    }
  }

  const unitPrice = isMajor ? MAJOR_COIN_PRICE_NAIRA : STABLE_COIN_PRICE_NAIRA;
  const naira = Math.round(amount * unitPrice);
  if (naira <= 0 || naira > TRUST_COIN_MAX_NAIRA) {
    throw new Error(`Amount must be between ₦1 and ₦${TRUST_COIN_MAX_NAIRA.toLocaleString()}`);
  }

  return { amountKobo: naira * 100, naira };
}
