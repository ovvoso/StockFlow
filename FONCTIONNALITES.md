# StockFlow — Fonctionnalités à Implémenter

> Idées classées par priorité : Haute / Moyenne / Bonus.
> Chaque fonctionnalité est réalisable sans changer la stack technique actuelle (Electron + React + SQLite).

---

## Priorité Haute — Impact Direct sur l'Usage Quotidien

### 1. Rendu de Monnaie dans le Mode Caisse (POS)
**Problème :** Le caissier doit calculer mentalement la monnaie à rendre.
**Solution :** Ajouter un champ "Montant reçu" dans le POS.
- Affichage en grand : "Monnaie à rendre : 2 500 F"
- Boutons rapides : +1000, +2000, +5000, +10000
- Très courant dans les caisses africaines (paiement en espèces dominant)

### 2. Export CSV / Excel
**Problème :** Le PDF n'est pas exploitable pour analyse (comptable, Excel).
**Solution :** Ajouter un export `.csv` pour Produits, Ventes, Achats, Clients.
- Bibliothèque légère : aucune, génération manuelle du CSV (virgule + guillemets)
- Fichier ouvert directement dans Excel ou LibreOffice

### 3. Tableau de Bord Analytique Avancé
**Ce qui manque dans le dashboard actuel :**
- Graphique en barres : Ventes par jour sur les 30 derniers jours
- Graphique en camembert : Répartition des ventes par catégorie
- Comparaison mois M vs mois M-1
- Top 10 produits les plus vendus (quantité et chiffre d'affaires)
- Bibliothèque recommandée : `recharts` (légère, compatible React)

### 4. Inventaire Physique par Scan
**Problème :** Pour faire un inventaire, il faut modifier chaque produit manuellement.
**Solution :** Un mode "Inventaire" dédié :
- Scanner ou taper le code-barres d'un produit
- Entrer la quantité réelle comptée
- Valider : le stock est ajusté automatiquement + écart enregistré dans le journal
- Export PDF de l'inventaire avec écarts

### 5. Gestion des Taxes (TVA)
**Problème :** Pas de gestion de TVA sur les ventes.
**Solution :**
- Paramètre global "Taux de TVA" dans les réglages (ex: 18%)
- Possibilité de marquer un produit comme "HT" ou "TTC"
- Affichage sur le ticket de caisse : Sous-total HT + TVA + Total TTC
- Impact sur le rapport PDF des ventes

---

## Priorité Moyenne — Valeur Ajoutée Significative

### 6. Programme de Fidélité Client
**Fonctionnement :**
- Chaque achat génère des points (ex: 1 F = 1 point)
- Seuil de récompense configurable (ex: 10 000 points = 500 F de remise)
- Affichage du solde de points dans la fiche client
- Utilisation des points comme mode de paiement partiel lors d'une vente
- Historique des points par client

### 7. Bon de Commande / Devis
**Fonctionnement :**
- Créer un devis (liste de produits + quantités + prix) sans modifier le stock
- Statuts : Brouillon / Envoyé / Confirmé / Annulé
- Convertir un devis accepté en vente en un clic
- Export PDF du devis avec logo et coordonnées boutique
- Numérotation automatique : DEV-2026-001

### 8. Alertes de Stock Configurables
**Extension du système de notifications existant :**
- Seuil d'alerte personnalisable par produit (déjà en DB, mais les notifications sont basiques)
- Récapitulatif quotidien des produits en rupture (notification au démarrage)
- Vue "Ruptures de stock" dédiée filtrant tous les produits à 0 ou sous le seuil

### 9. Historique des Prix d'un Produit
**Problème :** Impossible de savoir si le prix d'un produit a changé, ni quand.
**Solution :**
- Nouvelle table `price_history(product_id, old_price, new_price, changed_at, changed_by)`
- Enregistrement automatique à chaque modification de prix
- Affichage dans la fiche produit : timeline des prix
- Utile pour l'analyse de la marge dans le temps

### 10. Multi-Caissier avec Shift
**Problème :** Plusieurs caissiers se succèdent sur la même machine.
**Solution :**
- Concept de "shift" (quart de travail) : ouverture/fermeture de caisse
- À l'ouverture : saisir le fond de caisse de départ
- À la fermeture : total des ventes du shift + fond restant + écart
- Rapport de clôture PDF par caissier et par shift

### 11. Codes QR en Plus des Codes-Barres EAN-13
**Fonctionnement :**
- Option "Générer un QR Code" pour les produits sans code-barres standard
- QR Code encodant l'ID interne du produit
- Impression des étiquettes avec QR Code (bibliothèque `qrcode` légère)
- Compatible avec les scanners USB qui lisent les QR Codes

### 12. Impression Directe sur Imprimante Thermique 58mm / 80mm
**Problème actuel :** L'impression passe par la boîte de dialogue Windows.
**Solution :**
- Paramètre : largeur du ticket (58mm ou 80mm)
- Impression directe via `electron-printer` ou commandes ESC/POS
- Pas besoin d'aperçu : impression instantanée au bouton "Imprimer"

---

## Bonus — Fonctionnalités Avancées

### 13. Intégration Mobile Money (Wave, Orange Money, Free Money)
**Fonctionnement :**
- Mode de paiement "Mobile Money" dans le POS en plus des espèces
- Saisie du numéro de référence de la transaction
- Enregistrement du mode de paiement dans la vente
- Rapport : part des paiements cash vs Mobile Money

### 14. Gestion des Lots et Dates de Péremption
**Pour : épiceries, pharmacies, alimentation**
- Champ "Date de péremption" sur un lot de produits entrant
- Alerte automatique 30 jours avant péremption
- Méthode FIFO automatique (premier entré = premier sorti)
- Rapport des produits expirant dans les 30/60/90 jours

### 15. Application Mobile Compagnon (lecture seule)
**Fonctionnement :**
- L'app Electron expose une API REST locale (port configurable)
- Une app React Native ou PWA sur smartphone du gérant
- Consultation du stock, chiffre d'affaires du jour, alertes stock
- Pas de modification possible depuis le mobile (sécurité)

### 16. Synchronisation Multi-Postes (même réseau local)
**Pour : boutiques avec plusieurs caisses**
- Un poste "serveur" héberge la base de données SQLite
- Les autres postes "clients" se connectent via WebSocket local
- Synchronisation des ventes et du stock en temps réel
- Alternative légère à une architecture cloud (pas besoin d'internet)

### 17. Étiquettes avec Prix en Grand Format
**Extension du générateur d'étiquettes actuel :**
- Format "Prix de rayon" : prix très large, visible de loin
- Impression sur A4 avec 4 ou 6 étiquettes prix par feuille
- Personnalisation : logo, couleur, nom boutique

### 18. Rapport de Rentabilité par Produit
**Données déjà disponibles dans la BD :**
- Prix de vente, prix d'achat (cost_price) déjà enregistrés
- Rapport : marge brute par produit sur une période
- Ranking : top produits rentables vs produits peu rentables
- Calcul : CA, coût, marge unitaire, marge totale, marge %

### 19. Sauvegarde Automatique dans le Cloud (Google Drive / Dropbox)
**Extension du système de backup existant :**
- Paramètre OAuth pour connecter un compte Google Drive ou Dropbox
- Sauvegarde automatique quotidienne dans un dossier cloud
- Historique des 30 dernières sauvegardes cloud
- Restauration depuis le cloud en cas de panne machine

### 20. Mode Sombre Personnalisé (Couleur d'Accent)
**Amélioration cosmétique :**
- Sélecteur de couleur d'accent dans les paramètres (orange actuel, bleu, vert, violet...)
- La couleur choisie remplace `--accent` dans toutes les variables CSS
- Sauvegarde de la préférence dans les settings de la BD
- Donne une identité visuelle personnalisée à chaque boutique

---

## Résumé Priorisé

| # | Fonctionnalité | Priorité | Complexité | Impact |
|---|---------------|----------|------------|--------|
| 1 | Rendu de monnaie POS | Haute | Faible | Quotidien |
| 2 | Export CSV/Excel | Haute | Faible | Quotidien |
| 3 | Dashboard analytique avancé | Haute | Moyenne | Décision |
| 4 | Inventaire physique par scan | Haute | Moyenne | Mensuel |
| 5 | Gestion TVA | Haute | Moyenne | Légal |
| 6 | Programme fidélité client | Moyenne | Moyenne | Engagement |
| 7 | Bon de commande / devis | Moyenne | Moyenne | Commercial |
| 8 | Alertes stock avancées | Moyenne | Faible | Prévention |
| 9 | Historique des prix | Moyenne | Faible | Analyse |
| 10 | Multi-caissier avec shift | Moyenne | Élevée | Organisation |
| 11 | Codes QR | Moyenne | Faible | Praticité |
| 12 | Impression thermique directe | Moyenne | Élevée | Confort |
| 13 | Mobile Money | Bonus | Faible | Tendance |
| 14 | Gestion lots/péremption | Bonus | Élevée | Niche |
| 15 | App mobile compagnon | Bonus | Très élevée | Mobilité |
