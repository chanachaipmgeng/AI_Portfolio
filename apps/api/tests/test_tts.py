from app.services.tts.elevenlabs import elevenlabs_cache_key
from app.services.tts.gemini import _tts_prompt, pcm_to_wav, tts_cache_key, tts_model_order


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
    assert en.startswith("tts:gemini:v3:")


def test_thai_tts_prompt_is_spoken_thai() -> None:
    prompt = _tts_prompt("ระบบตอบจากกราฟ", "th")
    assert "ข้อความ:" in prompt
    assert "ระบบตอบจากกราฟ" in prompt
    assert "Read the transcript" not in prompt


def test_tts_model_order_keeps_fallbacks_after_primary() -> None:
    order = tts_model_order("gemini-3.1-flash-tts-preview")
    assert order[0] == "gemini-3.1-flash-tts-preview"
    # Free keys have no Pro TTS quota; flash-preview-tts answers 400 on new keys.
    assert "gemini-2.5-pro-preview-tts" not in order
    assert "gemini-2.5-flash-preview-tts" not in order
    assert len(order) == len(set(order))


def test_tts_model_order_honours_explicit_pro_override() -> None:
    order = tts_model_order("gemini-2.5-pro-preview-tts")
    assert order[0] == "gemini-2.5-pro-preview-tts"
    assert "gemini-3.1-flash-tts-preview" in order
    assert order.count("gemini-2.5-pro-preview-tts") == 1


def test_tts_model_order_honours_explicit_override() -> None:
    order = tts_model_order("gemini-2.5-flash-preview-tts")
    assert order[0] == "gemini-2.5-flash-preview-tts"
    assert order.count("gemini-2.5-flash-preview-tts") == 1
    assert "gemini-3.1-flash-tts-preview" in order

def test_tts_prompt_keeps_transcript_and_pace_notes() -> None:
    th = _tts_prompt("สวัสดีครับ", "th")
    en = _tts_prompt("Hello there.", "en")
    assert "สวัสดีครับ" in th
    assert "ข้อความ:" in th
    assert "น้ำเสียงคุย" in th
    assert "Hello there." in en
    assert "Transcript:" in en
    assert "Do not read these instructions" in en
    assert "slower" in en.lower()


def test_elevenlabs_cache_key_scopes_provider_and_voice() -> None:
    a = elevenlabs_cache_key("Hello.", "en", "voice-a")
    b = elevenlabs_cache_key("Hello.", "en", "voice-b")
    c = elevenlabs_cache_key("Hello.", "th", "voice-a")
    assert a != b
    assert a != c
    assert a.startswith("tts:elevenlabs:v1:")
    assert tts_cache_key("Hello.", "en", "Kore") != a
