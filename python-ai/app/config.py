from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    python_ai_host: str = "0.0.0.0"
    python_ai_port: int = 8000
    python_ai_api_key: str = ""
    nvidia_api_key: str = ""
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    default_custom_model: str = "custom-fast-responder"
    custom_endpoint_url: str = ""


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
