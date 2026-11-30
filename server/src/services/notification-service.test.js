import { expect, test } from "@jest/globals";
import { orderLifecycleEvent } from "./notification-service.js";

test("order lifecycle maps acceptance, delivery OTP/order completion, and cancellation notifications", () => {
  expect(orderLifecycleEvent("confirmed")).toBe("ORDER_ACCEPTED");
  expect(orderLifecycleEvent("delivered")).toBe("ORDER_DELIVERED");
  expect(orderLifecycleEvent("cancelled")).toBe("ORDER_CANCELLED_REFUNDED");
  expect(orderLifecycleEvent("preparing")).toBe("order_preparing");
});
