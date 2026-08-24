import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import LegalFooter from "@/components/LegalFooter";
import { ArrowLeft, Mail, ShieldCheck, Ticket } from "lucide-react";
import { Link, useRoute } from "wouter";
import { SUPPORT_EMAIL } from "../../../shared/productInfo";
import { usePageMeta } from "@/lib/seo";

type Section = "terms" | "privacy" | "commerce" | "contact";

const pageMeta: Record<Section, { title: string; eyebrow: string }> = {
  terms: { title: "利用規約", eyebrow: "TERMS OF SERVICE" },
  privacy: { title: "プライバシーポリシー", eyebrow: "PRIVACY POLICY" },
  commerce: { title: "特商法に基づく表記", eyebrow: "LEGAL INFORMATION" },
  contact: { title: "ご意見・不具合・開示請求", eyebrow: "CONTACT & REQUESTS" },
};

export default function LegalPage() {
  const [, params] = useRoute<{ section: string }>("/legal/:section");
  const section = (params?.section ?? "contact") as Section;
  const meta = pageMeta[section] ?? pageMeta.contact;
  usePageMeta({
    title: meta.title,
    description: `推し活ダイエットの${meta.title}です。`,
    path: `/legal/${section}`,
  });

  return <div className="min-h-screen bg-[var(--theme-page)] text-slate-900"><header className="border-b border-[var(--theme-border)] bg-white/80"><div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-5"><Link href="/" className="flex items-center gap-3"><span className="grid h-9 w-9 rotate-[-6deg] place-items-center rounded-2xl bg-[var(--theme-primary)] text-white shadow-[3px_3px_0_var(--theme-border)]"><Ticket size={17} /></span><b>推し活ダイエット</b></Link><Link href="/"><Button variant="outline" size="sm"><ArrowLeft size={15} />アプリへ戻る</Button></Link></div></header><main className="mx-auto max-w-4xl px-5 py-12"><p className="text-xs font-bold tracking-[0.2em] text-[var(--theme-primary-strong)]">{meta.eyebrow}</p><h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{meta.title}</h1><p className="mt-3 text-sm text-slate-500">最終更新：2026年8月23日</p><Card className="mt-8 border-0 bg-white shadow-sm"><CardContent className="prose prose-slate max-w-none p-7 text-sm leading-7 sm:p-10">{section === "terms" && <Terms />}{section === "privacy" && <Privacy />}{section === "commerce" && <Commerce />}{section === "contact" && <Contact />}</CardContent></Card></main><LegalFooter /></div>;
}

function Terms() { return <><h2>1. サービスについて</h2><p>「推し活ダイエット」は、イベントまでの目標、健康記録、運動習慣、推し活メモを管理するためのWebサービスです。本サービスは医療行為、診断、治療、栄養指導を提供するものではありません。体調に不安がある場合や、食事・運動に関する重要な判断を行う場合は、医療専門職へ相談してください。</p><h2>2. アカウントと利用者の責任</h2><p>利用者は、自分のアカウントを適切に管理し、第三者に貸与・譲渡しないものとします。登録情報に変更がある場合は、利用者自身で更新してください。未成年者が利用する場合は、保護者の同意を得てください。</p><h2>3. Plusプランと支払い</h2><p>有料のPlusプランは、申込画面に表示される料金、契約期間、更新条件に従います。決済はStripeを通じて処理され、当サービスがカード情報全体を保持することはありません。解約・更新停止の方法は、購入画面またはお問い合わせ窓口に案内します。デジタルサービスの性質上、提供開始後の返金条件は申込画面および特商法に基づく表記を確認してください。</p><h2>4. コミュニティ</h2><p>他者の個人情報、第三者の権利を侵害する画像・文章、誹謗中傷、危険な減量を促す内容、広告・勧誘は禁止します。違反投稿は非表示、削除、利用制限の対象となることがあります。</p><h2>5. 免責と変更</h2><p>本サービスは、健康上の成果やイベント参加結果を保証するものではありません。メンテナンスや外部サービス障害により一時的に利用できない場合があります。規約を変更する場合は、変更内容と適用日を本ページに掲載します。</p><h2>6. お問い合わせ</h2><p>規約に関する質問は、<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>までご連絡ください。</p></>; }

function Privacy() { return <><h2>1. 取得する情報</h2><p>ログイン識別子、表示名、メールアドレス、イベント情報、健康記録（体重・体脂肪・睡眠・水分・気分など）、推し活メモ、アップロード画像、運動・支出・コミュニティ投稿、決済状態を取得します。入力する情報は必要最小限にし、公開投稿には体重・写真・個人情報を書かないでください。</p><h2>2. 利用目的</h2><p>アカウント認証、記録の保存と表示、イベントカウントダウン、プラン制限、画像保存、コミュニティの安全対策、決済・契約管理、問い合わせ対応、障害調査、サービス改善のために利用します。</p><h2>3. 委託・外部サービス</h2><p>認証、ホスティング・データベース・画像保存にはCloudflare（Workers、D1、R2）を利用します。決済にはStripeを利用します。アクセス解析を有効にする場合は、解析サービスの提供者・取得項目・オプトアウト方法を本ページへ反映します。</p><h2>4. 保存期間と削除</h2><p>利用目的に必要な期間保存し、アカウント削除や法令上の保存義務がなくなった場合は、合理的な期間内に削除または匿名化します。削除、訂正、開示などの請求は、本人確認に必要な情報を添えてお問い合わせください。</p><h2>5. 安全管理</h2><p>通信の暗号化、認証、サーバー側のプラン制限、R2への直接的なアクセス制限など、合理的な安全管理措置を講じます。ただし、インターネット上の送信や第三者サービスに絶対的な安全を保証するものではありません。</p><h2>6. 窓口</h2><p>個人情報に関するご連絡は、<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>へお願いします。</p></>; }

function Commerce() { return <><div className="not-prose mb-7 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><ShieldCheck className="mt-0.5 shrink-0" size={18} /><p><b>公開前の確認が必要です。</b>販売者名・所在地・電話番号は請求時開示方式で案内していますが、この方式を利用できる条件と開示方法は販売形態により異なります。有料プランの販売開始前に、実際の販売者情報を遅滞なく開示できる体制と、表示内容を専門家または所管窓口へ確認してください。</p></div><h2>販売業者</h2><p>販売者名・所在地・電話番号：消費者から請求があった場合、遅滞なく電子メール等の方法で開示します。開示請求は、下記のお問い合わせ先へ件名に「販売者情報の開示請求」と記載してお送りください。</p><p>お問い合わせ先：<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p><h2>販売価格</h2><p>推し活ダイエット Plusは月額480円（税込）または年額4,800円（税込）です。申込時には、選択したプラン、契約期間、次回更新日を購入画面で確認してください。</p><h2>支払方法・支払時期</h2><p>クレジットカード等、Stripeの購入画面に表示される支払方法を利用します。支払時期は各決済手段の規約および購入画面の表示に従います。</p><h2>提供時期</h2><p>決済完了後、アカウントへPlus機能を反映します。外部サービス障害などで反映されない場合はお問い合わせください。</p><h2>解約・返金</h2><p>解約は、次回更新日の24時間前までに、<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>へ件名「Plus解約」としてご連絡ください。本人確認後、次回更新分から課金を停止します。解約後も、すでに支払済みの期間の終了まではPlus機能を利用できます。</p><p>デジタルサービスの性質上、決済完了後の自己都合による日割り返金は行いません。ただし、当サービスの不具合により有料機能をまったく利用できなかった場合、重複決済が発生した場合、または法令上返金が必要となる場合は、状況を確認のうえ個別に対応します。返金相談は、決済日時、登録メールアドレス、決済識別情報を添えてお問い合わせください。</p><h2>動作環境</h2><p>最新版の主要ブラウザを推奨します。通信料金は利用者の負担です。</p></>; }

function Contact() { return <><div className="not-prose rounded-2xl bg-[var(--theme-soft)] p-6"><p className="flex items-center gap-2 font-semibold text-slate-800"><Mail size={18} className="text-[var(--theme-primary-strong)]" />お問い合わせ窓口</p><a className="mt-2 block text-lg font-bold text-[var(--theme-primary-strong)] underline underline-offset-4" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></div><h2>ご意見・改善提案</h2><p>使いにくい点、追加してほしい機能、テーマや文字設定へのご希望をお知らせください。件名に「ご意見」と記載し、可能であれば利用端末・ブラウザ・発生画面を添えてください。</p><h2>不具合報告</h2><p>件名に「不具合」と記載し、発生日時、操作手順、表示されたメッセージ、再現頻度をお知らせください。パスワード、決済カード情報、推し画像などの機微情報は送らないでください。</p><h2>販売者情報の開示請求</h2><p>特定商取引法その他の法令に基づき販売者情報の開示を求める場合は、件名に「販売者情報の開示請求」と記載し、請求理由、対象サービス、連絡可能なメールアドレスを明記してください。必要に応じて本人確認をお願いする場合があります。請求への対応は法令に従い、合理的な期間内に行います。</p><h2>返信について</h2><p>内容によっては返信まで数営業日いただく場合があります。すべてのご連絡に返信できるとは限りません。緊急の健康相談や医療相談は、医療機関または公的相談窓口へご相談ください。</p></>; }
