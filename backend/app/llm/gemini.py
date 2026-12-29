"""Google Gemini with function calling, through the official SDK, with a fallback model on rate limits or outages."""
import logging
import time

from google import genai
from google.genai import errors, types

from app.llm.base import LLMError, Reply, ToolCall, Turn

log = logging.getLogger("mawid.llm")
TIMEOUT_MS = 20_000


class GeminiLLM:
    name = "gemini"

    def __init__(self, api_key: str, model: str, fallback_model: str = "") -> None:
        if not api_key:
            raise LLMError("config", "GEMINI_API_KEY is not set")
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=TIMEOUT_MS))
        self._models = [m for m in (model, fallback_model) if m]
        self._cooldown_until: dict[str, float] = {}

    @staticmethod
    def _contents(turns: list[Turn]) -> list[types.Content]:
        contents = []
        for turn in turns:
            if turn.role == "tools":
                parts = [types.Part(function_response=types.FunctionResponse(id=c.id, name=c.name, response=r)) for c, r in turn.results]
                contents.append(types.Content(role="user", parts=parts))
            elif turn.reply is not None and turn.reply.raw is not None:
                contents.append(turn.reply.raw)
            else:
                contents.append(types.Content(role="user" if turn.role == "user" else "model", parts=[types.Part(text=turn.text)]))
        return contents

    def _wrap(self, model: str, exc: Exception) -> LLMError:
        if isinstance(exc, errors.APIError) and exc.code == 429:
            cooldown = 600 if "PerDay" in str(exc) else 30  # a daily quota resets slowly, a per-minute one quickly
            self._cooldown_until[model] = time.time() + cooldown
            log.warning("rate limited model=%s cooldown_s=%d", model, cooldown)
            return LLMError("rate_limit", "The AI model is rate-limited right now.")
        log.warning("llm failure model=%s error=%s code=%s", model, type(exc).__name__, getattr(exc, "code", None))
        return LLMError("unavailable", f"The AI model is unavailable ({type(exc).__name__}).")

    def generate(self, system: str, turns: list[Turn], tools: list[dict], context: dict) -> Reply:
        declarations = [types.FunctionDeclaration(name=t["name"], description=t["description"], parameters_json_schema=t["parameters"]) for t in tools]
        contents = self._contents(turns)
        now = time.time()
        models = [m for m in self._models if self._cooldown_until.get(m, 0) <= now]
        error = LLMError("rate_limit", "Every AI model is rate-limited right now.")
        for model in models:
            config = types.GenerateContentConfig(
                system_instruction=system, temperature=0.0, max_output_tokens=1024,
                tools=[types.Tool(function_declarations=declarations)],
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                # No hidden reasoning tokens = faster answers; "-lite" models reject this setting.
                thinking_config=None if model.endswith("-lite") else types.ThinkingConfig(thinking_budget=0),
            )
            try:
                response = self._client.models.generate_content(model=model, contents=contents, config=config)
                content = response.candidates[0].content if response.candidates else None
                parts = (content.parts if content else None) or []
                return Reply(
                    text="".join(p.text for p in parts if p.text and not p.thought).strip(),
                    calls=[ToolCall(p.function_call.name or "", dict(p.function_call.args or {}), p.function_call.id) for p in parts if p.function_call],
                    raw=content if parts else None,
                )
            except Exception as exc:  # noqa: BLE001 - every SDK or network failure becomes an LLMError
                error = self._wrap(model, exc)
        raise error
