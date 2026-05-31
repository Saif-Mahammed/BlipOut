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

export async function calculateConvenienceFee() {
  const config = await getPricingConfig();
  return config.convenienceFeeEnabled ? roundMoney(config.convenienceFeeAmount) : 0;
}

export async function previewPricing(distanceMeters) {
  const delivery = await calculateDeliveryFee(distanceMeters);
  const convenienceFee = await calculateConvenienceFee();
  return {
    ...delivery,
    convenienceFee,
    totalFees: roundMoney(delivery.finalDeliveryFee + convenienceFee),
  };
}

export async function calculateOrderTotals({ itemsTotal, distanceMeters, commissionRate = 0 }) {
  const delivery = await calculateDeliveryFee(distanceMeters);
  const convenienceFee = await calculateConvenienceFee();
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
