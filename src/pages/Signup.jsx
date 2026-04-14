import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CircleCheckBig, Compass, Store, Truck } from "lucide-react";
import { useAuth, useHostedAuthActions } from "@/lib/auth";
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

const signupChoices = [
  {
    role: USER_ROLES.CUSTOMER,
    title: "Customer",
    subtitle: "Browse nearby stores, place local orders, and track deliveries.",
    icon: Compass,
    points: ["Saved stores", "Order tracking", "Wallet support when available"],
    cta: "Create customer account",
    loginRoute: ROUTES.LOGIN_CUSTOMER,
    loginLabel: "Already have a customer account?",
  },
  {
    role: USER_ROLES.STORE_OWNER,
    title: "Store owner",
    subtitle: "Manage your store, products, and local order flow.",
    icon: Store,
    points: ["Product management", "Store visibility", "Operational dashboard"],
    cta: "Create store owner account",
    loginRoute: ROUTES.LOGIN_STORE,
    loginLabel: "Already have store access?",
  },
  {
    role: USER_ROLES.LOCAL_MOBILITY_PROVIDER,
    title: "Delivery partner",
    subtitle: "Claim ready deliveries, track active trips, and finish handovers cleanly.",
    icon: Truck,
    points: ["Ready pickups", "Active deliveries", "Route-focused dashboard"],
    cta: "Create delivery partner account",
    loginRoute: ROUTES.LOGIN_PARTNER,
    loginLabel: "Already delivering with BlipOut?",
  },
];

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

export default function Signup() {
  const { isSignedIn } = useAuth();
  const { register } = useHostedAuthActions();
  const navigate = useNavigate();
  const [showSuccess, setShowSuccess] = useState(false);
  const [pendingRole, setPendingRole] = useState(null);
  const [roleLockError, setRoleLockError] = useState("");
  const [roleLockNotice, setRoleLockNotice] = useState("");
  const lockedRole = normalizeRole(localStorage.getItem(STORAGE_KEYS.ROLE_LOCK));

  useEffect(() => {
    if (!isSignedIn) {
      return;
    }

    const userRole = normalizeRole(
      localStorage.getItem(STORAGE_KEYS.USER_ROLE) || USER_ROLES.CUSTOMER
    );

    setShowSuccess(true);

    const timer = window.setTimeout(() => {
      navigate(getDashboardRoute(userRole));
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isSignedIn, navigate]);

  const handleCreateAccount = (role) => {
    if (lockedRole && lockedRole !== role) {
      setRoleLockError(
        `This demo account is already set up as a ${formatRoleLabel(lockedRole)}.`
      );
      return;
    }

    localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, role);
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, role);
    setPendingRole(role);
    setRoleLockError("");
    register();
  };

  const handleSwitchDemoRole = (role) => {
    localStorage.setItem(STORAGE_KEYS.ROLE_LOCK, role);
    localStorage.setItem(STORAGE_KEYS.USER_ROLE, role);
    setRoleLockError("");
    setRoleLockNotice(
      `This browser is now ready for the ${formatRoleLabel(role)} flow.`
    );
  };

  return (
    <AuthShell
      eyebrow="Create account"
      title="Pick your side and get in."
      description="Choose the account you need and continue. That’s it."
      panelLabel="BlipOut access"
      panelTitle="Choose the account that matches how you use BlipOut."
      panelBody="You only choose once here. We use that choice for your first dashboard route after sign up."
      supportCards={[]}
    >
      <AnimatePresence mode="wait">
        {showSuccess ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="rounded-[1.7rem] bg-[linear-gradient(135deg,#1e1633_0%,#2a2147_58%,#6c5ce7_100%)] px-6 py-7 text-[#f5f6fa]"
          >
            <Badge className="rounded-full bg-white/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.22em] text-[#f8f1ea]">
              Welcome
            </Badge>
            <h3 className="mt-4 text-2xl font-semibold tracking-[-0.04em]">
              Account created.
            </h3>
            <p className="mt-3 text-sm leading-7 text-white/78">
              Sending you into BlipOut now.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="choices"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="grid gap-4"
          >
            {roleLockError ? (
              <div className="rounded-[1.4rem] border border-[#6c5ce7]/20 bg-[#f3f0ff] px-5 py-4 text-sm text-[#6c5ce7]">
                <p>{roleLockError}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full"
                  onClick={() => handleSwitchDemoRole(USER_ROLES.STORE_OWNER)}
                >
                  Switch this browser to store owner
                </Button>
              </div>
            ) : null}
            {roleLockNotice ? (
              <div className="rounded-[1.4rem] border border-[#1e1633]/8 bg-white/78 px-5 py-4 text-sm text-[#6f7291]">
                {roleLockNotice}
              </div>
            ) : null}
            {signupChoices.map((choice) => {
              const Icon = choice.icon;
              const isPending = pendingRole === choice.role;

              return (
                <motion.div
                  key={choice.role}
                  whileHover={{ y: -3 }}
                  className="rounded-[1.8rem] border border-[#1e1633]/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(245,246,250,0.92))] p-6 shadow-[0_24px_52px_rgba(30,22,51,0.08)]"
                >
                  <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                    <div className="max-w-xl">
                      <div className="flex items-center gap-3">
                        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#ede9ff] text-[#6c5ce7]">
                          <Icon className="size-5" />
                        </div>
                        <h3 className="text-[2rem] font-semibold tracking-[-0.04em] text-[#1e1633]">
                          {choice.title}
                        </h3>
                      </div>

                      <p className="mt-4 text-base leading-8 text-[#6f7291]">
                        {choice.subtitle}
                      </p>

                      <div className="mt-5 flex flex-wrap gap-2">
                        {choice.points.map((point) => (
                          <div
                            key={point}
                            className="inline-flex items-center gap-2 rounded-full border border-[#1e1633]/8 bg-white/84 px-3 py-2 text-sm text-[#5d6389]"
                          >
                            <CircleCheckBig className="size-4 text-[#6c5ce7]" />
                            <span>{point}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="w-full xl:max-w-[18rem]">
                      <Button
                        size="lg"
                        className="w-full justify-between"
                        disabled={Boolean(pendingRole)}
                        onClick={() => handleCreateAccount(choice.role)}
                      >
                        {isPending ? "Opening sign up..." : choice.cta}
                        <ArrowRight className="size-4" />
                      </Button>
                      <Link
                        to={choice.loginRoute}
                        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#1e1633]"
                      >
                        {choice.loginLabel}
                        <ArrowRight className="size-4" />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
