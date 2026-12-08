"""Chat model factory: OpenAI (default when OPENAI_API_KEY is set) or Groq."""
from src import config


class LLMNotConfigured(RuntimeError):
    pass


PROVIDER_LABELS = {"openai": "OpenAI", "groq": "Groq"}


def _api_key():
    return config.OPENAI_API_KEY if config.LLM_PROVIDER == "openai" else config.GROQ_API_KEY


def llm_configured():
    return config.LLM_PROVIDER in PROVIDER_LABELS and bool(_api_key())


def get_llm(json_mode=True, use_temperature=True):
    """Return a configured chat model.

    json_mode        ask the API to return one JSON object
    use_temperature  some reasoning models reject a custom temperature; pass False to omit it
    """
    provider = config.LLM_PROVIDER
    if provider not in PROVIDER_LABELS:
        raise LLMNotConfigured(f"Unknown LLM_PROVIDER '{provider}'. Use 'openai' or 'groq'.")
    if not _api_key():
        key_name = "OPENAI_API_KEY" if provider == "openai" else "GROQ_API_KEY"
        raise LLMNotConfigured(f"{key_name} is not set in .env")

    common = {"model": config.LLM_MODEL, "timeout": config.LLM_TIMEOUT_SECONDS, "max_retries": 2}
    if use_temperature:
        common["temperature"] = config.LLM_TEMPERATURE

    if provider == "openai":
        from langchain_openai import ChatOpenAI

        llm = ChatOpenAI(api_key=config.OPENAI_API_KEY, **common)
    else:
        from langchain_groq import ChatGroq

        llm = ChatGroq(api_key=config.GROQ_API_KEY, **common)

    if json_mode:
        return llm.bind(response_format={"type": "json_object"})
    return llm
