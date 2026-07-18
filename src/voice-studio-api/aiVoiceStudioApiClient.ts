const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";

export type VoiceProfile = {
  id: string;
  name: string;
  language: string;
  description?: string | null;
  sample_path: string;
  profile_path: string;
  created_at: string;
};

export type TextToSpeechJob = {
  id: string;
  status: string;
  progress: number;
  voice_id: string;
  engine: string;
  output_path?: string | null;
  created_at: string;
  completed_at?: string | null;
};

export type RegisterVoiceInput = {
  sample: File;
  name?: string;
  language?: string;
  description?: string;
};

export type VoiceTranscription = {
  voice_id: string;
  text: string;
};

export type GenerateSpeechInput = {
  voiceId: string;
  text: string;
  emotion: string;
  styleLabel?: string;
  styleReference?: string;
  speed: number;
  pauseSeconds?: number;
  qualityMode?: "fast" | "balanced" | "high";
  outputFormat?: "wav" | "mp3";
  engine?: string;
  language?: string;
};

const parseResponse = async <T,>(response: Response): Promise<T> => {
  if (!response.ok) {
    const errorText = await response.text();
    try {
      const parsed = JSON.parse(errorText) as { detail?: unknown };
      if (typeof parsed.detail === "string") {
        throw new Error(parsed.detail);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "Error") {
        throw error;
      }
    }
    throw new Error(errorText || `Request failed with status ${response.status}`);
  }
  return response.json() as Promise<T>;
};

export const getHealth = async (): Promise<{ status: string; service: string }> => {
  const response = await fetch(`${API_BASE_URL}/health`);
  return parseResponse(response);
};

export const listVoices = async (): Promise<VoiceProfile[]> => {
  const response = await fetch(`${API_BASE_URL}/voices`);
  return parseResponse(response);
};

export const registerVoice = async (input: RegisterVoiceInput): Promise<VoiceProfile> => {
  const body = new FormData();
  body.append("sample", input.sample);
  body.append("name", input.name || input.sample.name.replace(/\.[^.]+$/, "") || "Untitled Voice");
  body.append("language", input.language || "en");
  if (input.description) {
    body.append("description", input.description);
  }

  const response = await fetch(`${API_BASE_URL}/voices/register`, {
    method: "POST",
    body,
  });
  return parseResponse(response);
};

export const transcribeVoiceSample = async (voiceId: string): Promise<VoiceTranscription> => {
  const response = await fetch(`${API_BASE_URL}/voices/${voiceId}/transcribe`, {
    method: "POST",
  });
  return parseResponse(response);
};

export const generateSpeech = async (input: GenerateSpeechInput): Promise<TextToSpeechJob> => {
  const payload: Record<string, unknown> = {
    voice_id: input.voiceId,
    text: input.text,
    emotion: input.emotion,
    style_label: input.styleLabel,
    style_reference: input.styleReference,
    speed: input.speed,
    pause_seconds: input.pauseSeconds ?? 0.8,
    quality_mode: input.qualityMode || "balanced",
    output_format: input.outputFormat || "wav",
    language: input.language,
  };

  if (input.engine) {
    payload.engine = input.engine;
  }

  const response = await fetch(`${API_BASE_URL}/tts/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
};

export const getJobDownloadUrl = (jobId: string): string => {
  return `${API_BASE_URL}/tts/download/${jobId}`;
};

export const getJobAudioPreviewUrl = (jobId: string): string => {
  return `${getJobDownloadUrl(jobId)}?preview=1`;
};
