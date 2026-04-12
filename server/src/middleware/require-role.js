import { AppError } from "../utils/app-error.js";

export function requireRole(...roles) {
  return (req, res, next) => {
    const currentRole = req.auth?.profile?.default_role;

    if (!currentRole || !roles.includes(currentRole)) {
      next(new AppError("You do not have access to this resource.", 403, "FORBIDDEN"));
      return;
    }

    next();
  };
}
