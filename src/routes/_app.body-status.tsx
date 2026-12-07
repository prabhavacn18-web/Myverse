import { createFileRoute } from "@tanstack/react-router";
import { BodyStatus } from "@/components/bodyverse/BodyStatus";

export const Route = createFileRoute("/_app/body-status")({
  component: BodyStatus,
});
