-- Retrato de saúde (BE-10): só agregados, sem dados pessoais. Local, com `db query --read-only`.
-- No remoto, o health-check.ts manda a mesma consulta numa transação read only (F-04).
select app.health_snapshot() as health;
