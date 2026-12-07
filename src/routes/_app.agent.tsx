import { createFileRoute } from "@tanstack/react-router";
import { AgentPage } from "@/components/bodyverse/AgentPage";

export const Route = createFileRoute("/_app/agent")({
  component: AgentPage,
});
