# client SEO / onboarding

- `/` は検索向けのランディングコンテンツを表示し、`client/index.html` にもクロール可能なフォールバック文面を入れています。
- 初期設定（登録・ログイン）は `/onboarding`（互換で `/auth`）に分離しています。
- `/onboarding` は `noindex, nofollow` を付与し、既ログインユーザーは `/` へ戻します。
- ページ単位の title / description / canonical / OGP は `client/src/lib/seo.ts` の `usePageMeta` で調整できます。
