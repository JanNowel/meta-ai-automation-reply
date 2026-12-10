from typing import Literal, Optional
from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(..., min_length=1, max_length=8000)


class GenerateRequest(BaseModel):
    model_id: str = Field(default="custom-fast-responder", min_length=1, max_length=200)
    messages: list[ChatMessage] = Field(..., min_length=1)
    temperature: float = Field(default=0.6, ge=0.0, le=2.0)
    max_tokens: int = Field(default=512, ge=16, le=4096)


class UsageStats(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class GenerateResponse(BaseModel):
    content: str
    model_id: str
    latency_ms: int
    usage: UsageStats


class ModelDescriptor(BaseModel):
    id: str
    name: str
    family: str
    available: bool
    error: Optional[str] = None


class ModelsResponse(BaseModel):
    models: list[ModelDescriptor]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    models_loaded: int
    model_errors: dict[str, str]
