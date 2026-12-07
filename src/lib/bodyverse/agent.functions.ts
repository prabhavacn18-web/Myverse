import { createServerFn } from "@tanstack/react-start";

/**
 * Server-only webhook configuration for the BODYVERSE Agent.
 *
 * The Agent has no LLM of its own: it only forwards the user's message and any
 * attached report to the n8n workflow the owner configures. The webhook URL is
 * never invented and never sent to the browser — it is read here, inside a
 * server function, from a server-side environment variable.
 *
 * Configure it by setting N8N_AGENT_WEBHOOK_URL (or AGENT_WEBHOOK_URL) as a
 * server environment variable. Until then the Agent honestly reports that it is
 * not connected and never pretends a report was submitted.
 */
function readServerEnv(key: string): string | undefined {
  const holder = globalThis as { process?: { env?: Record<string, string | undefined> } };
  const value = holder.process?.env?.[key];
  return value && value.trim().length > 0 ? value : undefined;
}

function resolveAgentWebhookUrl(): string | null {
  return readServerEnv("N8N_AGENT_WEBHOOK_URL") ?? readServerEnv("AGENT_WEBHOOK_URL") ?? null;
}

export type AgentStatusResponse = { configured: boolean };

export type AgentSubmitResponse = {
  status: "ok" | "unconfigured" | "error";
  message: string;
};

/** Cheap probe: is an agent webhook configured? Makes no outbound request. */
export const agentStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<AgentStatusResponse> => ({
    configured: resolveAgentWebhookUrl() !== null,
  }),
);

/** Pulls a short human-readable line out of a workflow response, if present. */
function extractWorkflowMessage(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === "string" && parsed.trim().length > 0) return parsed;
    if (typeof parsed === "object" && parsed !== null) {
      for (const key of ["message", "reply", "answer", "text", "output", "summary"]) {
        const value = (parsed as Record<string, unknown>)[key];
        if (typeof value === "string" && value.trim().length > 0) return value;
      }
    }
    return null;
  } catch {
    // Not JSON: surface the plain-text body if it is reasonably short.
    return trimmed.length <= 600 ? trimmed : null;
  }
}

/**
 * Forwards the user's message and uploaded report (multipart/form-data) to the
 * configured n8n webhook. Reports `unconfigured` rather than faking a delivery,
 * and only reports success when the workflow returns a 2xx response.
 */
export const submitAgentReport = createServerFn({ method: "POST" })
  .validator((data: FormData) => data)
  .handler(async ({ data }): Promise<AgentSubmitResponse> => {
    const url = resolveAgentWebhookUrl();
    if (!url) {
      return {
        status: "unconfigured",
        message:
          "The agent workflow is not connected yet. Set N8N_AGENT_WEBHOOK_URL as a server environment variable to forward reports to your n8n workflow.",
      };
    }

    try {
      const response = await fetch(url, { method: "POST", body: data });
      const text = await response.text().catch(() => "");

      if (!response.ok) {
        return {
          status: "error",
          message: `The workflow responded with status ${response.status}. Your report was not submitted.`,
        };
      }

      return {
        status: "ok",
        message:
          extractWorkflowMessage(text) ??
          "Your report was submitted to the healthcare workflow successfully.",
      };
    } catch (error) {
      return {
        status: "error",
        message:
          error instanceof Error
            ? `Could not reach the workflow: ${error.message}. Your report was not submitted.`
            : "Could not reach the workflow. Your report was not submitted.",
      };
    }
  });
