from app.services.tts.gemini import pcm_to_wav, tts_cache_key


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
