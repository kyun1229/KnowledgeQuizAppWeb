import { apiBaseUrl } from "../config/env";
import { buildAuthHeaders } from "../auth/sessionAuth";
import { ApiError } from "./httpClient";

export type SynthesizeSpeechRequest = {
  text: string;
  languageCode?: string;
  voiceName?: string;
  speakingRate?: number;
  pitch?: number;
  useSsml?: boolean;
};

type VoiceItem = {
  name: string;
  language_codes: string[];
  ssml_gender: string;
  natural_sample_rate_hertz: number;
};

type VoiceResponse = {
  voices: VoiceItem[];
  count: number;
};

export async function synthesizeSpeech(request: SynthesizeSpeechRequest): Promise<ArrayBuffer | null> {
  const headers = await buildAuthHeaders({ "Content-Type": "application/json" });
  const response = await fetch(`${apiBaseUrl}/tts/synthesize`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      text: request.text,
      language_code: request.languageCode ?? "ko-KR",
      voice_name: request.voiceName ?? "ko-KR-Standard-A",
      speaking_rate: request.speakingRate ?? 1.0,
      pitch: request.pitch ?? 0.0,
      use_ssml: request.useSsml ?? false,
    }),
  });

  if (!response.ok) {
    let message = `TTS 요청이 실패했습니다. (${response.status})`;
    const text = await response.text().catch(() => "");
    if (text) {
      try {
        const parsed = JSON.parse(text) as { detail?: string; message?: string };
        if (parsed?.detail) message = parsed.detail;
        if (parsed?.message) message = parsed.message;
      } catch {
        message = text;
      }
    }
    throw new ApiError(message, response.status);
  }

  return response.arrayBuffer();
}

export async function fetchTtsVoices(languageCode = "ko-KR"): Promise<VoiceItem[]> {
  const headers = await buildAuthHeaders();
  const response = await fetch(`${apiBaseUrl}/tts/voices?language_code=${encodeURIComponent(languageCode)}`, { headers });
  if (!response.ok) {
    throw new ApiError(`TTS 음성 목록 조회에 실패했습니다. (${response.status})`, response.status);
  }
  const payload = (await response.json()) as VoiceResponse;
  return Array.isArray(payload?.voices) ? payload.voices : [];
}
