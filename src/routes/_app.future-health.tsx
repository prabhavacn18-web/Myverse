import { createFileRoute } from "@tanstack/react-router";
import { FutureHealth } from "@/components/bodyverse/FutureHealth";

export const Route = createFileRoute("/_app/future-health")({
  component: FutureHealth,
});
