import { createFileRoute } from "@tanstack/react-router";
import { AiInsights } from "@/components/bodyverse/AiInsights";

export const Route = createFileRoute("/_app/ai-insights")({
  component: AiInsights,
});
