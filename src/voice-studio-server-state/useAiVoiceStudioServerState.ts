import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  generateSpeech,
  getHealth,
  listVoices,
  registerVoice,
  transcribeVoiceSample,
  type GenerateSpeechInput,
  type RegisterVoiceInput,
} from "../voice-studio-api/aiVoiceStudioApiClient";

export const voiceStudioQueryKeys = {
  health: ["voice-studio", "health"] as const,
  voices: ["voice-studio", "voices"] as const,
};

export const useBackendHealth = () => {
  return useQuery({
    queryKey: voiceStudioQueryKeys.health,
    queryFn: getHealth,
    retry: 1,
    staleTime: 30_000,
  });
};

export const useVoices = () => {
  return useQuery({
    queryKey: voiceStudioQueryKeys.voices,
    queryFn: listVoices,
    retry: 1,
    staleTime: 10_000,
  });
};

export const useRegisterVoice = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterVoiceInput) => registerVoice(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: voiceStudioQueryKeys.voices });
    },
  });
};

export const useGenerateSpeech = () => {
  return useMutation({
    mutationFn: (input: GenerateSpeechInput) => generateSpeech(input),
  });
};

export const useTranscribeVoiceSample = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (voiceId: string) => transcribeVoiceSample(voiceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: voiceStudioQueryKeys.voices });
    },
  });
};
