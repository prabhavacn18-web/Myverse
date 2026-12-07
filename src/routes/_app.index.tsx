import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/bodyverse/Dashboard";

export const Route = createFileRoute("/_app/")({
  component: Dashboard,
});
