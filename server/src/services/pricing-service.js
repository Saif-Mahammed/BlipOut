import { AppError } from "../utils/app-error.js";
import {
  getConfigBoolean,
  getConfigNumber,
} from "./platform-config-service.js";

export const HARD_MAX_COVERAGE_KM = 10;

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

export async function getPricingConfig() {
  const configuredRadius = await getConfigNumber("coverage_radius_km", HARD_MAX_COVERAGE_KM);
  return {
    convenienceFeeEnabled: await getConfigBoolean("convenience_fee_enabled", true),
    convenienceFeeAmount: await getConfigNumber("convenience_fee_amount", 8),
    convenienceFeeLowAmount: await getConfigNumber("convenience_fee_low_amount", 2),
    convenienceFeeLowThreshold: await getConfigNumber("convenience_fee_low_threshold", 50),
    deliveryFeeEnabled: await getConfigBoolean("delivery_fee_enabled", true),
    deliveryUnitMeters: await getConfigNumber("delivery_unit_meters", 150),
    deliveryUnitPrice: await getConfigNumber("delivery_unit_price", 0.5),
    deliveryFeeCapEnabled: await getConfigBoolean("delivery_fee_cap_enabled", true),
    deliveryFeeCapAmount: await getConfigNumber("delivery_fee_cap_amount", 15),
    coverageRadiusKm: Math.min(configuredRadius, HARD_MAX_COVERAGE_KM),
    selfDeliveryEnabled: false,
  };
}

export async function validateDistance(distanceMeters) {
  const config = await getPricingConfig();
  const distance = Number(distanceMeters || 0);
  if (distance > config.coverageRadiusKm * 1000) {
    throw new AppError(
      `Delivery is only available within ${config.coverageRadiusKm} km.`,
      409,
      "DELIVERY_OUT_OF_COVERAGE",
    );
  }
  return distance;
}

export async function calculateDeliveryFee(distanceMeters) {
  const config = await getPricingConfig();
  const distance = await validateDistance(distanceMeters);
  if (!config.deliveryFeeEnabled) {
    return {
      distanceMeters: distance,
      rawDeliveryFee: 0,
      finalDeliveryFee: 0,
      deliveryUnits: 0,
      ...config,
    };
  }
  const deliveryUnits = Math.ceil(distance / config.deliveryUnitMeters);
  const rawDeliveryFee = roundMoney(deliveryUnits * config.deliveryUnitPrice);
  const finalDeliveryFee = config.deliveryFeeCapEnabled
    ? Math.min(rawDeliveryFee, config.deliveryFeeCapAmount)
    : rawDeliveryFee;
  return {
    distanceMeters: distance,
    deliveryUnits,
    rawDeliveryFee,
    finalDeliveryFee: roundMoney(finalDeliveryFee),
    ...config,
  };
}

export function convenienceFeeForSubtotal(subtotal, config) {
  if (!config.convenienceFeeEnabled) return 0;
  const normalizedSubtotal = Number(subtotal || 0);
  if (normalizedSubtotal <= 0) return 0;
  const amount = normalizedSubtotal <= Number(config.convenienceFeeLowThreshold)
    ? config.convenienceFeeLowAmount
    : config.convenienceFeeAmount;
  return roundMoney(amount);
}

export async function calculateConvenienceFee(subtotal = 0) {
  const config = await getPricingConfig();
  return convenienceFeeForSubtotal(subtotal, config);
}

export async function previewPricing(distanceMeters, itemsTotal = 0) {
  const delivery = await calculateDeliveryFee(distanceMeters);
  const convenienceFee = await calculateConvenienceFee(itemsTotal);
  return {
    ...delivery,
    convenienceFee,
    totalFees: roundMoney(delivery.finalDeliveryFee + convenienceFee),
  };
}

export async function calculateOrderTotals({ itemsTotal, distanceMeters, commissionRate = 0 }) {
  const delivery = await calculateDeliveryFee(distanceMeters);
  const convenienceFee = await calculateConvenienceFee(itemsTotal);
  const vendorCommission = roundMoney((Number(itemsTotal || 0) * Number(commissionRate || 0)) / 100);
  const vendorNet = roundMoney(Number(itemsTotal || 0) - vendorCommission);
  return {
    itemsTotal: roundMoney(itemsTotal),
    convenienceFee,
    delivery,
    vendorCommission,
    vendorNet,
    platformEarning: roundMoney(convenienceFee + vendorCommission),
    grandTotal: roundMoney(Number(itemsTotal || 0) + delivery.finalDeliveryFee + convenienceFee),
  };
}
