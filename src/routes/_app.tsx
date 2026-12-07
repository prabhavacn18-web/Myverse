import { createFileRoute } from "@tanstack/react-router";
import { BodyverseProvider } from "@/lib/bodyverse/store";
import { AppLayout } from "@/components/bodyverse/AppLayout";

export const Route = createFileRoute("/_app")({
  component: AppRoute,
});

function AppRoute() {
  return (
    <BodyverseProvider>
      <AppLayout />
    </BodyverseProvider>
  );
}
