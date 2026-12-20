# Datenbank: Backups & Wiederherstellung

Die Datenbank läuft auf Supabase (kostenlos). Damit du nicht von Supabase abhängig bist:

- **Schema als Code:** Alle Tabellen und Zugriffsregeln stehen in `supabase/migrations/`.
  Ein neues Projekt bekommt sie mit `supabase db push`.
- **Nächtliches Backup:** `.github/workflows/db-backup.yml` erstellt jede Nacht einen Postgres-Dump
  (Accounts + Spielstände) und legt ihn in deinem Google Drive im privaten Ordner
  **„AoC Datenbank-Backups“** ab. Die letzten 30 bleiben liegen.
- **Wach halten:** `.github/workflows/deploy.yml` ruft die Datenbank jede Nacht einmal auf.
  Sonst pausiert Supabase kostenlose Projekte nach 7 Tagen ohne Zugriffe.

## Backup von Hand auslösen

GitHub → Actions → „Datenbank-Backup → Google Drive“ → „Run workflow“.

## Wiederherstellen

Das Backup ist eine normale `.sql.gz`-Datei, die in jede Postgres-Datenbank passt.

In ein **neues, leeres** Supabase-Projekt (dort vorher *keine* Migrationen ausführen):

```bash
gunzip -c aoc-backup-JJJJ-MM-TT_HHMM.sql.gz | psql "postgresql://postgres.<ref>:<passwort>@<pooler-host>:5432/postgres"
```

Danach in GitHub die Secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` und `SUPABASE_DB_URL`
auf das neue Projekt umstellen und den Workflow „Build & Deploy“ einmal laufen lassen.

Teil 1 des Dumps enthält die Accounts (`auth.users`, mit Passwort-Hashes, keine Klartext-Passwörter).
Deshalb liegen Backups nie im öffentlichen Karten-Ordner.

## Secrets (GitHub → Settings → Secrets and variables → Actions)

| Secret | Inhalt |
|---|---|
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | öffentlicher Client-Key (publishable/anon) |
| `SUPABASE_DB_URL` | Postgres-Verbindung über den Session-Pooler, mit Passwort |
| `DRIVE_BACKUP_URL` | Web-App-URL des Apps Scripts `tools/drive-backup.gs` |
| `DRIVE_BACKUP_SECRET` | geheimer Wert, identisch mit `SECRET` im Apps Script |
