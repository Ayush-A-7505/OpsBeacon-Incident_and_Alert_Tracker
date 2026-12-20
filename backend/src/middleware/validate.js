import { ApiError } from "../utils/ApiError.js";

// Generic middleware to validate req[source] against a Zod schema
export function validate(schema, source = "body") {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || source,
        message: issue.message,
      }));
      return next(
        new ApiError(400, "VALIDATION_ERROR", "Please check the highlighted fields.", details)
      );
    }

    if (source === "query") {
      req.validatedQuery = result.data;
    } else {
      req[source] = result.data;
    }

    return next();
  };
}
