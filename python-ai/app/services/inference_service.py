import time
from typing import Optional
import httpx
from app.config import get_settings
from app.models.schemas import (
    GenerateRequest,
    GenerateResponse,
    ModelDescriptor,
    UsageStats,
)


class ModelLoadError(RuntimeError):
    pass


class InferenceService:
    def __init__(self) -> None:
        self._model_errors: dict[str, str] = {}
        self._registry: dict[str, ModelDescriptor] = {
            "custom-fast-responder": ModelDescriptor(
                id="custom-fast-responder",
                name="Custom Multilingual Fallback Responder",
                family="Custom Python",
                available=True,
            ),
            "nvidia-proxy-nemotron": ModelDescriptor(
                id="nvidia-proxy-nemotron",
                name="Python Proxy — NVIDIA Nemotron 3 Super",
                family="NVIDIA NIM Proxy",
                available=bool(get_settings().nvidia_api_key.strip()),
            ),
        }

    def list_models(self) -> list[ModelDescriptor]:
        settings = get_settings()
        self._registry["nvidia-proxy-nemotron"].available = bool(settings.nvidia_api_key.strip())
        return list(self._registry.values())

    def get_model_errors(self) -> dict[str, str]:
        return dict(self._model_errors)

    async def generate(self, request: GenerateRequest) -> GenerateResponse:
        started = time.perf_counter()
        if request.model_id not in self._registry:
            self._model_errors[request.model_id] = f"Unknown model '{request.model_id}'"
            raise ModelLoadError(f"Model '{request.model_id}' is not registered in Python AI service")

        if request.model_id == "nvidia-proxy-nemotron":
            content = await self._call_nvidia_proxy(request)
        else:
            content = self._generate_custom_response(request)

        latency_ms = int((time.perf_counter() - started) * 1000)
        prompt_tokens = sum(len(m.content.split()) for m in request.messages)
        completion_tokens = len(content.split())

        return GenerateResponse(
            content=content,
            model_id=request.model_id,
            latency_ms=latency_ms,
            usage=UsageStats(
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                total_tokens=prompt_tokens + completion_tokens,
            ),
        )

    async def _call_nvidia_proxy(self, request: GenerateRequest) -> str:
        settings = get_settings()
        api_key = settings.nvidia_api_key.strip()
        if not api_key:
            raise ModelLoadError("NVIDIA_API_KEY is not configured in python-ai service")

        endpoint = settings.custom_endpoint_url.strip() or f"{settings.nvidia_base_url.rstrip('/')}/chat/completions"
        payload = {
            "model": "nvidia/nemotron-3-super-120b-a12b",
            "messages": [m.model_dump() for m in request.messages],
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
        }

        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                endpoint,
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json=payload,
            )
            if resp.status_code >= 400:
                raise ModelLoadError(f"Upstream inference error ({resp.status_code})")
            data = resp.json()
            text: Optional[str] = data.get("choices", [{}])[0].get("message", {}).get("content")
            if not text or not text.strip():
                raise ModelLoadError("Upstream inference returned empty completion")
            return text.strip()

    def _generate_custom_response(self, request: GenerateRequest) -> str:
        last_user = next(
            (m.content for m in reversed(request.messages) if m.role == "user"),
            "",
        ).strip()
        lowered = last_user.lower()

        if any(w in lowered for w in ("maayong", "unsa", "ngano", "bai", "kaayo", "gyud", "palihug")):
            return (
                "Maayong adlaw! Nadawat na ang imong mensahe. "
                "Palihug hulata lang kadiyot samtang akong susihon ang mga detalye ug mobalik dayon ko nimo."
            )

        if any(w in lowered for w in ("kumusta", "magandang", "salamat", "pwede", "bakit", "paano", "po")):
            return (
                "Kamusta! Natanggap ko na ang mensahe mo. "
                "Salamat sa pag-message—babalikan kita agad pagkatapos kong i-check ang mga detalye."
            )

        return (
            "Thanks for your message! I received it and noted your context. "
            "I will follow up with the full details shortly."
        )


inference_service = InferenceService()
