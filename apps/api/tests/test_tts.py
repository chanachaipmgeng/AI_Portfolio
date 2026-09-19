from app.services.tts.gemini import pcm_to_wav, tts_cache_key, tts_model_order


def test_pcm_to_wav_is_16bit_mono() -> None:
    wav = pcm_to_wav(b"\x00\x00" * 8)
    assert wav.startswith(b"RIFF")
    assert wav[8:12] == b"WAVE"
    assert wav[22:24] == (1).to_bytes(2, "little")
    assert int.from_bytes(wav[24:28], "little") == 24000
    assert wav.endswith(b"\x00\x00" * 8)


def test_tts_cache_key_includes_locale_and_voice() -> None:
    en = tts_cache_key("Hello.", "en", "Kore")
    th = tts_cache_key("Hello.", "th", "Kore")
    other = tts_cache_key("Hello.", "en", "Aoede")
    assert en != th
    assert en != other
    assert en.startswith("tts:v1:")


def test_tts_model_order_keeps_fallbacks_after_primary() -> None:
    order = tts_model_order("gemini-3.1-flash-tts-preview")
    assert order[0] == "gemini-3.1-flash-tts-preview"
    assert "gemini-2.5-pro-preview-tts" in order
    # answers 400 on new keys — must stay out unless someone configures it explicitly
    assert "gemini-2.5-flash-preview-tts" not in order
    assert len(order) == len(set(order))


def test_tts_model_order_honours_explicit_override() -> None:
    order = tts_model_order("gemini-2.5-flash-preview-tts")
    assert order[0] == "gemini-2.5-flash-preview-tts"
    assert order.count("gemini-2.5-flash-preview-tts") == 1
