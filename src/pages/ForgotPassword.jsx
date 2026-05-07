import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Mail } from "lucide-react";
import { forgotPassword } from "@/lib/api";
import { AuthShell } from "@/components/brand/AuthShell";
import { useToast } from "@/components/toast-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROUTES } from "@/lib/app-config";

export default function ForgotPassword() {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsLoading(true);
    try {
      await forgotPassword(email);
      setIsSent(true);
      showToast({
        type: "success",
        message: "If this email is registered, you'll receive reset instructions.",
      });
    } catch {
      setIsSent(true);
      showToast({
        type: "success",
        message: "If this email is registered, you'll receive reset instructions.",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Password help"
      title="Reset your BlipOut password."
      description="Enter the email on your BlipOut account and we'll send a secure reset link."
      panelLabel="Account recovery"
      panelTitle="Get a fresh sign-in link."
      panelBody="Reset links expire after one hour and can be used only once."
      supportCards={[]}
    >
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-md rounded-[2rem] border border-[#1e1633]/8 bg-white p-6 shadow-[0_24px_60px_rgba(30,22,51,0.08)]"
      >
        <img
          src="/blipout-logo-mark.jpg"
          alt="BlipOut logo"
          className="mx-auto h-14 w-14 rounded-2xl object-cover"
        />
        <h2 className="mt-5 text-center text-2xl font-bold text-[#1e1633]">
          Forgot password?
        </h2>
        <p className="mt-2 text-center text-sm leading-6 text-[#6f7291]">
          We&apos;ll send reset instructions if the email exists.
        </p>
        <div className="mt-6 space-y-2">
          <Label htmlFor="forgot-email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6f7291]" />
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="pl-10"
              required
            />
          </div>
        </div>
        {isSent ? (
          <p className="mt-4 rounded-xl bg-[#f1eeff] px-4 py-3 text-sm leading-6 text-[#1e1633]">
            Check your inbox for reset instructions.
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={isLoading}
          className="mt-5 w-full rounded-2xl bg-[#6c5ce7] text-white hover:bg-[#5b4bd6]"
        >
          {isLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          {isLoading ? "Please wait..." : "Send Reset Link"}
        </Button>
        <Link
          to={ROUTES.LOGIN_CUSTOMER}
          className="mt-4 block text-center text-sm font-semibold text-[#6c5ce7]"
        >
          Back to sign in
        </Link>
      </form>
    </AuthShell>
  );
}
