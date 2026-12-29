"""The small interface every LLM backend implements."""
from dataclasses import dataclass, field
from typing import Any, Protocol


class LLMError(Exception):
    """Raised by providers. kind is 'rate_limit', 'unavailable' or 'config'."""

    def __init__(self, kind: str, message: str) -> None:
        super().__init__(message)
        self.kind = kind


@dataclass(frozen=True)
class ToolCall:
    name: str
    args: dict[str, Any]
    id: str | None = None


@dataclass
class Reply:
    """One model step: either text for the patient or tool calls to run."""
    text: str = ""
    calls: list[ToolCall] = field(default_factory=list)
    raw: Any = None  # the provider's own message, sent back unchanged (Gemini needs its thought signatures)


@dataclass
class Turn:
    """One entry of the conversation given to the model."""
    role: str  # user | assistant | tools
    text: str = ""
    reply: Reply | None = None  # role=assistant inside a tool loop
    results: list[tuple[ToolCall, dict]] = field(default_factory=list)  # role=tools


class LLMProvider(Protocol):
    name: str

    def generate(self, system: str, turns: list[Turn], tools: list[dict], context: dict) -> Reply:
        """`context` is the structured form of what `system` says; only the offline provider reads it."""
        ...
