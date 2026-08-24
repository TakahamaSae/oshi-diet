# Cloudflare Workers デプロイ手順

このプロジェクトは、Reactの静的アセットをWorkers Assetsで配信し、APIを同じWorkerで処理する構成です。D1は`DB`、R2は`MEDIA_BUCKET`というBindings名で参照します。今回の実リソース名は、D1が`oshi-diet`、R2が`oshi-diet-user-media`です。Wranglerの設定ファイルにあるデータベースID、データベース名、バケット名は、実際に作成したCloudflareリソースと一致させてください。

## 1. Wranglerへログイン

```bash
pnpm exec wrangler login
```

## 2. 設定ファイルを更新

`wrangler.jsonc`の次の項目を実リソースへ置き換えます。

```jsonc
{
  "database_name": "oshi-diet",
  "database_id": "実際のD1データベースID",
  "bucket_name": "oshi-diet-user-media"
}
```

`database_id`や`bucket_name`をチャットや公開リポジトリへ貼り付ける必要はありません。バケット名は公開情報になり得ますが、アカウントID・APIトークン・R2 Secret Access Keyは秘密情報として扱ってください。

## 3. D1スキーマを適用

最初の適用は、実データを削除するSQLを含めないスキーマファイルを使ってください。既存データがある場合は、必ずバックアップと差分確認を行います。

```bash
pnpm exec wrangler d1 execute oshi-diet --remote --file=server/d1-schema.sql
```

## 4. 既存D1へ表示設定カラムを追加

今回追加したテーマ・フォント・文字サイズ・表示密度をログインユーザーごとに保存するため、既存D1には一度だけ差分SQLを適用します。バックアップと現在のスキーマ確認後、WindowsのPowerShellで実行してください。

```powershell
pnpm exec wrangler d1 execute oshi-diet --remote --file=server/d1-migration-display-preferences.sql
```

`server/d1-schema.sql`を新規D1へ適用する場合は、この差分SQLを別途実行する必要はありません。既存D1に同じ差分SQLを二度適用しないでください。

Cloudflare Workerがアプリ内ユーザーを参照するため、`users`テーブルを既存D1へ一度だけ追加します。独自認証では`openId`に`local:`から始まる内部識別子を保存します。

```powershell
pnpm exec wrangler d1 execute oshi-diet --remote --file=server/d1-migration-worker-auth.sql
```

既に同名の`users`テーブルがある場合は、先に`PRAGMA table_info(users);`で`openId`、`name`、`email`、`loginMethod`、`role`、`createdAt`、`updatedAt`、`lastSignedIn`の列を確認し、不足列がある場合だけ安全な差分を作成してください。続けて、メール・パスワード認証用の列と試行回数制限テーブルを一度だけ追加します。

```powershell
pnpm exec wrangler d1 execute oshi-diet --remote --file=server/d1-migration-local-auth.sql
```

新規D1では、上の2つのmigrationをこの順番で実行してください。既存D1で`duplicate column name: passwordHash`または`passwordSalt`が表示された場合、その列はすでに追加済みです。`server/d1-migration-local-auth.sql`を再実行せず、列追加を含まない補完migrationだけを実行します。

```powershell
pnpm exec wrangler d1 execute oshi-diet --remote --file=server/d1-migration-local-auth-existing.sql
```

いずれのmigrationもパスワードを平文保存せず、既存ユーザーの行を削除しません。

## 5. Workers Secretsを設定

Stripeキーはソースコードや`wrangler.jsonc`へ書かず、Secretとして登録します。

```bash
pnpm exec wrangler secret put STRIPE_SECRET_KEY
pnpm exec wrangler secret put STRIPE_WEBHOOK_SECRET
pnpm exec wrangler secret put STRIPE_PLUS_MONTHLY_PRICE_ID
pnpm exec wrangler secret put STRIPE_PLUS_YEARLY_PRICE_ID
```

## 6. 独自メール・パスワード認証を有効化

公開サイトの登録・ログイン画面は`/auth`で提供し、ユーザーはManusのアカウントを作らずに、メールアドレスと8〜128文字のパスワードだけで利用を開始できます。Cloudflare Workerは、パスワードをPBKDF2（SHA-256、ランダムsalt）でハッシュ化してD1へ保存し、署名済みのHttpOnlyセッションCookieを発行します。パスワード自体は保存しません。

セッションCookieの署名に使う`JWT_SECRET`は、このアプリ専用の32文字以上のランダム値です。ManusのパスワードやAPIキーではありません。値を変更すると既存セッションが無効になります。

```powershell
pnpm exec wrangler secret put JWT_SECRET
```

この独自認証では、`VITE_APP_ID`、`OAUTH_SERVER_URL`、Manus OAuthのcallback URLをユーザー登録のために設定する必要はありません。既存の`/api/oauth/callback`実装は旧ユーザー移行用の互換経路として残っていますが、画面上の登録・ログイン導線からは外しています。

Secretとmigrationの適用後は、公開サイトを新しいプライベートウィンドウで開き、「無料ではじめる」から`/auth`へ移動し、登録、ログイン、ログアウトを順に確認してください。

## 7. ビルドとドライラン

```bash
pnpm exec vite build
pnpm exec wrangler deploy --dry-run
```

このプロジェクトでは、Viteの実出力先は`dist/public`です。ドライランで`env.DB`と`env.MEDIA_BUCKET`が表示されることを確認します。

## 8. デプロイ

```bash
pnpm exec wrangler deploy
```

デプロイはユーザーのCloudflareアカウントへ変更を加える操作です。まず`--dry-run`の結果とBindingsを確認し、問題がない場合に実行してください。デプロイ後は、Worker URLの`/api/health`、ログイン、D1への記録保存、R2画像保存、Stripe Checkout、Stripe Webhook、Cron通知を順にテストします。

## 注意点

特商法に基づく表記、利用規約、プライバシーポリシーの内容は、販売者情報・料金・解約方法・データ取扱いの実態と一致させてください。公開前に、必要に応じて行政書士・弁護士などの専門家へ確認を依頼してください。

Workers版のR2アップロードは、ファイル種別・1ファイル容量・ユーザーごとの枚数・総容量をサーバー側で制限します。画像変換・EXIF除去をCloudflare Workersで厳密に行う場合は、Workers互換のWASM画像処理を別途組み込み、変換後のバイト列だけをR2へ保存してください。現行Workersエントリは、まず対応形式と容量を検証してR2へ保存する移行版です。

## 9. 通知経路の切り替え

Manusプレビューでは既存のHeartbeat APIを利用できます。CloudflareへデプロイしたWorkerでは、`scheduled` handlerが同じ`runDailyCheer`ロジックを実行します。Cloudflare本番へ切り替えた後は、管理画面側のHeartbeatジョブを有効化せず、Cloudflare Cron Triggerだけを有効にしてください。これにより二重通知を防ぎます。

## 10. 検証状態

Cloudflare Bindingsのドライラン、Workers用認証コンテキスト、独自認証のハッシュ・登録・ログインテスト、保護リクエスト、Stripe実行時設定注入、scheduled通知の単体・スモークテストを確認済みです。本番では、`/auth`で新規登録した後に一度ログアウトし、同じメールアドレスでログインできること、誤パスワードが拒否されること、`/api/health`が200を返すことを確認してください。実際の本番URLへのデプロイと、Stripe DashboardのWebhook送信テストは、Cloudflareアカウントで`wrangler deploy`を実行した後に行ってください。

## 11. 「Unexpected token '<'」が表示される場合

新規登録時に`Unexpected token '<', "<!DOCTYPE ..." is not valid JSON`と表示される場合、登録APIではなくSPAの`index.html`が返っています。多くは、最新Workerが本番へ再デプロイされていない状態です。まず`pnpm exec vite build`の後に`pnpm exec wrangler deploy`を実行し、公開URLの`/auth`を新しいプライベートウィンドウで開き直してください。現在の画面はHTML応答を検知して日本語の接続案内を表示しますが、登録・ログインを利用するにはWorker最新版の反映が必要です。

確認の際は、ブラウザの開発者ツールで登録リクエストが`POST /api/auth/register`になっていること、レスポンスの`content-type`が`application/json`であることを確認します。`text/html`の場合は、Workerのデプロイ先・Worker名・`wrangler.jsonc`の`main: worker/index.ts`がWindows側の最新プロジェクトと一致しているかを確認してください。
