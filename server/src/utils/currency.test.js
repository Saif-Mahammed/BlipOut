import { expect, test } from "@jest/globals";
import { parseRupeesToPaise } from "./currency.js";

test("wallet top-up rupees convert to exact paise", () => {
  expect(parseRupeesToPaise(1)).toBe(100);
  expect(parseRupeesToPaise("1.5")).toBe(150);
  expect(parseRupeesToPaise("10.25")).toBe(1025);
  expect(parseRupeesToPaise("0.50")).toBe(50);
});

test("wallet top-up amount rejects fractional paise and invalid values", () => {
  expect(() => parseRupeesToPaise("1.005")).toThrow("up to two decimal places");
  expect(() => parseRupeesToPaise("abc")).toThrow("valid amount");
  expect(() => parseRupeesToPaise(0)).toThrow("valid amount");
});
