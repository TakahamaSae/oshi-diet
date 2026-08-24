import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type Density, type FontFamily, type FontSize, useTheme } from "@/contexts/ThemeContext";
import { FONT_FAMILY_META, THEME_PRESET_META, THEME_PRESETS } from "../../../shared/displayPreferences";
import { Check, Cloud, Loader2, Sparkles, Ticket } from "lucide-react";
import type { ChangeEvent } from "react";

type Profile = { oshiname?: string; theme_color?: string; cheer_text?: string };

type CustomizePanelProps = {
  profile?: Profile;
  oshiname: string;
  color: string;
  cheer: string;
  uploading: boolean;
  iconUrl: string;
  backgroundEnabled: boolean;
  lifeMode: "goal" | "maintenance";
  beforePhotoUrl: string;
  afterPhotoUrl: string;
  setOshiname: (value: string) => void;
  setColor: (value: string) => void;
  setCheer: (value: string) => void;
  setBackgroundEnabled: (value: boolean) => void;
  setLifeMode: (value: "goal" | "maintenance") => void;
  onUpload: (file?: File) => void;
  onUploadBefore: (file?: File) => void;
  onUploadAfter: (file?: File) => void;
  onSave: () => void;
  saving: boolean;
};

const presets = THEME_PRESETS.map(id => ({ id, ...THEME_PRESET_META[id] }));
const fonts = Object.entries(FONT_FAMILY_META).map(([id, meta]) => ({ id: id as FontFamily, ...meta }));

export default function CustomizePanel({ profile, oshiname, color, cheer, uploading, iconUrl, backgroundEnabled, lifeMode, beforePhotoUrl, afterPhotoUrl, setOshiname, setColor, setCheer, setBackgroundEnabled, setLifeMode, onUpload, onUploadBefore, onUploadAfter, onSave, saving }: CustomizePanelProps) {
  const { preset, fontFamily, fontSize, density, setPreferences } = useTheme();
  const handleFile = (event: ChangeEvent<HTMLInputElement>) => onUpload(event.target.files?.[0]);
  const handleBeforeFile = (event: ChangeEvent<HTMLInputElement>) => onUploadBefore(event.target.files?.[0]);
  const handleAfterFile = (event: ChangeEvent<HTMLInputElement>) => onUploadAfter(event.target.files?.[0]);

  return <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
    <Card className="border-0 bg-white shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="text-[var(--theme-primary)]" />画面の雰囲気を選ぶ</CardTitle><p className="text-sm text-slate-500">気分や推し色に合わせて、いつでも変更できます。設定はこの端末にも保存されます。</p></CardHeader>
      <CardContent className="space-y-7">
        <div><p className="text-sm font-semibold text-slate-700">カラーテーマ</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{presets.map(item => <button key={item.id} type="button" onClick={() => setPreferences({ preset: item.id })} className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[.98] ${preset === item.id ? "border-2 border-[var(--theme-primary)] bg-[var(--theme-soft)]" : "border-slate-100 bg-white hover:border-slate-200"}`}><span className="h-10 w-10 shrink-0 rounded-2xl shadow-inner" style={{ background: `linear-gradient(135deg, ${item.color}, ${item.soft})` }} /><span><b className="block text-sm text-slate-800">{item.name}</b><small className="text-xs text-slate-500">{item.note}</small></span>{preset === item.id && <span className="ml-auto text-xs font-bold text-[var(--theme-primary-strong)]">選択中</span>}</button>)}</div></div>
        <div><p className="text-sm font-semibold text-slate-700">文字の雰囲気</p><div className="mt-3 grid gap-3 sm:grid-cols-3">{fonts.map(item => <button key={item.id} type="button" onClick={() => setPreferences({ fontFamily: item.id })} className={`rounded-2xl border p-3 text-left transition ${fontFamily === item.id ? "border-[var(--theme-primary)] bg-[var(--theme-soft)]" : "border-slate-100 bg-white hover:border-slate-200"}`}><b className="block text-sm text-slate-800">{item.name}</b><span className="mt-1 block text-xs text-slate-500">{item.sample}</span></button>)}</div></div>
        <div className="grid gap-5 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">文字サイズ<select value={fontSize} onChange={event => setPreferences({ fontSize: event.target.value as FontSize })} className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="small">小さめ</option><option value="standard">標準</option><option value="large">大きめ</option></select></label><label className="text-sm font-semibold text-slate-700">表示密度<select value={density} onChange={event => setPreferences({ density: event.target.value as Density })} className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="relaxed">ゆったり</option><option value="standard">標準</option><option value="compact">コンパクト</option></select></label></div>
        <div className="rounded-2xl bg-[var(--theme-soft)] p-4 text-sm leading-6 text-slate-600"><b className="text-slate-800">見やすさのために</b><br />健康記録や料金表示は、どのテーマでも読みやすいコントラストを保ちます。色だけで状態を伝えない設計です。</div>
      </CardContent>
    </Card>
    <Card className="border-0 bg-white shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><Ticket className="text-[var(--theme-primary)]" />推しカスタム</CardTitle><p className="text-sm text-slate-500">推しの存在を、毎日の画面にそっと。</p></CardHeader>
      <CardContent className="space-y-5"><Field label="推しの名前"><Input value={oshiname || profile?.oshiname || ""} onChange={event => setOshiname(event.target.value)} placeholder="例：〇〇くん" /></Field><Field label="推しカラー（アクセント）"><div className="flex gap-3"><Input type="color" className="h-10 w-16 p-1" value={color || profile?.theme_color || "#db5a82"} onChange={event => setColor(event.target.value)} /><Input value={color || profile?.theme_color || "#db5a82"} onChange={event => setColor(event.target.value)} /></div><p className="mt-2 text-xs text-slate-400">選んだテーマと組み合わせて、推しカラーを記録できます。</p></Field><Field label="応援セリフ"><Textarea value={cheer || profile?.cheer_text || ""} onChange={event => setCheer(event.target.value)} rows={4} placeholder="例：今日も頑張ったね。" /></Field><Field label="推し画像（R2保存）"><Input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={handleFile} />{iconUrl && <img src={iconUrl} alt="アップロードした推し画像" className="mt-3 h-28 w-28 rounded-2xl object-cover shadow-sm" />}<p className="text-xs text-slate-400">サーバー側で枚数・容量を制限し、EXIFを除去してWebP化します。</p>{iconUrl && <label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={backgroundEnabled} onChange={event => setBackgroundEnabled(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-[var(--theme-primary-strong)]" />この画像をアプリ全体の背景に設定する</label>}</Field><Field label="生活モード"><div className="grid grid-cols-2 gap-3"><button type="button" onClick={() => setLifeMode("goal")} className={`rounded-xl border p-3 text-left text-sm transition ${lifeMode === "goal" ? "border-[var(--theme-primary)] bg-[var(--theme-soft)] font-semibold text-[var(--theme-primary-strong)]" : "border-slate-100 bg-white text-slate-600"}`}>目標モード<br /><span className="text-xs font-normal text-slate-400">イベントに向けて頑張る時期</span></button><button type="button" onClick={() => setLifeMode("maintenance")} className={`rounded-xl border p-3 text-left text-sm transition ${lifeMode === "maintenance" ? "border-sky-400 bg-sky-50 font-semibold text-sky-700" : "border-slate-100 bg-white text-slate-600"}`}><Cloud size={14} className="inline" /> メンテナンスモード<br /><span className="text-xs font-normal text-slate-400">イベント後、無理せずキープする時期</span></button></div></Field><Button data-testid="custom-save" onClick={onSave} disabled={saving} className="w-full bg-[var(--theme-primary-strong)] hover:bg-[var(--theme-primary-strong)]">{saving ? <Loader2 className="animate-spin" /> : <Check size={16} />} 保存する</Button></CardContent>
    </Card>
    <Card className="border-0 bg-white shadow-sm xl:col-span-2">
      <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="text-[var(--theme-primary)]" />ビフォーアフター（未来の自分ビジュアル）</CardTitle><p className="text-sm text-slate-500">スタート写真といまの写真を並べて、変化を自分の目で確かめられます。写真はあなた自身がアップロードしたものだけが使われます。</p></CardHeader>
      <CardContent><div className="grid gap-5 sm:grid-cols-2"><Field label="スタート写真"><Input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={handleBeforeFile} />{beforePhotoUrl && <img src={beforePhotoUrl} alt="スタート時の写真" className="mt-3 aspect-[3/4] w-full rounded-2xl object-cover shadow-sm" />}</Field><Field label="いまの写真"><Input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={handleAfterFile} />{afterPhotoUrl && <img src={afterPhotoUrl} alt="いまの写真" className="mt-3 aspect-[3/4] w-full rounded-2xl object-cover shadow-sm" />}</Field></div><p className="mt-4 text-xs text-slate-400">体型の比較を目的としたものではなく、自分のペースの積み重ねを見るための機能です。無理な比較や自己否定にはつなげないでくださいね。保存ボタンで反映されます。</p></CardContent>
    </Card>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium text-slate-700">{label}<div className="mt-2">{children}</div></label>; }
