import React from "react";
import { SUPPORT_EMAIL } from "../../../shared/productInfo";
import { Link } from "wouter";

export default function LegalFooter() {
  return <footer className="mx-auto mt-10 w-full max-w-7xl border-t border-[var(--theme-border)] px-5 py-8 text-xs leading-6 text-slate-500">
    <div className="flex flex-wrap gap-x-5 gap-y-2"><Link href="/legal/terms">利用規約</Link><Link href="/legal/privacy">プライバシーポリシー</Link><Link href="/legal/commerce">特商法に基づく表記</Link><Link href="/legal/contact">ご意見・不具合・開示請求</Link></div>
    <p className="mt-3">運営・お問い合わせ：<a className="underline underline-offset-2" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
  </footer>;
}
