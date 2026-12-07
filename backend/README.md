# Backend · Paie confidentielle

Contrats, tests et déploiement du projet. Tout est expliqué dans le [README principal](../README.md).

```bash
npm install
npm test               # tests en local (chiffrement simulé)
npm run coverage       # couverture
npm run lint           # solhint, eslint, prettier
npm run deploy:sepolia # déploiement (après "npx hardhat vars set PRIVATE_KEY" et "INFURA_API_KEY")
npm run export-abi     # copie les ABI dans le front, après une modification des contrats
```

Basé sur le template [fhevm-hardhat-template](https://github.com/zama-ai/fhevm-hardhat-template) de Zama (licence
BSD-3-Clause-Clear, voir LICENSE).
