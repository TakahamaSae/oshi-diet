# UIテーマ設計の調査メモ

## 参照した公開情報

- Wix, “The 11 biggest web design trends of 2026”: https://www.wix.com/blog/web-design-trends
  - 2026年の傾向として、Kawaii、自然・有機的な表現、触感的な重なり、誇張したタイポグラフィ、ドーパミンカラーなどを紹介。
  - かわいさ・遊び心を取り入れつつ、情報量が多くなりすぎて操作性を損なわないことが重要とされている。
- Adobe Express, “Design trends for 2026”: https://www.adobe.com/express/learn/blog/design-trends-2026
  - 明るく彩度の高い色、遊び心のある文字、オーガニックで不完全な表現、コラージュ・レイヤー、温かく人間中心の表現を紹介。
- Fiom合同会社, “Z世代が共感するデザイン完全ガイド”: https://fiom-llc.studio.site/column/CjsUMW8a
  - 淡色・くすみカラーとY2K・ネオンカラーの両極化、丸ゴシック・ピクセル系などフォントによる文化的なムード、直感的でタイパを意識したUX、推し活と自己表現への親和性を解説。

## 実装方針

上記を踏まえ、初期テーマはSakura、Lavender、Mint、Peach、Sky、Berryの6種類とし、淡色系を中心にアクセント色を変えられる設計にする。フォントはM PLUS Rounded 1c、Noto Sans JP、Zen Maru Gothicを選択肢にし、文字サイズと表示密度も変更可能にする。健康・金額・契約情報を扱うため、装飾性よりもコントラスト、読みやすさ、過度な比較を煽らない落ち着いた階層を優先する。

## 特商法表示の追加確認

消費者庁の「通信販売」および「通信販売広告Q&A」では、広告スペース等の事情がある場合、消費者から請求があったときに、必要事項を記載した書面または電子メール等を遅滞なく提供する旨を広告に表示する方法が説明されています。ただし、実際に請求時開示方式を利用できるか、対象となる表示項目、提供方法、料金・解約条件の表示方法は事業形態と販売条件によって確認が必要です。

- 消費者庁「通信販売」: https://www.no-trouble.caa.go.jp/what/mailorder/
- 消費者庁「通信販売広告Q&A」: https://www.no-trouble.caa.go.jp/qa/advertising.html
- 消費者庁「通信販売広告について」: https://www.no-trouble.caa.go.jp/what/mailorder/advertising.html
- 消費者庁「ガイドライン｜通信販売」: https://www.no-trouble.caa.go.jp/what/mailorder/guidelines.html

実装では、販売者名・所在地・電話番号を「請求があった場合、遅滞なく電子メール等で開示する」と明記し、請求先をWORKKIT.support@gmail.comへ統一する。料金は月額480円・年額4,800円とし、解約・返金条件は購入前に確認できるよう具体化する。法的な最終判断は専門家確認を要する。
