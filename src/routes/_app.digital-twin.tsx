import { createFileRoute } from "@tanstack/react-router";
import { DigitalTwin } from "@/components/bodyverse/DigitalTwin";

export const Route = createFileRoute("/_app/digital-twin")({
  component: DigitalTwin,
});
