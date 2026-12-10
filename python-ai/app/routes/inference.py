import hmac
from fastapi import APIRouter, Depends, Header, HTTPException, status
from app.config import get_settings
from app.models.schemas import (
    GenerateRequest,
    GenerateResponse,
    HealthResponse,
    ModelsResponse,
)
from app.services.inference_service import ModelLoadError, inference_service

router = APIRouter()


def verify_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    expected = get_settings().python_ai_api_key.strip()
    if not expected:
        return
    if not x_api_key or not hmac.compare_digest(x_api_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key",
        )


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    models = inference_service.list_models()
    errors = inference_service.get_model_errors()
    loaded = sum(1 for m in models if m.available)
    return HealthResponse(
        status="ok" if loaded > 0 else "degraded",
        service="messenger-ai-python-service",
        models_loaded=loaded,
        model_errors=errors,
    )


@router.get("/api/models", response_model=ModelsResponse, dependencies=[Depends(verify_api_key)])
async def list_models() -> ModelsResponse:
    return ModelsResponse(models=inference_service.list_models())


@router.post("/api/generate", response_model=GenerateResponse, dependencies=[Depends(verify_api_key)])
async def generate(request: GenerateRequest) -> GenerateResponse:
    try:
        return await inference_service.generate(request)
    except ModelLoadError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
