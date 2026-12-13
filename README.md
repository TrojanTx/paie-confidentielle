# Paie confidentielle

Projet final Alyra (Dev Blockchain, promo Marie Curie) · Florent PENA

Une DApp de paie on-chain où personne ne peut voir les salaires. L'employeur fixe les salaires en euros, ils sont chiffrés avec le FHE de Zama, et le contrat paie chaque employé en stablecoin confidentiel (cUSD) après avoir converti les euros en dollars avec l'oracle Chainlink EUR/USD.

- DApp en ligne : https://paie-confidentielle.netlify.app
- Vidéo de démo : https://drive.google.com/file/d/1Ly2ohAy8qC8xPsavGS5zPvOmC_Nortu-/view?usp=sharing
- Contrats sur Sepolia :
  - ConfidentialPayroll : [0x8574C6B57bd1A77c90390309759F4CF1481701ee](https://sepolia.etherscan.io/address/0x8574C6B57bd1A77c90390309759F4CF1481701ee)
  - ConfidentialUSD (cUSD) : [0xd2d6640a334151eeB79dE9263098767430c15a79](https://sepolia.etherscan.io/address/0xd2d6640a334151eeB79dE9263098767430c15a79)
  - MockUSDC : [0x0D4c255d88781B2f9448b5cb4504716b286cA8cc](https://sepolia.etherscan.io/address/0x0D4c255d88781B2f9448b5cb4504716b286cA8cc)

## Le problème

Sur une blockchain publique, tout le monde voit tout : qui est payé, combien, et quand. Aucune entreprise ne mettrait sa paie on-chain dans ces conditions.

Avec le FHE (chiffrement totalement homomorphe), le contrat peut faire des calculs sur des montants qui restent chiffrés. Il convertit et paie les salaires sans jamais les voir en clair. Seules les personnes autorisées peuvent déchiffrer un montant :

| Qui | Ce qu'il peut lire |
|---|---|
| L'employeur | Tous les salaires, tous les paiements, le solde de la trésorerie |
| Un employé | Son salaire, sa dernière paie et son solde cUSD, rien d'autre |
| L'auditeur (optionnel) | Tous les salaires et les paiements, pour un contrôle |
| Tout le monde | Les adresses des employés, les dates, et des valeurs chiffrées illisibles |

## Comment ça marche

1. L'employeur crée des USDC de test et les dépose dans la trésorerie de la paie. Ils deviennent des cUSD, dont le solde est chiffré.
2. Il ajoute un employé avec son salaire en euros. Le salaire est chiffré dans le navigateur avant d'être envoyé.
3. Au moment de la paie, le contrat lit le cours EUR/USD sur Chainlink et calcule `salaire x cours` sur la valeur chiffrée. Il envoie ensuite le résultat en cUSD à chaque employé.
4. L'employé se connecte, signe un message (sans gas) et déchiffre son salaire et son solde. Il peut retirer ses cUSD en USDC.

La paie peut être lancée à la main par l'employeur, ou par n'importe qui (un keeper comme Chainlink Automation) avec `performUpkeep`, une fois la date de paie passée.

## Les contrats

| Contrat | Rôle |
|---|---|
| `ConfidentialPayroll` | Le cœur du projet : employés, salaires chiffrés en euros, lecture de Chainlink, paie en cUSD |
| `ConfidentialUSD` (cUSD) | Token confidentiel ERC-7984 (OpenZeppelin `ERC7984ERC20Wrapper`) : 1 USDC déposé = 1 cUSD au solde chiffré |
| `MockUSDC` | Faux USDC public (ERC-20, 6 décimales) pour le testnet, que tout le monde peut créer |
| `MockV3Aggregator` | Faux price feed Chainlink, seulement pour les tests en local |

Sur Sepolia, le contrat de paie lit le vrai feed Chainlink EUR/USD : `0x1a81afB8146aeFfCFc5E50e8479e826E7D55b910` (8 décimales).

Le calcul de la paie, pour chaque employé :

```solidity
euint64 amountUsd = FHE.div(FHE.mul(employee.salaryEur, uint64(price)), PRICE_PRECISION);
```

Le cours est en clair, seul le salaire est chiffré. Le FHE de Zama ne sait diviser que par une valeur en clair, donc ça tombe bien.

## Sécurité et choix faits

- **Aucun montant en clair** : ni dans les variables publiques, ni dans les events (`EmployeeAdded`, `PayrollExecuted`… ne contiennent que des adresses, des dates ou le cours).
- **Droits de lecture (ACL Zama)** : chaque valeur chiffrée n'est lisible que par le contrat, l'employeur, l'employé concerné et l'auditeur.
- **Oracle vérifié** : la paie est refusée si le cours est à 0, négatif, supérieur à 2 $ (oracle faux) ou trop vieux (plus de 3 jours, car le marché des devises est fermé le week-end).
- **Pas de dépassement de `euint64`** : le salaire est plafonné à 50 000 € par mois (avec `FHE.min`, sans révéler s'il a été plafonné).
- **Coût limité** : 10 employés maximum, car chaque calcul chiffré coûte cher. Une paie de 10 employés coûte environ 3,9 millions de gas et passe sous la limite de calcul FHE.
- **Ownable d'OpenZeppelin** pour réserver les actions sensibles à l'employeur, et des erreurs personnalisées.
- **Chainlink Automation** : `performUpkeep` peut être appelé par n'importe qui, mais seulement après la date de paie, qui est repoussée à chaque paie.

Limites connues (je les assume pour un testnet) :

- Si la trésorerie ne suffit pas, le token ERC-7984 n'annule pas la transaction : il envoie 0 sans rien dire. C'est voulu par le standard, sinon un revert dirait à tout le monde que la trésorerie est vide. L'employeur doit vérifier le solde avant de payer.
- Un droit de lecture FHE ne peut pas être retiré. Si on change d'auditeur, l'ancien garde l'accès aux anciennes valeurs, mais pas aux nouvelles.
- Les dates de paie et le nombre d'employés restent publics. Seuls les montants sont cachés.

## Tests

36 tests sur les contrats, en local avec le mode « mock » de Zama (le chiffrement est simulé, donc pas besoin de Sepolia). Deux tests en plus vérifient le déploiement sur Sepolia.

| Fichier | % lignes | % branches | % fonctions |
|---|---|---|---|
| ConfidentialPayroll.sol | 100 | 100 | 100 |
| ConfidentialUSD.sol | 100 | 100 | 100 |
| MockUSDC.sol | 100 | 100 | 100 |
| **Total** | **100** | **100** | **100** |

Ce qui est testé : déploiement et paramètres, ajout, modification et retrait d'employés, droits de lecture (un employé ne peut pas lire le salaire d'un autre), conversion EUR → USD avec le cours, paie de 10 employés, trésorerie insuffisante, oracle invalide ou trop vieux, Chainlink Automation, auditeur, dépôt et retrait de la trésorerie, wrap, transfert et unwrap des cUSD.

Le front a aussi été testé de bout en bout dans un navigateur sur un nœud local : dépôt, ajout d'employés, paie, déchiffrement par chaque rôle et retrait des cUSD en USDC.

```bash
cd backend
npm install
npm test              # les tests
npm run coverage      # la couverture
```

## Lancer le projet

### 1. Déployer les contrats sur Sepolia

Il faut un wallet de test avec un peu de Sepolia ETH, et une clé Infura. Les secrets sont rangés par Hardhat, jamais dans le code :

```bash
cd backend
npm install
npx hardhat vars set PRIVATE_KEY        # clé privée du wallet de TEST, avec le 0x
npx hardhat vars set INFURA_API_KEY     # seulement la clé, pas l'URL entière
npx hardhat vars set ETHERSCAN_API_KEY  # optionnel, pour vérifier les contrats

npm run deploy:sepolia
```

À la fin, le script affiche les 3 adresses à mettre dans le front.

Pour vérifier les contrats sur Etherscan :

```bash
npx hardhat verify --network sepolia <adresse MockUSDC>
npx hardhat verify --network sepolia <adresse ConfidentialUSD> <adresse MockUSDC>
npx hardhat verify --network sepolia <adresse ConfidentialPayroll> <adresse ConfidentialUSD> 0x1a81afB8146aeFfCFc5E50e8479e826E7D55b910 2592000
```

Des tâches permettent aussi de tester en ligne de commande :

```bash
npx hardhat --network sepolia task:price                                   # cours EUR/USD
npx hardhat --network sepolia task:fund --amount 10000                     # remplit la trésorerie
npx hardhat --network sepolia task:add-employee --employee 0x... --salary 3000
npx hardhat --network sepolia task:run-payroll                             # lance la paie
npx hardhat --network sepolia task:my-salary --account 0                   # déchiffre ses montants
npm run test:sepolia                                                       # tests en ligne
```

### 2. Lancer le front

```bash
cd frontend
npm install
cp .env.example .env.local   # puis remplir les adresses et le project ID Reown
npm run dev
```

Le front utilise Next.js, RainbowKit, wagmi, viem, Tailwind et le SDK React de Zama (`@zama-fhe/react-sdk`). Il passe par le relayer de Zama sur Sepolia, qui ne demande pas de clé.

Mise en ligne sur Netlify : Base directory `frontend`, puis les mêmes variables `NEXT_PUBLIC_...` que dans `.env.local`. Le fichier `netlify.toml` est déjà prêt. Il faut aussi ajouter le domaine du site dans les « Allowed Domains » du projet Reown.

### 3. Paie automatique (checkUpkeep / performUpkeep)

Le contrat suit l'interface de Chainlink Automation : `checkUpkeep` dit si la date de paie est passée, et `performUpkeep` lance la paie. `performUpkeep` peut être appelé par n'importe qui (un keeper, un script, ou à la main depuis l'onglet « Write Contract » d'Etherscan), mais seulement après la date de paie.

Chainlink Automation est en cours de dépréciation (testnets depuis juin 2026) au profit de Chainlink Runtime Environment (CRE). Brancher un workflow CRE (déclencheur cron) est une évolution prévue.

## Organisation

```
backend/
  contracts/   ConfidentialPayroll, ConfidentialUSD, MockUSDC, mocks et interfaces Chainlink
  deploy/      script de déploiement (hardhat-deploy)
  tasks/       tâches pour tester en ligne de commande
  test/        tests (mock en local, et vérifications sur Sepolia)
frontend/
  app/         page et providers (wagmi, RainbowKit, SDK Zama)
  components/  trésorerie, employés, paie, espace employé
  hooks/       lecture du contrat et suivi des transactions
  lib/         adresses, ABI, formatage, messages d'erreur
```

Le backend part du template officiel de Zama (`fhevm-hardhat-template`). Il tourne sous Hardhat 2, avec le plugin FHEVM et hardhat-deploy.
