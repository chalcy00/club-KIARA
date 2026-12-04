# CLUB KIARA / Cloudflare Pages 再構築版
元のNext.js/Vinextプロジェクトの完全コピーではなく、HTML/CSS/JSとPages advanced mode Worker、D1で再構築。既存の申込データ、秘密情報、認証トークンは含まない。

## GitHub / Pages
1. ZIPを解凍し、直下の `public`、`migrations`、`README.md`、`wrangler.toml.example`、`tests`、`.gitignore` をGitHubの非公開リポジトリにアップロード。ZIP自体を置くだけでは動かない。PCの利用を推奨。
2. Cloudflare Pagesでリポジトリを選択。プロジェクト名 club-kiara、ブランチ main、フレームワークなし、ビルドコマンド空欄、出力ディレクトリ `public`。URLは名前の空き状況による。
3. Cloudflare D1で `club-kiara` データベースを作成。D1コンソールで `migrations/0001_initial.sql` のSQLを実行。Pagesの設定でD1バインディング `DB` を追加し、データベースを選択。再デプロイ。
4. 管理者認証: Cloudflare Zero Trust Accessで対象Pagesホストの `/admin/*` と `/api/admin/*` を保護するアプリケーション/ポリシーを作成し、許可メールアドレスを個別指定。必要なら `/admin` も対象にする。Pagesの設定で `ACCESS_TEAM_DOMAIN` (https://チーム名.cloudflareaccess.com)、`ACCESS_AUD` (AccessアプリのAUD)、`ADMIN_EMAIL` (許可メールをカンマ区切り) を環境変数として設定する。WorkerがJWT署名、発行元、対象、期限、メールを検証する。設定がない場合は管理APIは拒否する。Accessの利用可否・設定方法はアカウントで確認すること。pages.devでパス別Accessを構成できない場合は、独自ドメインまたは別認証方式が必要。公開申込のパスはAccessで保護しないこと。
5. 既存申込は旧管理画面からCSV等で安全にバックアップ。個人情報をGitHubに入れず、管理者がD1へ移行する。元の受付番号を維持する。CSV列の照合が必要なため自動インポートは同梱していない。
6. テスト: 1部/2部/両部と升あり・なし、確認・送信・再送、受付番号、管理者と非管理者のAPI、CSV、スマホ表示。テスト申込は本番配布前に削除。旧サイトはデータ照合と切替完了まで削除しない。

オンライン決済・自動メール送信なし。割引は各部に適用。会場は BAR ATHENA、東京都新宿区歌舞伎町2-14-8 メトロプラザビル２ 3F。

## CLIを利用する場合（任意）
`wrangler.toml.example` は参考。実際のDB IDを設定した `wrangler.toml` を作る場合はダッシュボード設定との整合性を確認する。`npx wrangler pages dev public` でローカル確認可能。Cloudflare上でのデプロイ・Access連携は未検証。
