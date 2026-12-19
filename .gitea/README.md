# Gitea CI/CD

このディレクトリは misskey-bsky-fork の CI/CD を Gitea Actions 上で回すための workflow を集めている。

## 役割と起動条件

| Workflow | Trigger | 役割 |
|---|---|---|
| [upstream-sync.yml](workflows/upstream-sync.yml) | 毎日 18:00 UTC (= 03:00 JST)、手動 (`workflow_dispatch`) と bot の `/sync` | `github.com/misskey-dev/misskey` の `master` を fetch し、`bsky-integration` に rebase。`pnpm-lock.yaml`・`CHANGELOG.md`・`package.json` だけの conflict は [scripts/resolve-rebase-conflicts.py](scripts/resolve-rebase-conflicts.py) で自動解消して進め、lockfile を作り直す。それ以外の conflict なら `rebase --abort` して Gitea Issue を立て、workflow 全体は exit 1 で停止する。成功した場合は `git push --force-with-lease` で `bsky-integration` を更新する。 |
| [build-image.yml](workflows/build-image.yml) | `bsky-integration` への push と手動 | repo root の `Dockerfile` で container image を build、Gitea container registry に push する。tag は immutable な `<base_version>-bsky-<short_sha>` と rolling な `bsky-latest` の両方。 |

## 反映経路

1. `bsky-integration` に commit を push (手動 push でも upstream-sync 経由の自動 rebase でも)
2. 通常の push、または Actions による同期成功後の msjp-bot の固定コメント `/build-upstream` で `build-image.yml` が起動し、新 image を `git.msjp.pro/vtf/misskey-bsky-fork:bsky-latest` に上書き push
3. 本番ホストの `podman-auto-update.timer` (5 分間隔) が registry 上の digest 変化を検出し、`podman auto-update` が pull + container restart を実行
4. Misskey container の entrypoint は `pnpm migrate && pnpm start`、起動毎に migration を自動適用

deploy 側 (Quadlet + auto-update timer の override) は非公開の homelab-ops リポジトリで管理している。fork repo は image 生成までで責務終了。

## 必要な secrets / 権限

- **`upstream-sync.yml`**: `secrets.GITEA_TOKEN` のみ。Gitea Actions が自動発行する repo scope
  token で、`contents: write` (push) + `issues: write` (conflict 時 Issue 作成) を満たす。
- **`build-image.yml`**: `secrets.REGISTRY_TOKEN` (user 側で 1 度だけ手動登録)。
  Gitea の `GITEA_TOKEN` は repo scope のみで packages registry の push 権限を含まないため、
  `write:package` scope を持つ personal access token を repo の Actions secrets に登録する。
  登録手順と token の出所は非公開の運用メモ (homelab-ops `misskey/docs/OPS.md`) を参照。

## Trouble shooting

- **upstream-sync が conflict した**: msjp-bot が安定版を検知すると自動で `/sync` を依頼する。同期結果の `[upgrade-status] conflict issue=<番号> upstream=<短縮 SHA>`、または定期巡回で見つけた Actions 作成の競合 Issue を照合して、bot が `/claude resolve` を投稿する。これは [upstream-conflict.yml](workflows/upstream-conflict.yml) を呼び出す互換コマンド。専用 runner が rebase を進め、競合箇所を手元の Codex CLI で解消する。認証情報は手元の PC に置く。検証失敗時は push せず、競合ファイルと lockfile 以外の変更は承認待ちになる。作業を再開するには bot の進捗通知に「続けて」と返信する。fork は `CHANGELOG.md` を編集せず、独自の変更履歴は `CHANGELOG.fork.md` に書く (upstream の release のたびに conflict していたため、2026-11-12 に分離)。
- **build-image.yml で push 失敗**: registry login の token 権限不足の可能性。`REGISTRY_TOKEN` の user が repo + packages 権限を持つか確認する。
- **本番で image が更新されない**: 本番ホストの `podman-auto-update` timer の状態を確認する。確認コマンドは非公開の運用メモを参照。
