import { useRef } from "react";
import { normalizeIndianMobileInput } from "./phone-utils";

export function PhoneInput({ value, onChange, autoFocus = false }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-[#464555]">
        Mobile number
      </span>
      <div className="flex overflow-hidden rounded-2xl border border-[#131b2e]/10 bg-white shadow-[0_10px_24px_rgba(30,22,51,0.04)] focus-within:border-[#4f46e5] focus-within:ring-4 focus-within:ring-[#4f46e5]/10">
        <span className="flex min-h-12 shrink-0 items-center border-r border-[#131b2e]/8 bg-[#f2f3ff] px-3 text-sm font-bold text-[#131b2e]">
          🇮🇳 +91
        </span>
        <input
          autoFocus={autoFocus}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          placeholder="98XXXXXXXX"
          value={value}
          onChange={(event) => onChange(normalizeIndianMobileInput(event.target.value))}
          className="min-h-12 w-full border-0 bg-white px-4 font-mono text-base font-semibold text-[#131b2e] outline-none"
          aria-label="Mobile number"
        />
      </div>
    </label>
  );
}

export function OtpInput({ value, onChange, disabled = false }) {
  const refs = useRef([]);
  const digits = Array.isArray(value) ? value : ["", "", "", "", "", ""];

  const setDigits = (nextDigits) => {
    onChange(nextDigits.map((digit) => String(digit || "").replace(/\D/g, "").slice(0, 1)));
  };

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="6 digit OTP">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          disabled={disabled}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={digit}
          onChange={(event) => {
            const nextDigit = event.target.value.replace(/\D/g, "").slice(-1);
            const nextDigits = [...digits];
            nextDigits[index] = nextDigit;
            setDigits(nextDigits);
            if (nextDigit && index < refs.current.length - 1) {
              refs.current[index + 1]?.focus();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !digits[index] && index > 0) {
              refs.current[index - 1]?.focus();
            }
          }}
          onPaste={(event) => {
            event.preventDefault();
            const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (!pasted) return;
            const nextDigits = ["", "", "", "", "", ""];
            pasted.split("").forEach((nextDigit, pasteIndex) => {
              nextDigits[pasteIndex] = nextDigit;
            });
            setDigits(nextDigits);
            refs.current[Math.min(pasted.length, 6) - 1]?.focus();
          }}
          className={`h-14 w-11 rounded-xl border-2 text-center text-xl font-bold outline-none transition ${
            digit
              ? "border-[#4f46e5] bg-[#f3f0ff] text-[#131b2e]"
              : "border-[#131b2e]/10 bg-white text-[#131b2e] focus:border-[#4f46e5]"
          } disabled:opacity-60`}
          aria-label={`OTP digit ${index + 1}`}
        />
      ))}
    </div>
  );
}
