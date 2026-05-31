import { ZodError } from "zod";
import { AppError } from "../utils/app-error.js";

export function validate({ body, params, query }) {
  return async (req, res, next) => {
    try {
      if (body) {
        req.body = await body.parseAsync(req.body);
      }

      if (params) {
        req.params = await params.parseAsync(req.params);
      }

      if (query) {
        req.query = await query.parseAsync(req.query);
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(
          new AppError("Validation failed.", 422, "VALIDATION_ERROR", error.flatten())
        );
        return;
      }

      next(error);
    }
  };
}
