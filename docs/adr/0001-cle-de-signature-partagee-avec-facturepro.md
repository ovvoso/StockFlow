# Clé de signature des licences partagée avec FacturePro

StockFlow vérifie ses licences avec la même clé publique RSA OVOSO TECH que FacturePro, parce qu'OVOSO License Manager émet les licences des deux produits avec une seule clé privée : une seule clé à protéger, et aucun changement dans License Manager. En contrepartie, une signature valide ne prouve pas à elle seule que la licence vise StockFlow ; le champ signé `product` doit valoir `stockflow`, sinon la licence est refusée, faute de quoi une licence FacturePro débloquerait StockFlow.

## Consequences

Changer de clé plus tard invaliderait toutes les licences déjà vendues des deux produits. Tout nouveau produit OVOSO qui réutilise cette clé doit lui aussi contrôler le champ `product`.
