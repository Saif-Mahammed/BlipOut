import { expect, test } from "@jest/globals";
import { moderateMessageText } from "./moderation-service.js";

test("blocks OTP solicitation messages", () => {
  expect(moderateMessageText("Please send me your OTP right now")).toMatchObject({
    status: "blocked",
    category: "otp_solicitation",
  });
  expect(moderateMessageText("What is the 4 digit delivery code?")).toMatchObject({
    status: "blocked",
    category: "otp_solicitation",
  });
});

test("blocks phone numbers including spaced obfuscation and off-app apps", () => {
  expect(moderateMessageText("Call me on 9 8 7 6 5 4 3 2 1 0")).toMatchObject({
    status: "blocked",
    category: "off_app_contact",
  });
  expect(moderateMessageText("Message me on WhatsApp")).toMatchObject({
    status: "blocked",
    category: "off_app_contact",
  });
});

test("blocks off-app UPI and payment requests", () => {
  expect(moderateMessageText("Pay to myshop@okaxis instead")).toMatchObject({
    status: "blocked",
    category: "off_app_payment",
  });
});

test("allows normal order and dispute messages", () => {
  expect(moderateMessageText("One milk packet was damaged inside the bag.")).toEqual({
    status: "clear",
    category: null,
    note: null,
  });
  expect(moderateMessageText("Order arrived 10 minutes late, looks fine otherwise.")).toEqual({
    status: "clear",
    category: null,
    note: null,
  });
});
