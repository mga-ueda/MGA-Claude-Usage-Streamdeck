# MGA Claude Usage（Stream Deck プラグイン）

**MGA Claude Usage** は、Claude Code の使用量の上限に対する使用率を、Stream Deck の1つのキーに表示するプラグインです。

| 使用率が低いとき | 中くらい | 高いとき |
|:---:|:---:|:---:|
| <img src="docs/images/usage-low.svg" width="120" alt="使用率が低いとき"> | <img src="docs/images/usage.svg" width="120" alt="使用率が中くらいのとき"> | <img src="docs/images/usage-high.svg" width="120" alt="使用率が高いとき"> |

*数値は見本です。*

二重のドーナツで表示します。**外側のリング**が5時間枠、**内側のリング**が週次（7日）枠の使用率です。中央の数字は使用率（%）で、上が5時間枠、下が週次枠です。
キーを押すと更新します。押さなくても5分ごとに更新します。API の制限を避けるため、押しても10秒以内、画面の切り替えなどでは1分以内に、続けて取得することはありません。

## 必要なもの

- Stream Deck アプリ 7.1 以降（Windows 10 以降、macOS 12 以降）
- Claude Code のログイン情報が、このPCに保存されていること（下記）

### Claude Code のログイン情報について

このプラグインは、Claude Code にログインしたときに作られるログイン情報を読んで、使用率を取得します。**Claude Code の CLI が必須なのではなく、このログイン情報があれば動きます。**

- Windows: `%USERPROFILE%\.claude\.credentials.json`
- macOS: ログインキーチェーンの `Claude Code-credentials`

確実なのは、ターミナルで `claude` を起動して `/login` を実行する方法です。

- **ターミナル版（CLI）:** 想定している方法です。
- **VS Code / JetBrains の拡張、デスクトップアプリの Code タブ:** 上のログイン情報を作るかどうかは、確認できていません。ログイン情報が作られていれば動きますが、拡張やアプリだけで使っている場合は、動かないことがあります。その場合は、CLI で一度ログインしてください。
- **claude.ai（ブラウザ）やチャット用アプリだけの場合:** Claude Code のログイン情報がないので、動きません。

> **動作確認について:** Windows でのみ開発・確認しています。macOS 対応（キーチェーンからの読み取り）は未検証です。動作報告をいただけると助かります。

## インストール

1. Releases ページから `io.github.mga-ueda.claude-usage.streamDeckPlugin` をダウンロードして、ダブルクリックします（自分でビルドする場合は下の「ソースからビルド」を参照）。
2. 「MGA Claude Usage」カテゴリの **Usage** を、キーにドラッグします。

設定は不要です。Claude Code のログイン情報を、自動で読み取ります。

## 表示の意味

- リングと数字は、すべてオレンジ一色です。使用率が高くなっても色は変わりません。
- `No login` と出たら、Claude Code にログインしていません。`claude` を起動して `/login` を実行してください。
- `Re-login` と出たら、ログインが切れています。`claude` を起動してメッセージを1回送るか、`/login` をやり直してください。
- `Busy` と出たら、利用状況の API から「リクエストが多すぎる」（HTTP 429）と断られています。しばらく待てば、自動で戻ります。待っている間は、直前に取れた数字を表示し続けます。
- `Error` と、HTTP の番号が出たら、API が一時的に応答していません。しばらく待つか、キーを押してください。

## ⚠️ 使う前に必ずお読みください

- **Claude Code のログイン情報を読み、書き換えます。** Windows では `~/.claude/.credentials.json`、macOS ではキーチェーン（`Claude Code-credentials`）から、アクセストークンを読みます。トークンが切れたら、プラグインが自分で更新して、新しいトークンを `.credentials.json` に書き戻します（更新のたびにリフレッシュトークンが入れ替わるため、書き戻さないと Claude Code がログアウトされます）。macOS のキーチェーンへは書き込まず、更新は Claude Code に任せます。トークンの送信先は、`api.anthropic.com` と `platform.claude.com` だけです。
- **公開されていないエンドポイントを使っています**（`GET https://api.anthropic.com/api/oauth/usage` と、トークン更新用の `platform.claude.com/v1/oauth/token`）。Claude Code の `/usage` が使っているものと同じです。公式の API ではないので、予告なく変更・廃止されることがあります。サービスの利用規約で認められているとも限りません。自己責任でご利用ください。
- Anthropic、Elgato とは無関係で、各社の承認も受けていません。

## ソースからビルド

Node.js 20 以降が必要です（開発は 26 で行っています）。

```powershell
npm install
npm run build        # src/ を io.github.mga-ueda.claude-usage.sdPlugin/bin/plugin.js にバンドル
npm run typecheck
npm run pack         # .streamDeckPlugin ファイルを作成
```

開発中は、プラグインのフォルダを Stream Deck にリンクして、ビルドのたびに再読み込みします。

```powershell
npm run link
npm run restart
```

`npm run icons` で、キーとアクションの PNG アイコンを再生成できます。`npm run docs` で、README の見本画像を再生成できます。

## サードパーティ

Claude Code のログイン情報の扱いと、`User-Agent` ヘッダーの要件は、[saeedkolivand/claude-usage-streamdeck-plugin](https://github.com/saeedkolivand/claude-usage-streamdeck-plugin)（MIT）などの既存プラグインを参考にしています。

## ライセンス

コードは [MIT](LICENSE) です。

ただし、プラグインのアイコン（`imgs/plugin-icon*.png`）は MIT の対象外で、作者（mga-ueda）に権利があります。このアイコンを、他のプロジェクトで使うことはできません。フォークして配布する場合は、アイコンを差し替えてください。
