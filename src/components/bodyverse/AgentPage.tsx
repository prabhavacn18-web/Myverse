import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  BotMessageSquare,
  CheckCircle2,
  FileText,
  Info,
  Lightbulb,
  Loader2,
  Network,
  Paperclip,
  Send,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { agentStatus, submitAgentReport } from "@/lib/bodyverse/agent.functions";
import { cn } from "@/lib/utils";

const HISTORY_KEY = "bodyverse:agent:v1";
const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const WEBHOOK_ENV_VAR = "N8N_AGENT_WEBHOOK_URL";

const EXAMPLE_PROMPTS = [
  "I want to send my health report to a doctor.",
  "Please review my uploaded report.",
  "Help me submit my medical report.",
];

type AgentAttachment = { name: string; size: number; type: string };
type Delivery = "pending" | "sent" | "failed";

type AgentMessage = {
  id: string;
  role: "user" | "agent";
  content: string;
  createdAt: number;
  attachment?: AgentAttachment;
  /** Delivery state for user messages. */
  delivery?: Delivery;
  /** True when the text came back from the connected workflow. */
  fromWorkflow?: boolean;
};

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isAttachment(value: unknown): value is AgentAttachment {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as AgentAttachment).name === "string" &&
    typeof (value as AgentAttachment).size === "number" &&
    typeof (value as AgentAttachment).type === "string"
  );
}

function loadHistory(): AgentMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is AgentMessage => {
      if (typeof item !== "object" || item === null) return false;
      const message = item as AgentMessage;
      return (
        typeof message.id === "string" &&
        typeof message.content === "string" &&
        typeof message.createdAt === "number" &&
        (message.role === "user" || message.role === "agent")
      );
    });
  } catch {
    return [];
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileKindLabel(type: string): string {
  if (type === "application/pdf") return "PDF document";
  if (type === "image/jpeg") return "JPEG image";
  if (type === "image/png") return "PNG image";
  return "File";
}

/* ------------------------------------------------------------------ */
/* Attachment chip (inside bubbles)                                    */
/* ------------------------------------------------------------------ */

function AttachmentChip({ attachment }: { attachment: AgentAttachment }) {
  return (
    <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/25 to-blue-600/20 ring-1 ring-cyan-400/20">
        <FileText className="h-4 w-4 text-cyan-300" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-white">{attachment.name}</p>
        <p className="text-[10px] text-slate-400">
          {fileKindLabel(attachment.type)} · {formatBytes(attachment.size)}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Message bubbles                                                     */
/* ------------------------------------------------------------------ */

function MessageBubble({ message }: { message: AgentMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex items-start gap-3", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
          isUser
            ? "bg-gradient-to-br from-cyan-500/30 to-blue-600/30 ring-1 ring-cyan-400/30"
            : "bg-gradient-to-br from-violet-500/30 to-cyan-500/20 ring-1 ring-violet-400/30",
        )}
      >
        {isUser ? (
          <User className="h-4 w-4 text-cyan-300" />
        ) : (
          <BotMessageSquare className="h-4 w-4 text-violet-300" />
        )}
      </div>
      <div
        className={cn(
          "min-w-0 max-w-[85%] rounded-2xl px-4 py-3",
          isUser
            ? "bg-gradient-to-br from-cyan-500/20 to-blue-600/15 ring-1 ring-cyan-400/20"
            : "bv-panel",
        )}
      >
        {message.content.trim().length > 0 && (
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-100">
            {message.content}
          </p>
        )}
        {message.attachment && isAttachment(message.attachment) && (
          <AttachmentChip attachment={message.attachment} />
        )}
        {isUser && message.delivery === "pending" && (
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400">
            <Loader2 className="h-3 w-3 animate-spin" /> Sending…
          </p>
        )}
        {isUser && message.delivery === "failed" && (
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-rose-300">
            <AlertTriangle className="h-3 w-3" /> Not sent
          </p>
        )}
        {!isUser && message.fromWorkflow && (
          <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-500">
            <Network className="h-3 w-3" /> Returned by your n8n workflow
          </p>
        )}
      </div>
    </div>
  );
}

function PendingBubble() {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 ring-1 ring-violet-400/30">
        <BotMessageSquare className="h-4 w-4 text-violet-300" />
      </div>
      <div className="bv-panel flex items-center gap-2.5 rounded-2xl px-4 py-3">
        <span className="flex gap-1">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-400 [animation-delay:-0.3s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-400 [animation-delay:-0.15s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-400" />
        </span>
        <span className="text-xs text-slate-400">Contacting your workflow…</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                           */
/* ------------------------------------------------------------------ */

export function AgentPage() {
  const statusFn = useServerFn(agentStatus);
  const submitFn = useServerFn(submitAgentReport);

  const [messages, setMessages] = useState<AgentMessage[]>(() => loadHistory());
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<{
    kind: "info" | "error" | "success";
    message: string;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    let active = true;
    statusFn()
      .then((result) => {
        if (active && result) setConfigured(result.configured);
      })
      .catch(() => {
        if (active) setConfigured(false);
      });
    return () => {
      active = false;
    };
  }, [statusFn]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, pending]);

  // Build (and always release) an object URL for image previews.
  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const hasMessages = messages.length > 0;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    // Reset so selecting the same file again still fires a change event.
    event.target.value = "";
    if (!selected) return;
    if (!ACCEPTED_TYPES.includes(selected.type)) {
      setFileError("Only PDF, JPG or PNG reports can be attached.");
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setFileError("Reports must be 10 MB or smaller.");
      return;
    }
    setFileError(null);
    setFile(selected);
  };

  const send = useCallback(
    async (rawInput: string) => {
      const text = rawInput.trim();
      if (pending) return;
      if (text.length === 0 && !file) {
        setNotice({
          kind: "info",
          message: "Type a message or attach a report before sending.",
        });
        return;
      }

      const attachment: AgentAttachment | undefined = file
        ? { name: file.name, size: file.size, type: file.type }
        : undefined;

      const userMessageId = makeId();
      setMessages((prev) => [
        ...prev,
        {
          id: userMessageId,
          role: "user",
          content: text,
          createdAt: Date.now(),
          delivery: "pending",
          ...(attachment ? { attachment } : {}),
        },
      ]);
      setInput("");
      setPending(true);
      setNotice(null);

      const markDelivery = (delivery: Delivery) =>
        setMessages((prev) =>
          prev.map((message) =>
            message.id === userMessageId ? { ...message, delivery } : message,
          ),
        );

      const form = new FormData();
      form.append("message", text);
      form.append("submittedAt", new Date().toISOString());
      form.append("source", "bodyverse-agent");
      if (file) {
        form.append("fileName", file.name);
        form.append("report", file, file.name);
      }

      try {
        const result = await submitFn({ data: form });
        if (result.status === "ok") {
          markDelivery("sent");
          setConfigured(true);
          setFile(null);
          setFileError(null);
          setNotice({ kind: "success", message: "Report submitted to your workflow." });
          setMessages((prev) => [
            ...prev,
            {
              id: makeId(),
              role: "agent",
              content: result.message,
              createdAt: Date.now(),
              fromWorkflow: true,
            },
          ]);
        } else if (result.status === "unconfigured") {
          markDelivery("failed");
          setConfigured(false);
          setNotice({ kind: "info", message: result.message });
        } else {
          markDelivery("failed");
          setNotice({ kind: "error", message: result.message });
        }
      } catch (error) {
        markDelivery("failed");
        setNotice({
          kind: "error",
          message:
            error instanceof Error
              ? `Could not reach the agent workflow: ${error.message}. Your report was not submitted.`
              : "Could not reach the agent workflow. Your report was not submitted.",
        });
      } finally {
        setPending(false);
      }
    },
    [file, pending, submitFn],
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void send(input);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send(input);
    }
  };

  const pickPrompt = (prompt: string) => {
    setInput(prompt);
    inputRef.current?.focus();
  };

  const clearConversation = () => {
    setMessages([]);
    setInput("");
    setFile(null);
    setFileError(null);
    setNotice(null);
  };

  const canSend = !pending && (input.trim().length > 0 || file !== null);

  const statusLabel = useMemo(() => {
    if (configured === null) return "Checking workflow…";
    return configured ? "Workflow connected" : "Workflow not connected";
  }, [configured]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-white">BODYVERSE Agent</h2>
          <p className="text-sm text-slate-400">
            Submit your health report and let your healthcare agent assist you.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold",
              configured === null
                ? "border-white/10 bg-white/5 text-slate-400"
                : configured
                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-400/30 bg-amber-500/10 text-amber-300",
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                configured === null
                  ? "bg-slate-400"
                  : configured
                    ? "bg-emerald-400"
                    : "bg-amber-400",
              )}
            />
            {statusLabel}
          </span>
          <button
            onClick={clearConversation}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p className="text-xs leading-relaxed text-amber-200/80">
          The Agent forwards your report to the healthcare workflow you connect. It does not read,
          diagnose or interpret your report itself, and it never invents a response from a doctor.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Chat */}
        <div className="bv-panel flex flex-col lg:col-span-3">
          <div className="flex items-center gap-2 border-b border-white/5 px-4 py-3">
            <BotMessageSquare className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white">Agent</span>
          </div>

          <div
            ref={scrollRef}
            className="bv-scrollbar flex-1 space-y-4 overflow-y-auto p-4"
            style={{ minHeight: "320px", maxHeight: "calc(100vh - 22rem)" }}
          >
            {!hasMessages && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 ring-1 ring-violet-400/30">
                    <BotMessageSquare className="h-4 w-4 text-violet-300" />
                  </div>
                  <div className="bv-panel rounded-2xl px-4 py-3">
                    <p className="text-xs leading-relaxed text-slate-300">
                      Welcome to the BODYVERSE Agent. This is a secure channel for sending your
                      health report to your healthcare workflow. To submit a report:
                    </p>
                    <ul className="mt-2 space-y-1">
                      {[
                        "Attach your report (PDF, JPG or PNG) with the paperclip button.",
                        "Add a short message describing what you need.",
                        "Press send — your report is forwarded to your connected workflow.",
                      ].map((step) => (
                        <li
                          key={step}
                          className="flex gap-2 text-xs leading-relaxed text-slate-300"
                        >
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-400/70" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      Nothing is sent until your workflow is connected.
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Example prompts
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLE_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        disabled={pending}
                        onClick={() => pickPrompt(prompt)}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-left text-[11px] text-slate-300 transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
            {pending && <PendingBubble />}
          </div>

          {/* Notice */}
          {notice && (
            <div
              className={cn(
                "mx-4 mb-2 flex items-start gap-2 rounded-lg border p-3 text-[11px] leading-relaxed",
                notice.kind === "error"
                  ? "border-rose-400/30 bg-rose-500/10 text-rose-200"
                  : notice.kind === "success"
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                    : "border-cyan-400/30 bg-cyan-500/10 text-cyan-200",
              )}
            >
              {notice.kind === "error" ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : notice.kind === "success" ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{notice.message}</span>
            </div>
          )}

          {/* Input */}
          <form onSubmit={handleSubmit} className="border-t border-white/5">
            {file && (
              <div className="flex items-center gap-3 px-3 pt-3">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={file.name}
                    className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/25 to-blue-600/20 ring-1 ring-cyan-400/20">
                    <FileText className="h-5 w-5 text-cyan-300" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-white">{file.name}</p>
                  <p className="text-[10px] text-slate-400">
                    {fileKindLabel(file.type)} · {formatBytes(file.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  disabled={pending}
                  title="Remove attachment"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {fileError && (
              <p className="flex items-center gap-1.5 px-3 pt-2 text-[11px] text-rose-300">
                <AlertTriangle className="h-3 w-3" /> {fileError}
              </p>
            )}

            <div className="flex items-end gap-2 p-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={pending}
                title="Attach a report (PDF, JPG, PNG)"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder="Describe what you need, or attach your health report…"
                className="bv-scrollbar max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canSend}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white transition-opacity bv-glow-cyan disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Side panel */}
        <div className="space-y-4">
          <div className="bv-panel p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Upload className="h-4 w-4 text-cyan-400" /> How to submit a report
            </h3>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-300">
              <li className="flex gap-2">
                <span className="text-cyan-400">1.</span>
                <span>Attach your report as a PDF, JPG or PNG (max 10 MB).</span>
              </li>
              <li className="flex gap-2">
                <span className="text-cyan-400">2.</span>
                <span>Add a short message describing what you need.</span>
              </li>
              <li className="flex gap-2">
                <span className="text-cyan-400">3.</span>
                <span>Press send. Your message and report go to your connected workflow.</span>
              </li>
            </ol>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              BODYVERSE only forwards what you send. It does not read, store or interpret your
              report on any server of its own.
            </p>
          </div>

          <div className="bv-panel p-5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <Network className="h-4 w-4 text-cyan-400" /> Workflow connection
            </h3>
            {configured === null ? (
              <p className="text-[11px] leading-relaxed text-slate-400">Checking connection…</p>
            ) : configured ? (
              <p className="text-[11px] leading-relaxed text-emerald-300">
                Connected. Your reports are forwarded to your n8n workflow.
              </p>
            ) : (
              <>
                <p className="text-[11px] leading-relaxed text-amber-200/90">
                  Not connected yet. Nothing is sent until you add your webhook URL.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  To connect, set the server environment variable{" "}
                  <code className="rounded bg-white/10 px-1 py-0.5 text-cyan-300">
                    {WEBHOOK_ENV_VAR}
                  </code>{" "}
                  to your n8n webhook URL. It is read on the server only and never exposed to the
                  browser.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
