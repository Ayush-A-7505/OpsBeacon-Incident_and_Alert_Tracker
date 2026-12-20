import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";

export function validateObjectId(req, _res, next) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(
      new ApiError(400, "INVALID_ID", `'${id}' is not a valid incident ID.`)
    );
  }
  return next();
}
