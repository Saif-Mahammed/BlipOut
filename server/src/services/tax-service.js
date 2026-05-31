import { GST_MODES } from "../config/constants.js";

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

export function calculateProductTax({
  storeGstRegistered,
  unitPrice,
  quantity,
  gstRate,
  gstMode,
}) {
  const qty = Number(quantity);
  const price = Number(unitPrice);
  const rate = storeGstRegistered ? Number(gstRate || 0) : 0;
  const lineBase = roundMoney(price * qty);

  if (!storeGstRegistered || !rate || gstMode === GST_MODES.NONE) {
    return {
      taxableAmount: lineBase,
      taxAmount: 0,
      lineTotal: lineBase,
    };
  }

  if (gstMode === GST_MODES.INCLUDED) {
    const taxableAmount = roundMoney((lineBase * 100) / (100 + rate));
    return {
      taxableAmount,
      taxAmount: roundMoney(lineBase - taxableAmount),
      lineTotal: lineBase,
    };
  }

  const taxAmount = roundMoney((lineBase * rate) / 100);
  return {
    taxableAmount: lineBase,
    taxAmount,
    lineTotal: roundMoney(lineBase + taxAmount),
  };
}

export function calculateServiceTax({ amount, isEnabled, rate }) {
  const taxableAmount = roundMoney(amount);

  if (!isEnabled || !rate) {
    return {
      taxableAmount,
      taxAmount: 0,
      grossAmount: taxableAmount,
    };
  }

  const taxAmount = roundMoney((taxableAmount * Number(rate)) / 100);
  return {
    taxableAmount,
    taxAmount,
    grossAmount: roundMoney(taxableAmount + taxAmount),
  };
}
