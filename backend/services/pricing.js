export const PRICING = {
    vipSurchargeVnd: 15_000,
    serviceFeeVnd: 5_000,   // per ticket
};

// All amounts are integers in VND. Never use floats for money.
export function priceBreakdown(basePriceVnd, seatTypes) {
    const count = seatTypes.length;
    const vipCount = seatTypes.filter((type) => type === 'vip').length;

    const tickets = basePriceVnd * count;
    const vipSurcharge = vipCount * PRICING.vipSurchargeVnd;
    const serviceFee = count * PRICING.serviceFeeVnd;

    return { tickets, vipSurcharge, serviceFee, total: tickets + vipSurcharge + serviceFee };
}