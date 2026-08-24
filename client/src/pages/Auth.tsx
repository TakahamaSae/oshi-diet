import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Loader2, Ticket } from "lucide-react";
import { usePageMeta } from "@/lib/seo";

const PASSWORD_MIN_LENGTH = 8;

type Mode = "login" | "register";

type AuthResponse = { user?: unknown; error?: string };
const AUTH_API_UNAVAILABLE_MESSAGE = "認証サーバーに接続できませんでした。公開Workerが最新版か確認してから、もう一度お試しください。";

async function readAuthResponse(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) throw new Error(AUTH_API_UNAVAILABLE_MESSAGE);
  try {
    return await response.json() as AuthResponse;
  } catch {
    throw new Error(AUTH_API_UNAVAILABLE_MESSAGE);
  }
}

export default function Auth() {
  usePageMeta({
    title: "オンボーディング",
    description: "推し活ダイエットの登録・ログインページです。",
    path: "/onboarding",
    noindex: true,
  });
  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === "register";
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    if (isRegister && password !== confirmation) {
      setMessage("パスワードが一致していません。");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(isRegister ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = await readAuthResponse(response);
      if (!response.ok) throw new Error(payload.error ?? "認証に失敗しました。");
      window.location.href = "/";
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "認証に失敗しました。時間をおいてお試しください。");
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="min-h-screen bg-[var(--theme-page)] px-5 py-6 text-slate-900">
    <header className="mx-auto flex max-w-5xl items-center justify-between border-b border-[var(--theme-border)] pb-5">
      <a href="/" className="flex items-center gap-3" aria-label="推し活ダイエットのトップへ戻る">
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[var(--theme-primary-strong)] text-white shadow-sm"><Ticket size={19} /></span>
        <span><span className="block text-[10px] font-bold uppercase tracking-[0.26em] text-[var(--theme-primary-strong)]">oshi / me / everyday</span><span className="block text-lg font-bold">推し活ダイエット</span></span>
      </a>
      <a href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--theme-primary-strong)]"><ArrowLeft size={15} />戻る</a>
    </header>

    <main className="mx-auto grid max-w-5xl gap-8 py-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:py-20">
      <section>
        <p className="text-sm font-bold tracking-[0.18em] text-[var(--theme-primary-strong)]">MY OSHI NOTE</p>
        <h1 className="mt-4 text-4xl font-black leading-tight tracking-[-0.05em] sm:text-5xl">推しに会う準備を、<span className="text-[var(--theme-primary-strong)]">今日から。</span></h1>
        <p className="mt-5 max-w-md text-sm leading-7 text-slate-600">登録はメールアドレスとパスワードだけ。Manusのアカウントを新しく作る必要はありません。</p>
        <div className="mt-7 grid gap-3 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-1">
          <p className="rounded-2xl bg-white/80 p-4">イベントまでのカウントダウン</p>
          <p className="rounded-2xl bg-white/80 p-4">体重・睡眠・気分・水分の記録</p>
          <p className="rounded-2xl bg-white/80 p-4">推しカラーで整える習慣ノート</p>
        </div>
      </section>

      <Card className="border-0 bg-white/90 shadow-[0_20px_60px_rgba(164,73,111,0.12)]">
        <CardHeader className="space-y-5 p-7 pb-4 sm:p-9 sm:pb-5">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--theme-soft)] p-1" role="tablist" aria-label="認証方法">
            <button type="button" role="tab" aria-selected={isRegister} onClick={() => { setMode("register"); setMessage(""); }} className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${isRegister ? "bg-white text-[var(--theme-primary-strong)] shadow-sm" : "text-slate-500"}`}>新しく登録</button>
            <button type="button" role="tab" aria-selected={!isRegister} onClick={() => { setMode("login"); setMessage(""); }} className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${!isRegister ? "bg-white text-[var(--theme-primary-strong)] shadow-sm" : "text-slate-500"}`}>ログイン</button>
          </div>
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--theme-primary-strong)]">{isRegister ? "START YOUR NOTE" : "WELCOME BACK"}</p><CardTitle className="mt-2 text-2xl">{isRegister ? "推し活ノートをはじめる" : "おかえりなさい"}</CardTitle><p className="mt-2 text-sm leading-6 text-slate-500">{isRegister ? "無料で登録して、会いに行く日までの一歩を残しましょう。" : "続きから、今日のコンディションを記録しましょう。"}</p></div>
        </CardHeader>
        <CardContent className="p-7 pt-2 sm:p-9 sm:pt-3">
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2"><Label htmlFor="auth-email">メールアドレス</Label><Input id="auth-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></div>
            <div className="space-y-2"><Label htmlFor="auth-password">パスワード</Label><Input id="auth-password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} required minLength={PASSWORD_MIN_LENGTH} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} placeholder={`${PASSWORD_MIN_LENGTH}文字以上`} /><p className="text-xs text-slate-400">{PASSWORD_MIN_LENGTH}〜128文字で入力してください。</p></div>
            {isRegister && <div className="space-y-2"><Label htmlFor="auth-confirmation">パスワード（確認）</Label><Input id="auth-confirmation" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} maxLength={128} value={confirmation} onChange={event => setConfirmation(event.target.value)} placeholder="もう一度入力" /></div>}
            {message && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm leading-6 text-rose-700">{message}</p>}
            <Button type="submit" disabled={submitting} className="h-12 w-full rounded-xl bg-[var(--theme-primary-strong)] text-white hover:bg-[var(--theme-primary-strong)]">{submitting ? <Loader2 className="animate-spin" size={17} /> : null}{submitting ? "確認中…" : isRegister ? "無料で登録する" : "ログインする"}</Button>
          </form>
          <p className="mt-5 text-center text-xs leading-5 text-slate-400">登録することで、利用規約とプライバシーポリシーに同意したものとします。</p>
        </CardContent>
      </Card>
    </main>
  </div>;
}
