import { Link } from "react-router-dom";
import { ShieldOff, Compass } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const Shell = ({ icon: Icon, title, text, children, testid }) => (
  <div data-testid={testid} className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#F7F8F7] shadow-card"><Icon className="h-6 w-6 text-[#22252A]" /></span>
    <h1 className="mt-6 text-2xl font-semibold tracking-tight text-[#22252A] sm:text-3xl">{title}</h1>
    <p className="mt-3 text-sm leading-6 text-[#6D7578]">{text}</p>
    <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
  </div>
);
const cta = "inline-flex h-11 items-center rounded-xl px-5 text-sm font-semibold transition-colors";

export const AdminUnavailable = () => {
  const { signOut } = useAuth();
  return (
    <Shell testid="admin-unavailable" icon={ShieldOff} title="Admin tools aren't in this app" text="The BlipOut app is for customers, shops and street carts. Internal admin, customer care and developer tools are only available on the secure operations portal.">
      <button data-testid="admin-signout" onClick={signOut} className={`${cta} bg-[#22252A] text-[#F7F8F7] hover:bg-slate-800`}>Sign out</button>
    </Shell>
  );
};

export const NotFound = () => (
  <Shell testid="not-found" icon={Compass} title="This page doesn't exist" text="The link may be old or mistyped. Let's get you back to your neighbourhood.">
    <Link to="/" data-testid="not-found-home" className={`${cta} bg-[#22252A] text-[#F7F8F7] hover:bg-slate-800`}>Go home</Link>
  </Shell>
);
