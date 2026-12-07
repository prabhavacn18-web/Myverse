import { createServerFn } from "@tanstack/react-start";

import { ASSISTANT_SYSTEM_PROMPT } from "./assistant";

export type AssistantAiHistoryItem = { role: "user" | "assistant"; content: string };

export type AssistantAiRequest = {
  question: string;
  /** JSON of the signed-in user's own BODYVERSE snapshot. Never another user's data. */
  snapshot: string;
  history: AssistantAiHistoryItem[];
};

export type AssistantAiResponse = {
  status: "ok" | "unconfigured" | "error";
  answer: string;
  model?: string;
  message?: string;
};

type AiProviderKind = "gemini" | "lovable" | "openai";
type AiProvider = { kind: AiProviderKind; apiKey: string };

/**
 * Reads a server-only environment variable. The API key never reaches the
 * browser: it is read here, inside a server function, and only the model's
 * reply is sent back to the client.
 */
function readServerEnv(key: string): string | undefined {
  const holder = globalThis as { process?: { env?: Record<string, string | undefined> } };
  const value = holder.process?.env?.[key];
  return value && value.trim().length > 0 ? value : undefined;
}

/**
 * Picks the first configured provider. A Google AI Studio (Gemini) key is
 * preferred; otherwise the Lovable gateway or OpenAI is used. The key is only
 * ever read here on the server.
 */
function resolveProvider(): AiProvider | null {
  const gemini =
    readServerEnv("GEMINI_API_KEY") ??
    readServerEnv("GOOGLE_GENERATIVE_AI_API_KEY") ??
    readServerEnv("GOOGLE_API_KEY");
  if (gemini) return { kind: "gemini", apiKey: gemini };

  const lovable = readServerEnv("LOVABLE_API_KEY");
  if (lovable) return { kind: "lovable", apiKey: lovable };

  const openai = readServerEnv("OPENAI_API_KEY");
  if (openai) return { kind: "openai", apiKey: openai };

  return null;
}

/** OpenAI / Lovable chat-completions shape: choices[0].message.content. */
function extractChatCompletionAnswer(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first: unknown = choices[0];
  if (typeof first !== "object" || first === null) return null;
  const message = (first as { message?: unknown }).message;
  if (typeof message !== "object" || message === null) return null;
  const content = (message as { content?: unknown }).content;
  return typeof content === "string" && content.trim().length > 0 ? content : null;
}

/** Gemini generateContent shape: candidates[0].content.parts[*].text. */
function extractGeminiAnswer(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first: unknown = candidates[0];
  if (typeof first !== "object" || first === null) return null;
  const content = (first as { content?: unknown }).content;
  if (typeof content !== "object" || content === null) return null;
  const parts = (content as { parts?: unknown }).parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((part) => {
      if (typeof part !== "object" || part === null) return "";
      const record = part as { text?: unknown; thought?: unknown };
      if (record.thought === true) return "";
      return typeof record.text === "string" ? record.text : "";
    })
    .join("")
    .trim();
  return text.length > 0 ? text : null;
}

/** Gemini expects `user` / `model` roles under a `contents` array. */
function buildGeminiContents(history: AssistantAiHistoryItem[], question: string) {
  return [
    ...history.slice(-8).map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content }],
    })),
    { role: "user", parts: [{ text: question }] },
  ];
}

/**
 * Cheap configuration probe: tells the UI whether a server-side AI key exists,
 * without making any model call. Never exposes the key itself.
 */
export const assistantStatus = createServerFn({ method: "GET" }).handler(async () => {
  const provider = resolveProvider();
  return { configured: provider !== null, provider: provider?.kind ?? null };
});

/**
 * Secure LLM proxy. When no key is configured it reports `unconfigured` instead
 * of pretending to be an AI, so the UI can clearly explain how to enable it.
 */
export const askAssistant = createServerFn({ method: "POST" })
  .validator((data: AssistantAiRequest) => data)
  .handler(async ({ data }): Promise<AssistantAiResponse> => {
    const provider = resolveProvider();

    if (!provider) {
      return {
        status: "unconfigured",
        answer: "",
        message:
          "No AI key is configured. Set GEMINI_API_KEY (or LOVABLE_API_KEY / OPENAI_API_KEY) as a server environment variable to enable live AI replies. BODYVERSE is answering from your own local records in the meantime.",
      };
    }

    const snapshotContext = `The signed-in user's own BODYVERSE data snapshot (JSON). Use it as the only source of personal facts:\n${data.snapshot}`;

    try {
      if (provider.kind === "gemini") {
        const model = readServerEnv("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": provider.apiKey,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: `${ASSISTANT_SYSTEM_PROMPT}\n\n${snapshotContext}` }],
              },
              contents: buildGeminiContents(data.history, data.question),
              generationConfig: { temperature: 0.3 },
            }),
          },
        );

        if (!response.ok) {
          return {
            status: "error",
            answer: "",
            message: `The AI service responded with status ${response.status}.`,
          };
        }

        const payload: unknown = await response.json();
        const answer = extractGeminiAnswer(payload);
        if (!answer) {
          return {
            status: "error",
            answer: "",
            message: "The AI service returned an unexpected response.",
          };
        }

        return { status: "ok", answer, model: `gemini:${model}` };
      }

      const useLovableGateway = provider.kind === "lovable";
      const endpoint = useLovableGateway
        ? "https://ai.gateway.lovable.dev/v1/chat/completions"
        : "https://api.openai.com/v1/chat/completions";
      const model = useLovableGateway ? "google/gemini-2.5-flash" : "gpt-4o-mini";

      const messages = [
        { role: "system", content: ASSISTANT_SYSTEM_PROMPT },
        { role: "system", content: snapshotContext },
        ...data.history.slice(-8),
        { role: "user", content: data.question },
      ];

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify({ model, messages, temperature: 0.3 }),
      });

      if (!response.ok) {
        return {
          status: "error",
          answer: "",
          message: `The AI service responded with status ${response.status}.`,
        };
      }

      const payload: unknown = await response.json();
      const answer = extractChatCompletionAnswer(payload);
      if (!answer) {
        return {
          status: "error",
          answer: "",
          message: "The AI service returned an unexpected response.",
        };
      }

      return { status: "ok", answer, model };
    } catch (error) {
      return {
        status: "error",
        answer: "",
        message:
          error instanceof Error
            ? `Could not reach the AI service: ${error.message}`
            : "Could not reach the AI service.",
      };
    }
  });
