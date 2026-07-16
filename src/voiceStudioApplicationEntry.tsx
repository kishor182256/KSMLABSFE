
  import { createRoot } from "react-dom/client";
  import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
  import VoiceStudioWorkflowApp from "./voice-studio-workflow/VoiceStudioWorkflowApp.tsx";
  import "./voice-studio-styles/voice-studio-global-styles.css";

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
      },
    },
  });

  createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={queryClient}>
      <VoiceStudioWorkflowApp />
    </QueryClientProvider>
  );
  
