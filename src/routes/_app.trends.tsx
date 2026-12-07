import { createFileRoute } from "@tanstack/react-router";
import { Trends } from "@/components/bodyverse/Trends";

export const Route = createFileRoute("/_app/trends")({
  component: Trends,
});
