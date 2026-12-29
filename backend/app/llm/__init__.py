from functools import lru_cache

from app import config
from app.llm.base import LLMError, LLMProvider, Reply, ToolCall, Turn
from app.llm.fake import FakeLLM

__all__ = ["FakeLLM", "LLMError", "LLMProvider", "Reply", "ToolCall", "Turn", "get_llm"]


@lru_cache(maxsize=1)
def get_llm() -> LLMProvider:
    if config.LLM_PROVIDER == "fake":
        return FakeLLM()
    from app.llm.gemini import GeminiLLM

    return GeminiLLM(config.GEMINI_API_KEY, config.GEMINI_MODEL, config.GEMINI_FALLBACK_MODEL)
