import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Bot,
  Database,
  Info,
  Lightbulb,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { formatLogDate } from "@/lib/bodyverse/data";
import { askAssistant, assistantStatus } from "@/lib/bodyverse/assistant.functions";
import {
  answerLocally,
  buildDataSnapshot,
  buildSnapshotText,
  parseMarkdown,
  SUGGESTED_QUESTIONS,
  type ChatMessage,
  type MarkdownBlock,
} from "@/lib/bodyverse/assistant";
import { cn } from "@/lib/utils";

const HISTORY_KEY = "bodyverse:assistant:v1";

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadHistory(): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatMessage =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ChatMessage).id === "string" &&
        typeof (item as ChatMessage).content === "string" &&
        ((item as ChatMessage).role === "user" || (item as ChatMessage).role === "assistant"),
    );
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Inline + block markdown rendering (no external dependency)          */
/* ------------------------------------------------------------------ */

function renderInline(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).filter((token) => token.length > 0);
  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("_") && token.endsWith("_") && token.length > 2) {
      return (
        <em key={index} className="text-slate-400">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <span key={index}>{token}</span>;
  });
}

function MarkdownContent({ text }: { text: string }) {
  const blocks = useMemo<MarkdownBlock[]>(() => parseMarkdown(text), [text]);
  return (
    <div className="space-y-2.5">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <h4 key={index} className="text-sm font-bold text-cyan-300">
              {renderInline(block.text)}
            </h4>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={index} className="space-y-1">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex gap-2 text-xs leading-relaxed text-slate-300">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-400/70" />
                  <span>{renderInline(item)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "table") {
          return (
            <div key={index} className="bv-scrollbar overflow-x-auto">
              <table className="w-full min-w-[320px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-left text-[10px] uppercase tracking-wider text-slate-400">
                    {block.headers.map((header, headerIndex) => (
                      <th key={headerIndex} className="px-2 py-1.5 font-semibold">
                        {renderInline(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-white/5 text-slate-300">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="px-2 py-1.5">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={index} className="text-xs leading-relaxed text-slate-300">
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Message bubble                                                      */
/* ------------------------------------------------------------------ */

function MessageBubble({ message }: { message: ChatMessage }) {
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
          <Bot className="h-4 w-4 text-violet-300" />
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
        {isUser ? (
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-100">
            {message.content}
          </p>
        ) : (
          <>
            <MarkdownContent text={message.content} />
            {message.source === "local" && (
              <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-500">
                <Database className="h-3 w-3" /> Answered from your local BODYVERSE records
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PendingBubble() {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 ring-1 ring-violet-400/30">
        <Bot className="h-4 w-4 text-violet-300" />
      </div>
      <div className="bv-panel flex items-center gap-2 rounded-2xl px-4 py-3">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
        <span className="text-xs text-slate-400">Analyzing your records…</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Suggestions                                                         */
/* ------------------------------------------------------------------ */

function SuggestionChips({
  onPick,
  disabled,
}: {
  onPick: (question: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-4">
      {SUGGESTED_QUESTIONS.map((group) => (
        <div key={group.group}>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {group.group}
          </p>
          <div className="flex flex-wrap gap-2">
            {group.questions.map((question) => (
              <button
                key={question}
                disabled={disabled}
                onClick={() => onPick(question)}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-left text-[11px] text-slate-300 transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                           */
/* ------------------------------------------------------------------ */

export function AiAssistant() {
  const state = useBodyverse();
  const askFn = useServerFn(askAssistant);
  const statusFn = useServerFn(assistantStatus);

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory());
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<{ kind: "info" | "error"; message: string } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const snapshot = useMemo(
    () =>
      buildDataSnapshot({
        logs: state.logs,
        targets: state.targets,
        selectedSystem: state.selectedSystem,
        baseline: state.baseline,
        measurements: state.measurements,
      }),
    [state.logs, state.targets, state.selectedSystem, state.baseline, state.measurements],
  );

  useEffect(() => {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    let active = true;
    statusFn()
      .then((result) => {
        if (active && result) setAiConfigured(result.configured);
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, [statusFn]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, pending]);

  const hasData = state.logs.length > 0 || state.baseline !== null;
  const showSuggestions = messages.length === 0;

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || pending) return;

      const history = messages
        .filter((message) => message.content.trim().length > 0)
        .map((message) => ({ role: message.role, content: message.content }));

      setMessages((prev) => [
        ...prev,
        { id: makeId(), role: "user", content: question, createdAt: Date.now(), source: "local" },
      ]);
      setInput("");
      setPending(true);
      setNotice(null);

      const finishLocal = (text: string) => {
        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: "assistant",
            content: text,
            createdAt: Date.now(),
            source: "local",
          },
        ]);
      };

      if (aiConfigured === false) {
        finishLocal(answerLocally(state, question).text);
        setPending(false);
        return;
      }

      try {
        const result = await askFn({
          data: { question, snapshot: buildSnapshotText(snapshot), history },
        });

        if (result.status === "ok" && result.answer.trim().length > 0) {
          setMessages((prev) => [
            ...prev,
            {
              id: makeId(),
              role: "assistant",
              content: result.answer,
              createdAt: Date.now(),
              source: "ai",
            },
          ]);
          setAiConfigured(true);
        } else if (result.status === "unconfigured") {
          setAiConfigured(false);
          setNotice({ kind: "info", message: result.message ?? "Live AI is not configured." });
          finishLocal(answerLocally(state, question).text);
        } else {
          setNotice({
            kind: "error",
            message: `${result.message ?? "The AI service is unavailable."} Showing an answer from your local records instead.`,
          });
          finishLocal(answerLocally(state, question).text);
        }
      } catch (error) {
        setNotice({
          kind: "error",
          message:
            error instanceof Error
              ? `Could not reach the AI service: ${error.message}. Showing an answer from your local records instead.`
              : "The AI service is unavailable. Showing an answer from your local records instead.",
        });
        finishLocal(answerLocally(state, question).text);
      } finally {
        setPending(false);
      }
    },
    [askFn, aiConfigured, messages, pending, snapshot, state],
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

  const clearConversation = () => {
    setMessages([]);
    setNotice(null);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-white">AI Assistant</h2>
          <p className="text-sm text-slate-400">
            Ask anything about your BODYVERSE data, body systems or how to use the app.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold",
              aiConfigured === null
                ? "border-white/10 bg-white/5 text-slate-400"
                : aiConfigured
                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-400/30 bg-amber-500/10 text-amber-300",
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                aiConfigured === null
                  ? "bg-slate-400"
                  : aiConfigured
                    ? "bg-emerald-400"
                    : "bg-amber-400",
              )}
            />
            {aiConfigured === null
              ? "Checking AI…"
              : aiConfigured
                ? "Live AI connected"
                : "Local analysis mode"}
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
          The assistant is an educational fitness and lifestyle assistant, not a doctor. It never
          diagnoses disease or predicts your future. It only uses your own records, distinguishes
          measured values from self-reported ones, and will point you to a professional for
          concerning symptoms.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Chat */}
        <div className="bv-panel flex flex-col lg:col-span-3">
          <div className="flex items-center gap-2 border-b border-white/5 px-4 py-3">
            <Sparkles className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white">BODYVERSE Assistant</span>
          </div>

          <div
            ref={scrollRef}
            className="bv-scrollbar flex-1 space-y-4 overflow-y-auto p-4"
            style={{ minHeight: "320px", maxHeight: "calc(100vh - 22rem)" }}
          >
            {showSuggestions ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 ring-1 ring-violet-400/30">
                    <Bot className="h-4 w-4 text-violet-300" />
                  </div>
                  <div className="bv-panel rounded-2xl px-4 py-3">
                    <p className="text-xs leading-relaxed text-slate-300">
                      {hasData
                        ? "Hi — I can read your own BODYVERSE records. Ask me a question, or pick one of the suggestions below."
                        : "Hi — you have not logged any days yet. Add entries in the Daily Lifestyle Log and a baseline in Body Status, then ask me about your data."}
                    </p>
                  </div>
                </div>
                <SuggestionChips onPick={(question) => void send(question)} disabled={pending} />
              </div>
            ) : (
              messages.map((message) => <MessageBubble key={message.id} message={message} />)
            )}
            {pending && <PendingBubble />}
          </div>

          {/* Notice */}
          {notice && (
            <div
              className={cn(
                "mx-4 mb-2 flex items-start gap-2 rounded-lg border p-3 text-[11px] leading-relaxed",
                notice.kind === "error"
                  ? "border-rose-400/30 bg-rose-500/10 text-rose-200"
                  : "border-cyan-400/30 bg-cyan-500/10 text-cyan-200",
              )}
            >
              {notice.kind === "error" ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{notice.message}</span>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 border-t border-white/5 p-3"
          >
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder="Ask about your sleep, activity, risks, body systems or the app…"
              className="bv-scrollbar max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={pending || input.trim().length === 0}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white transition-opacity bv-glow-cyan disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>

        {/* Side panel */}
        <div className="space-y-4">
          <div className="bv-panel p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Database className="h-4 w-4 text-cyan-400" /> Data the assistant can see
            </h3>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex justify-between gap-2">
                <span className="text-slate-400">Logged days</span>
                <span className="font-semibold text-white">{snapshot.loggedDays}</span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-slate-400">Date range</span>
                <span className="text-right font-medium text-white">
                  {snapshot.dataRange
                    ? `${formatLogDate(snapshot.dataRange.from!)} – ${formatLogDate(snapshot.dataRange.to!)}`
                    : "—"}
                </span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-slate-400">Body assessment</span>
                <span className="font-medium text-white">
                  {state.baseline ? "Recorded" : "Not recorded"}
                </span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-slate-400">Measurements</span>
                <span className="font-semibold text-white">{state.measurements.length}</span>
              </li>
              <li className="flex justify-between gap-2">
                <span className="text-slate-400">Body systems</span>
                <span className="font-semibold text-white">{snapshot.systems.length}</span>
              </li>
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              Only your own locally stored records are used. Missing values are reported as missing
              and are never invented.
            </p>
          </div>

          <div className="bv-panel p-5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-cyan-400" /> How answers are generated
            </h3>
            {aiConfigured ? (
              <p className="text-[11px] leading-relaxed text-slate-300">
                Live responses come from an LLM through a secure server function. Your API key stays
                on the server and is never sent to the browser.
              </p>
            ) : (
              <>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Live AI is not configured, so questions are answered by BODYVERSE's built-in
                  analysis of your real records. This is not a simulation of an AI — it is a
                  deterministic analysis.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  To enable live AI, set the server environment variable{" "}
                  <code className="rounded bg-white/10 px-1 py-0.5 text-cyan-300">
                    GEMINI_API_KEY
                  </code>{" "}
                  (or{" "}
                  <code className="rounded bg-white/10 px-1 py-0.5 text-cyan-300">
                    LOVABLE_API_KEY
                  </code>{" "}
                  /{" "}
                  <code className="rounded bg-white/10 px-1 py-0.5 text-cyan-300">
                    OPENAI_API_KEY
                  </code>
                  ). No key is ever requested or stored in the browser.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
