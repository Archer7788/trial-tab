"use strict";
function notFound(_req,_res,next) {
  next(Object.assign(new Error("Route not found."),{status:404,code:"NOT_FOUND"}));
}

function errorResponse(error) {
  const validationError = ["ValidationError","CastError"].includes(error.name);
  const jsonError = error.type==="entity.parse.failed";
  const status = error.type==="entity.too.large" ? 413 :
    jsonError || validationError ? 400 : [400,403,404,409,503].includes(error.status) ? error.status : 500;
  const code = status === 400 ? "VALIDATION_ERROR" :
    status === 403 ? "FORBIDDEN" : status === 413 ? "BODY_TOO_LARGE" : status === 503 ? "SERVICE_UNAVAILABLE" :
    status === 404 ? "NOT_FOUND" : status === 409 ?
    (error.code === "OVERPAYMENT" ? "OVERPAYMENT" : "DUPLICATE") : "SERVER_ERROR";
  const message = status === 500 ? "Unexpected server error." : status === 413 ? "This upload exceeds the size limit." :
    jsonError ? "Send valid JSON within the request size limit." : validationError ? "One or more fields are invalid." : error.message;
  return {status, body:{success:false,error:{code,message}}};
}

function handleError(error,req,res,next) {
  if (res.headersSent) return next(error);
  const {status,body} = errorResponse(error);
  console.error(req.method,status,body.error.code);
  res.status(status).json(body);
}
module.exports = {notFound,handleError,errorResponse};
