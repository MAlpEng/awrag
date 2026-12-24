-- Bucket `ragbox-docs` fuer den Self-Host-Stack anlegen.
--
-- Die App legt den Bucket nirgends selbst an; im gehosteten Betrieb war er
-- einmal von Hand in der Konsole erstellt worden. Ohne diese Zeile scheitert
-- jeder Upload mit "Bucket not found", und zwar erst nach dem Login, was die
-- Ursache gut versteckt.
--
-- Idempotent: on conflict do nothing. Pruefsummen-Buchfuehrung des Runners
-- verhindert den zweiten Lauf ohnehin; die Anweisung ist zusaetzlich sicher,
-- falls jemand sie einzeln ausfuehrt.
--
-- Voraussetzung: Schema `storage` existiert (storage-api legt es beim Start an).
-- Der Compose-Migrationsdienst wartet deshalb auf den Storage-Healthcheck.

insert into storage.buckets (id, name, public)
values ('ragbox-docs', 'ragbox-docs', false)
on conflict (id) do nothing;
