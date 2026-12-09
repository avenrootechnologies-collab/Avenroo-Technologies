import { logRequestStep } from "../utils/logger.js";

export const notFound = (req, res, next) => {
  const error = new Error("Route not found.");
  res.status(404);
  logRequestStep(req, "warn", "route.not_found");
  next(error);
};

export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  const reportedStatus = error.status ?? error.statusCode ?? res.statusCode;
  const statusCode = Number.isInteger(reportedStatus) && reportedStatus >= 400 && reportedStatus < 600
    ? reportedStatus
    : error.name === "CastError" ? 400 : 500;
  const isProduction = process.env.NODE_ENV === "production";

  logRequestStep(req, statusCode >= 500 ? "error" : "warn", "request.error", {
    statusCode,
    error,
  });

  const message = isProduction
    ? statusCode === 404
      ? "Not found."
      : statusCode >= 500
        ? "Internal server error."
        : "Request failed."
    : error.message || "Internal server error.";

  res.status(statusCode).json({
    message,
    ...(!isProduction ? { stack: error.stack } : {}),
  });
};
