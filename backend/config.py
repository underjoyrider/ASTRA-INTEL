import os
from pathlib import Path
from dotenv import load_dotenv

_BASE_DIR = Path(__file__).resolve().parent
_ROOT_DIR = _BASE_DIR.parent

# Load .env from backend/ or project root if present
load_dotenv(_BASE_DIR / ".env")
load_dotenv(_ROOT_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        self.llm_provider: str = os.getenv("LLM_PROVIDER", "gemini").strip().lower()
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        self.openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
        self.max_log_bytes: int = int(os.getenv("MAX_LOG_BYTES", str(5 * 1024 * 1024)))
        raw_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
        self.cors_origins: list[str] = [o.strip() for o in raw_origins.split(",") if o.strip()]

    @property
    def active_model(self) -> str:
        if self.llm_provider == "openai":
            return self.openai_model
        return self.gemini_model

    @property
    def is_llm_configured(self) -> bool:
        if self.llm_provider == "openai":
            return bool(self.openai_api_key and not self.openai_api_key.startswith("your_"))
        return bool(self.gemini_api_key and not self.gemini_api_key.startswith("your_"))


def get_settings() -> Settings:
    return Settings()
