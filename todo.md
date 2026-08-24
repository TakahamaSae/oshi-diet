# Project TODO

- [x] Cloudflare D1＋R2接続方針と環境変数を整理
- [x] 無料・有料プランの機能制限モデルを設計
- [x] イベント連動目標・カウントダウンを実装
- [x] 推しカスタム設定とR2画像アップロード制限を実装
- [x] ワンタップ健康記録とD1保存を実装
- [x] イベント前・日常を色分けしたグラフを実装
- [x] YouTube連動運動タイマーとMETs目安計算を実装
- [x] 推しトレ・遠征準備モードを実装
- [x] ご褒美・予算管理と健康優先アラートを実装
- [x] 軽量コミュニティ宣言・匿名表示・通報・削除機能を実装
- [x] 健康セーフティ、プライバシー、CSVエクスポートを実装
- [x] Stripe月額・年額サブスクリプションのCheckoutとWebhookを実装
- [x] サブスクリプション状態をサーバー側で判定し機能制限を適用
- [x] スケジュール通知のHeartbeatエンドポイントを実装
- [x] Vitestテストを追加・実行
- [x] レスポンシブUIと主要導線をブラウザ確認

## Gap remediation

- [x] YouTube埋め込みプレイヤーを同画面実装し、タイマー・楽曲選択・METs計算を連動させる
- [x] 推しトレに遠征・立ちっぱなしモード、体力チェックリスト、簡易プラン生成を追加する
- [x] 目標達成ご褒美解放ロジックと食費・健康バランス警告を追加する
- [x] コミュニティ投稿の本人・管理者削除機能を追加する
- [x] 極端な目標値警告と投稿の初期非公開フローを追加する
- [x] Stripe年額Price ID・Checkout・Webhook処理を追加する
- [x] 認証後の主要導線をブラウザで検証する
- [x] 管理者が他ユーザーのコミュニティ投稿を削除できる管理導線を実装し、サーバー権限制御とVitestを追加する
- [x] 認証後に主要タブを実際に操作し、各API成功・表示崩れ・エラー状態を確認する
- [x] deleteDeclarationで投稿所有者IDを取得してから権限判定し、本人削除・管理者削除・第三者拒否をmutationレベルで検証する

## Cloudflare deployment migration

- [x] Cloudflare Pages／Workersデプロイ構成を追加する
- [x] D1/R2をBindings中心の実行環境へ切り替える
- [x] Stripe WebhookとHeartbeatのCloudflare対応を確認する
- [x] Cloudflare向けビルドとデプロイ手順を検証する

## Cloudflare Workers migration

- [x] Workers Assets用のwrangler設定とデプロイスクリプトを追加する
- [x] D1/R2 Bindingsを使うCloudflare Worker APIエントリを追加する
- [x] Stripe Webhook・認証・定時通知のWorkers互換性を確認する
- [x] Cloudflare向けの環境変数・Bindings設定手順をドキュメント化する
- [x] Cloudflare向けビルド検証を実行する

## Cloudflare-native rewrite

- [x] Workers Fetch API用の認証コンテキストを追加する
- [x] D1Database／R2Bucket Bindings用のデータアクセス層を追加する
- [x] 主要tRPC機能をWorkers APIへ移植する
- [x] Stripe Checkout／WebhookをWorkers互換にする
- [x] Cron通知をWorkers scheduled handlerへ移植する
- [x] Workers Assetsビルドとwrangler deploy設定を検証する
- [x] Workers専用の認証コンテキストを実装し、auth.meと保護APIを検証する
- [x] Heartbeat依存を整理し、残り日数文面と休息判定を含むscheduled通知へ正式移植する
- [x] Workers定時通知の残り日数メッセージ生成を単体テストする
- [x] D1応答遅延時のホーム永久スピナーを防ぎ、再試行または空状態を表示する
- [x] Workers環境でauth.meと保護APIを呼ぶ検証コードを追加する
- [x] Workers版Stripe Webhookとscheduled通知の結合検証を追加する
- [x] worker/dailyCheer.test.tsをVitest対象として実行確認する
- [x] D1遅延時に明示的な空状態または再試行ボタンを表示し、ブラウザ確認する
- [x] 主要タブの代表API成功・失敗動作を実操作で確認する
- [x] 旧Heartbeat通知経路とCloudflare scheduledの役割を整理する
- [x] Workers経由でauth.meとprotected APIを呼ぶ結合テストを追加する
- [x] Workers版Stripe Webhookとscheduled通知の結合テストを追加する
- [x] D1遅延時専用の空状態または再試行ボタンをUIへ追加し、ブラウザ確認する
- [x] 主要タブで代表mutation/queryの成功・失敗動作を実操作で確認する
- [x] 旧Heartbeat経路とCloudflare scheduledの役割分担を文書化し、不要経路を整理する
- [x] Windows環境でpnpm exec vite buildを実行し、dist\publicを生成する
- [x] dist\public生成後にwrangler deploy --dry-runを再実行する

## Cloudflare deploy date fix

- [x] wrangler.jsoncのcompatibility_dateをCloudflareが受け付ける過去日付へ変更する
- [x] Windows側でwrangler deploy --dry-runとwrangler deployを再実行する

## Cloudflare Workers compatibility fix

- [x] WorkerバンドルからExpress body-parser／raw-body／iconv-lite依存を除去する
- [x] Stripe Webhook raw bodyをRequest.arrayBufferで取得するWorkers互換処理へ変更する
- [x] 修正をWindows側へ反映して再デプロイする

## Cloudflare Workers DOMParser compatibility fix

- [x] Workerバンドルに含まれるAWS SDK XML依存を特定する
- [x] Workers用R2アダプターをAWS SDK非依存の実装へ分離する
- [x] Node/Express用R2実装を別モジュールへ分離し、既存メディア処理を維持する
- [x] R2 Bindings操作のVitest回帰テストを追加する
- [x] DOMParser未定義を含まないwrangler deploy --dry-runを検証する
- [x] Windows側へ修正を反映して本番デプロイを再実行する
- [x] デプロイ後に/api/healthとStripe Webhook設定を確認する（/api/healthとWebhook配信のHTTP 200を確認済み）
- [x] Cloudflare WorkerへSTRIPE_WEBHOOK_SECRETを登録し、Stripe Webhookを2xxへ修正する
- [x] 非同期署名検証修正を最新ファイルへ反映してWorkerを再デプロイする
- [x] Stripeの現在のWebhook送信先の署名シークレットをCloudflare Workerへ再登録する
- [x] Cloudflare WorkerへSTRIPE_SECRET_KEYを登録し、Stripe SDKのapiKey未設定エラーを解消する
- [x] WorkerのStripe署名検証をconstructEventAsyncへ変更し、SubtleCryptoProviderエラーを解消する

## Customization and legal information

- [x] ユーザーが選べる複数のかわいいカラーテーマを追加する（8種類）
- [x] 文字サイズ・フォント・表示密度を設定できるUIを追加する
- [x] ログインユーザーの表示設定をサーバーへ保存し、再訪時に復元する
- [x] Cloudflare本番D1へserver/d1-migration-display-preferences.sqlを一度だけ適用する
- [x] 特商法に基づく表記・利用規約・プライバシーポリシーのページ枠と案内を追加する
- [x] 特商法ページの販売者名・所在地・電話番号を請求時開示方式へ更新する
- [x] Plus月額480円・年額4,800円、解約方法、返金条件を特商法ページへ反映する
- [x] ご意見・不具合報告・販売者情報の開示請求の案内と問い合わせメールを追加する
- [x] カスタマイズ設定と法務ページのVitestを追加し、ブラウザ表示を確認する

## Landing UX and brand redesign

- [x] Landingの「無料ではじめる」クリック経路を修正し、認証開始または案内が表示されるようにする
- [ ] 最新UIと独自メール認証WorkerをWindows側へ反映してCloudflareへ再デプロイする
- [ ] Cloudflare D1へ独自認証用users・auth_attemptsテーブルとパスワード列を追加する
- [x] Landingを推し活ダイエット固有のブランド表現へ再設計する
- [x] 無料開始ボタンのクリック・Enter・Space操作を実動作テストし、認証遅延時のLanding表示とUIビルドを確認する
- [ ] 本番WorkerへJWT_SECRETを登録し、独自登録・ログイン・ログアウトを実際のブラウザで確認する

## Reference-inspired product UI redesign

- [x] 参照イメージの要素を要件化し、ハート中心ではない大人向けモチーフへ整理する
- [x] ユーザーの推し画像・名前・推しカラーを主役にしたアプリシェルへ再構成する
- [x] ホーム、記録、推し、推しトレ、予算、コミュニティ、設定の導線を機能に合わせて再設計する
- [x] 無料開始CTA・主要タブ・モバイル表示を実動作テストし、既存機能を壊していないことを確認する
- [x] ユーザーのtheme_colorを主要ヘッダー・ナビ・カード強調色・CTAへ反映し、固定violet依存を減らす
- [x] 未認証の公開Landingが認証API待ちで長時間スピナーに隠れないよう表示条件を改善する
- [x] ホーム・記録・推し設定・推しトレ・予算・コミュニティ・プランの各タブを再設計し、変更内容をブラウザ確認する
- [x] 主要タブのクリック遷移と主要操作をUIテストで検証し、モバイル表示を確認する
- [x] 認証後の各主要タブに機能固有の情報設計・代表操作のUI変更を追加する
- [x] 主要タブごとの代表操作をUIテストまたは実ブラウザ確認で検証する
- [x] 認証後画面の主要タブをモバイル幅で確認し、下部ナビと本文の崩れを記録する
- [x] 認証後画面7主要タブのモバイル確認結果をドキュメント化し、下部ナビ・本文崩れの有無を記録する
- [x] CustomizePanelのReact DOMテストで発生したReact未定義エラーを修正する
- [x] 推し設定パネルに残るハートアイコンをチケット・チェック表現へ置換する
- [x] CustomizePanelの固定violetアイコン色を推しカラー／テーマ変数へ統一する
- [x] Manus認証を前提にCloudflare本番手順から不要な独自OAuth設定を切り分ける
- [x] Worker OAuth用usersテーブルとJWT_SECRETがManus認証運用で必要か、実装と手順書の整合を確認する

## Independent account authentication migration

- [x] ユーザー向け登録・ログイン画面をManus OAuthなしで提供する
- [x] Cloudflare D1へ独自アカウント用メールアドレス・パスワードハッシュ・認証日時の安全な保存領域を追加する
- [x] パスワードを平文保存せず、Workers互換のハッシュ化と照合を実装する
- [x] HttpOnly・Secure・SameSite属性付きセッションCookieとログアウトを実装する
- [x] 未ログイン時のLanding CTAを独自登録・ログイン導線へ切り替える
- [x] 独自認証ユーザーを既存の健康記録・推し設定・予算・コミュニティ機能へ接続する
- [x] 認証エラー、重複メール、入力検証、総当たり抑制のテストを追加する
- [x] Cloudflare本番D1 migrationと独自認証のデプロイ手順を更新する
- [x] 独自認証画面のReact名前空間と既存Landing/UIコンプライアンステストの回帰を修正する
- [x] 独自認証で既存メールアドレスの再登録を拒否する409レスポンスをWorkerテストで検証する

## Registration HTML response regression

- [x] 新規登録APIがHTMLを返す場合でも画面に英語のJSON解析エラーを出さず、日本語の案内を表示する
- [x] Cloudflare Workerで/api/auth/registerがJSONを返すルートへ確実に到達することをテストする
- [x] 最新dry-runまたはCloudflare本番WorkerのPOST /api/auth/register応答がapplication/jsonである証拠を確認する
- [x] 実Workerでauth routeを確認する回帰手順をドキュメント化する
- [x] Cloudflare手順書のD1・R2コマンド例を実リソース名に合わせて更新する

## D1 migration duplicate-column recovery

- [x] passwordHash/passwordSaltが既に存在するD1でも止まらない独自認証差分SQLへ修正する
- [x] auth_attemptsとメール一意制約だけを安全に追加する再実行手順を確認する
- [x] server/d1-migration-local-auth-existing.sqlをSQLite/D1相当環境へ実適用し、auth_attemptsとidx_users_emailの作成成功を確認する
- [ ] ユーザーのCloudflare D1 oshi-dietで補完migrationの成功結果を確認する

## Production auth version mismatch

- [ ] 公開Workerと静的アセットを同じ最新ビルドで再デプロイし、/api/auth/registerのJSON応答を確認する
- [x] Cloudflare Workers Assetsの/auth・未知SPAパスを明示的にindex.htmlへフォールバックし、1101を防止する
- [x] 未知SPAパス（/foo）もindex.htmlへフォールバックするWorker回帰テストを追加する
- [ ] 最新修正を本番へ反映後、/authと/fooで1101が解消した実レスポンスを確認する
