import { createFileRoute } from "@tanstack/react-router";
import { Goals } from "@/components/bodyverse/Goals";

export const Route = createFileRoute("/_app/goals")({
  component: Goals,
});
