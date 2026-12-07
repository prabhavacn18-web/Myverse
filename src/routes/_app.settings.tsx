import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "@/components/bodyverse/Settings";

export const Route = createFileRoute("/_app/settings")({
  component: Settings,
});
