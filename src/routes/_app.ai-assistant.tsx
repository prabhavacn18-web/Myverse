import { createFileRoute } from "@tanstack/react-router";
import { AiAssistant } from "@/components/bodyverse/AiAssistant";

export const Route = createFileRoute("/_app/ai-assistant")({
  component: AiAssistant,
});
