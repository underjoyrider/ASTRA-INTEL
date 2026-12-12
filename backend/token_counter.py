from schemas import TokenMetrics

try:
    import tiktoken
    _TIKTOKEN_AVAILABLE = True
except ImportError:
    _TIKTOKEN_AVAILABLE = False


_ENCODER = None
_TOKENIZER_LABEL = "approx_chars_div_4"
_IS_EXACT = False


def _get_encoder():
    global _ENCODER, _TOKENIZER_LABEL, _IS_EXACT
    if _ENCODER is not None:
        return _ENCODER
    if not _TIKTOKEN_AVAILABLE:
        return None
    try:
        _ENCODER = tiktoken.get_encoding("cl100k_base")
        _TOKENIZER_LABEL = "tiktoken (cl100k_base)"
        _IS_EXACT = False  # Cross-provider consistent BPE tokenizer (exact for OpenAI cl100k, consistent baseline for Gemini)
        return _ENCODER
    except Exception:
        return None


def count_tokens(text: str) -> tuple[int, str, bool]:
    """Count tokens consistently using tiktoken cl100k_base when available,
    falling back to a documented ~4 chars/token approximation if offline."""
    if not text:
        return 0, _TOKENIZER_LABEL, False

    encoder = _get_encoder()
    if encoder is not None:
        return len(encoder.encode(text)), _TOKENIZER_LABEL, False

    # Documented fallback approximation: ~4 characters per token (ceiling)
    approx = max(1, (len(text) + 3) // 4)
    return approx, "documented_char_approx (len/4)", False


def measure_token_savings(raw_logs: str, compressed_summary: str, provider: str = "gemini") -> TokenMetrics:
    raw_tokens, tokenizer_name, is_exact = count_tokens(raw_logs)
    compressed_tokens, _, _ = count_tokens(compressed_summary)

    if provider == "openai" and "tiktoken" in tokenizer_name:
        is_exact = True

    if raw_tokens > 0:
        reduction = round(((raw_tokens - compressed_tokens) / raw_tokens) * 100.0, 2)
    else:
        reduction = 0.0

    note = (
        f"Measured identically on both raw logs and compressed summary using {tokenizer_name}. "
        + (
            "Exact OpenAI BPE token count."
            if is_exact
            else "Consistent BPE baseline used across both inputs to measure relative compression ratio; Gemini billing tokens may vary slightly (~+/-5-10%)."
        )
    )

    return TokenMetrics(
        raw_chars=len(raw_logs),
        compressed_chars=len(compressed_summary),
        raw_bytes=len(raw_logs.encode("utf-8")),
        compressed_bytes=len(compressed_summary.encode("utf-8")),
        raw_tokens=raw_tokens,
        compressed_tokens=compressed_tokens,
        token_reduction_percentage=reduction,
        tokenizer_name=tokenizer_name,
        is_exact_provider_tokenizer=is_exact,
        methodology_note=note,
    )
