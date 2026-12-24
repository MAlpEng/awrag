-- Preise der awRAG-Plaene auf die Objekte im eigenen Stripe-Konto umstellen
-- (awrag.io, acct_1RuCGgKFYa9C6RsN, EUR). Spec: docs/payments/awrag-stripe-plans.md
--
-- Reine Datenmigration: kein Schema, kein delete, keine Limits/Features.
-- Idempotent: mehrfaches Ausfuehren setzt dieselben Werte.
--
-- Vorher (gemessen 2026-12-24):
--   professional | Professional | 10.00 USD | price_1StoK2KFYa9C6RsNWeMfWhyS | prod_TqLc6X0UhE6JJw
--   team         | Pro Plus     | 30.00 USD | price_1StoMrKFYa9C6RsNTFmWpi8t | prod_TqLghE6JM8uErO

begin;

update subscription_plans
   set name              = 'Free',
       price_monthly     = 0.00,
       currency          = 'EUR',
       stripe_price_id   = null,
       stripe_product_id = null,
       updated_at        = now()
 where slug = 'free';

update subscription_plans
   set name              = 'Pro',
       price_monthly     = 5.00,
       currency          = 'EUR',
       stripe_price_id   = 'price_1Upo9xKFYa9C6RsN9FIFWnSW',
       stripe_product_id = 'prod_VrXEhuvoJT4ikp',
       updated_at        = now()
 where slug = 'professional';

update subscription_plans
   set name              = 'Pro Plus',
       price_monthly     = 15.00,
       currency          = 'EUR',
       stripe_price_id   = 'price_1UpoAYKFYa9C6RsNw43tTZ3o',
       stripe_product_id = 'prod_VrXF5RMK66PqnA',
       updated_at        = now()
 where slug = 'team';

commit;
