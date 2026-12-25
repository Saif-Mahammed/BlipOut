import Onboarding from "@/components/Onboarding";
import { Link, useLocation } from "react-router-dom";
import BlipOutPromoBanner from "@/components/BlipOutPromoBanner";

export default function Footer() {
  const { pathname } = useLocation();
  const hidePromo = pathname === "/shop" || pathname === "/categories";
  return (
    <div className="pb-20 lg:pb-0">
      {!hidePromo && <BlipOutPromoBanner />}
      <footer className="mt-8">
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="block w-full bg-[#2E333A] py-3 text-center text-xs font-semibold text-[#F7F8F7] transition-colors hover:bg-[#3D4449]"
      >
        Back to top
      </button>
      <div className="bg-[#22252A] px-4 py-8 text-[#CFD6D4] sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-6 sm:grid-cols-3">
          <div>
            <p className="font-display text-base font-bold text-[#F7F8F7]">BlipOut</p>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#CFD6D4]/80">
              Your neighborhood shops, daily essentials, and live street carts in one simple app.
            </p>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="mb-2 font-semibold text-[#F7F8F7]">Shop &amp; Account</p>
            <Link to="/shop" className="block hover:text-[#E59500]">Home</Link>
            <Link to="/categories" className="block hover:text-[#E59500]">Shop &amp; Categories</Link>
            <Link to="/orders" className="block hover:text-[#E59500]">Your Orders</Link>
            <Link to="/account" className="block hover:text-[#E59500]">Your Account</Link>
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="mb-2 font-semibold text-[#F7F8F7]">Help &amp; Policies</p>
            <Onboarding />
            <Link to="/account/support" className="block hover:text-[#E59500]">Help &amp; Support</Link>
            <Link to="/privacy" className="block hover:text-[#E59500]">Privacy Policy</Link>
            <Link to="/terms" className="block hover:text-[#E59500]">Terms &amp; Conditions</Link>
            <Link to="/refunds" className="block hover:text-[#E59500]">Refund Policy</Link>
          </div>
        </div>
        <div className="mx-auto mt-6 max-w-7xl border-t border-[#F7F8F7]/10 pt-4 text-center text-[11px] text-[#CFD6D4]/70">
          © {new Date().getFullYear()} BlipOut
        </div>
      </div>
      </footer>
    </div>
  );
}
