import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Building2, CircleCheckBig, Compass, Truck } from "lucide-react";
import { useAuth, useHostedAuthActions, useUser } from "@/lib/auth";
import { AuthShell } from "@/components/brand/AuthShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ROUTES,
  STORAGE_KEYS,
  USER_ROLES,
  getDashboardRoute,
  normalizeRole,
} from "@/lib/app-config";

const roleMeta = {
  [USER_ROLES.CUSTOMER]: {
    eyebrow: "Customer sign in",
    title: "Back to your nearby stores.",
    description: "One sign in, then straight into your customer dashboard.",
    panelLabel: "Customer access",
    panelTitle: "Sign in and continue where you left off.",
    panelBody: "Orders, saved stores, and delivery updates are waiting on the other side.",
    icon: Compass,
    bullets: ["Nearby stores", "Saved favorites", "Order tracking"],
    alternateRoute: ROUTES.LOGIN_STORE,
    alternateCta: "Need store owner access?",
    primaryCta: "Continue as customer",
  },
  [USER_ROLES.STORE_OWNER]: {
    eyebrow: "Store owner sign in",
    title: "Back to your store operations.",
    description: "Open the store dashboard without another setup screen.",
    panelLabel: "Store access",
    panelTitle: "Sign in and get back to work.",
    panelBody: "Products, visibility, and local orders stay behind one clean route.",
    icon: Building2,
    bullets: ["Products", "Visibility", "Orders"],
    alternateRoute: ROUTES.LOGIN_CUSTOMER,
    alternateCta: "Need customer access?",
    primaryCta: "Continue as store owner",
  },
  [USER_ROLES.LOCAL_MOBILITY_PROVIDER]: {
    eyebrow: "Delivery partner sign in",
    title: "Back to your delivery route.",
    description: "Claim ready deliveries, manage active drop-offs, and close handovers cleanly.",
    panelLabel: "Delivery access",
    panelTitle: "Sign in and open your partner dashboard.",
    panelBody: "Ready pickups, live deliveries, and completion updates stay in one lightweight screen.",
    icon: Truck,
    bullets: ["Ready pickups", "Active drop-offs", "Delivery completion"],
    alternateRoute: ROUTES.LOGIN_CUSTOMER,
    alternateCta: "Need customer access?",
    primaryCta: "Continue as delivery partner",
  },
};

function formatRoleLabel(role) {
  switch (normalizeRole(role)) {
    case USER_ROLES.STORE_OWNER:
      return "store owner";
    case USER_ROLES.LOCAL_MOBILITY_PROVIDER:
      return "delivery partner";
    case USER_ROLES.CUSTOMER:
    default:
      return "customer";
  }
}

export default function Login({ role: initialRole }) {
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { login } = useHostedAuthActions();
  const role = normalizeRole(initialRole) || USER_ROLES.CUSTOMER;
  const lockedRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.ROLE_LOCK));
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [roleLockNotice, setRoleLockNotice] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, role);
  }, [role]);

  useEffect(() => {
    if (!isSignedIn || !user) {
      return;
    }

    const userRole = normalizeRole(
      user?.publicMetadata?.role ||
        localStorage.getItem(STORAGE_KEYS.USER_ROLE) ||
        USER_ROLES.CUSTOMER
    );

    localStorage.setItem(STORAGE_KEYS.USER_ROLE, userRole);
    setIsRedirecting(true);

    const timer = window.setTimeout(() => {
      navigate(getDashboardRoute(userRole));
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isSignedIn, navigate, user]);

  const currentMeta = useMemo(() => roleMeta[role], [role]);
  const CurrentIcon = currentMeta.icon;

  const handleContinue = () => {
    const effectiveRole =
      lockedRole && lockedRole !== role ? lockedRole : role;
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, effectiveRole);
    setIsRedirecting(true);
    login();
  };

  const handleSwitchDemoRole = () => {
    localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, role);
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, role);
    setRoleLockNotice(
      `Demo access switched to the ${formatRoleLabel(role)} flow for this browser.`
    );
  };

  return (
    <AuthShell
      eyebrow={currentMeta.eyebrow}
      title={currentMeta.title}
      description={currentMeta.description}
      panelLabel={currentMeta.panelLabel}
      panelTitle={currentMeta.panelTitle}
      panelBody={currentMeta.panelBody}
      supportCards={[]}
    >
      {isRedirecting && isSignedIn ? (
        <div className="rounded-[1.7rem] bg-[#1f2b27] px-6 py-7 text-[#f8f1ea]">
          <Badge className="rounded-full bg-white/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.22em] text-[#f8f1ea]">
            Signed in
          </Badge>
          <h3 className="mt-4 text-2xl font-semibold tracking-[-0.04em]">
            Taking you in.
          </h3>
          <p className="mt-3 text-sm leading-7 text-[#ddd0c4]">
            Routing you to the correct dashboard now.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-[1.7rem] border border-[#171b1a]/8 bg-white/80 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-[#efe0d2] text-[#a5633f]">
                <CurrentIcon className="size-5" />
              </div>
              <div className="flex flex-wrap gap-2">
                {currentMeta.bullets.map((bullet) => (
                  <span
                    key={bullet}
                    className="inline-flex items-center gap-2 rounded-full border border-[#171b1a]/8 bg-[#fbf8f3] px-3 py-2 text-sm text-[#4c4f4d]"
                  >
                    <CircleCheckBig className="size-4 text-[#a5633f]" />
                    {bullet}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <Button
            size="lg"
            className="w-full justify-between"
            onClick={handleContinue}
          >
            {currentMeta.primaryCta}
            <ArrowRight className="size-4" />
          </Button>

          <div className="rounded-[1.6rem] border border-[#171b1a]/8 bg-white/68 px-5 py-4 text-sm text-[#5f625f]">
            {lockedRole && lockedRole !== role ? (
              <div className="space-y-3">
                <span className="block font-medium text-[#8f553b]">
                  This demo account is locked to the {formatRoleLabel(lockedRole)} flow.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleSwitchDemoRole}
                >
                  Switch this browser to {formatRoleLabel(role)}
                </Button>
                {roleLockNotice ? (
                  <p className="text-xs text-[#6b5a50]">{roleLockNotice}</p>
                ) : null}
              </div>
            ) : (
              <Link className="font-semibold text-[#171b1a]" to={currentMeta.alternateRoute}>
                {currentMeta.alternateCta}
              </Link>
            )}
          </div>

          <div className="rounded-[1.6rem] border border-[#171b1a]/8 bg-white/68 px-5 py-4 text-sm text-[#5f625f]">
            New to BlipOut?{" "}
            <Link className="font-semibold text-[#171b1a]" to={ROUTES.SIGNUP}>
              Create your account
            </Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
