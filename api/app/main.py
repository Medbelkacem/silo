from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from .config import settings
from .routers import admin, auth, company, courier, dashboard, host, market, media, pickup, public, records, seller, storage

app = FastAPI(title="Silo API", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=[settings().web_origin], allow_credentials=True,
                   allow_methods=["GET", "POST", "DELETE"], allow_headers=["content-type"])


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    d = exc.detail if isinstance(exc.detail, dict) else {"code": "error", "message": str(exc.detail)}
    return JSONResponse(d, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    errs = [{"field": ".".join(str(x) for x in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
    return JSONResponse({"code": "invalid", "message": "Champs invalides", "details": errs}, status_code=422)


@app.get("/api/health")
def health():
    return {"ok": True}


for r in (auth.router, auth.orgs, admin.orgs, public.router, seller.router, host.router, company.router, courier.router, admin.router, dashboard.router, market.router, storage.router, records.router, media.router, pickup.router):
    app.include_router(r, prefix="/api")
