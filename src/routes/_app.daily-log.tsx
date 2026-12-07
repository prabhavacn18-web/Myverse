import { createFileRoute } from "@tanstack/react-router";
import { DailyLogPage } from "@/components/bodyverse/DailyLogPage";

export const Route = createFileRoute("/_app/daily-log")({
  component: DailyLogPage,
});
