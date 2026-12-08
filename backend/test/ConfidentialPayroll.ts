import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { ConfidentialPayroll, ConfidentialUSD, MockUSDC, MockV3Aggregator } from "../types";
import {
  PAY_PERIOD,
  PRICE,
  Signers,
  cannotDecrypt,
  decrypt,
  deployAll,
  encrypt,
  fundTreasury,
  getSigners,
  toUnits,
} from "./helpers";

describe("ConfidentialPayroll", function () {
  let signers: Signers;
  let usdc: MockUSDC;
  let cusd: ConfidentialUSD;
  let feed: MockV3Aggregator;
  let payroll: ConfidentialPayroll;
  let cusdAddress: string;
  let payrollAddress: string;

  // l'employeur ajoute un employé avec un salaire en euros
  async function addEmployee(employee: string, salaryEur: bigint) {
    const input = await encrypt(payrollAddress, signers.owner, salaryEur);
    return payroll.connect(signers.owner).addEmployee(employee, input.handles[0], input.inputProof);
  }

  before(async function () {
    signers = await getSigners();
  });

  beforeEach(async function () {
    // ces tests utilisent le chiffrement simulé (mock), ils ne tournent pas sur Sepolia
    if (!fhevm.isMock) this.skip();
    ({ usdc, cusd, feed, payroll, cusdAddress, payrollAddress } = await deployAll());
  });

  describe("Déploiement", function () {
    it("enregistre le token, l'oracle, la période et l'employeur", async function () {
      expect(await payroll.token()).to.equal(cusdAddress);
      expect(await payroll.priceFeed()).to.equal(await feed.getAddress());
      expect(await payroll.payPeriod()).to.equal(PAY_PERIOD);
      expect(await payroll.maxPriceAge()).to.equal(3 * 24 * 60 * 60);
      expect(await payroll.owner()).to.equal(signers.owner.address);
    });

    it("refuse une adresse 0 ou une période à 0", async function () {
      const factory = await ethers.getContractFactory("ConfidentialPayroll");
      const feedAddress = await feed.getAddress();
      await expect(factory.deploy(ethers.ZeroAddress, feedAddress, PAY_PERIOD)).to.be.revertedWithCustomError(
        payroll,
        "InvalidAddress",
      );
      await expect(factory.deploy(cusdAddress, ethers.ZeroAddress, PAY_PERIOD)).to.be.revertedWithCustomError(
        payroll,
        "InvalidAddress",
      );
      await expect(factory.deploy(cusdAddress, feedAddress, 0)).to.be.revertedWithCustomError(payroll, "InvalidValue");
    });

    it("refuse un oracle qui n'a pas 8 décimales", async function () {
      const badFeed = await ethers.deployContract("MockV3Aggregator", [18, 1n]);
      const factory = await ethers.getContractFactory("ConfidentialPayroll");
      await expect(factory.deploy(cusdAddress, await badFeed.getAddress(), PAY_PERIOD)).to.be.revertedWithCustomError(
        payroll,
        "WrongPriceDecimals",
      );
    });
  });

  describe("Gestion des employés", function () {
    it("ajoute un employé, et lui seul (avec l'employeur) peut lire son salaire", async function () {
      await expect(addEmployee(signers.alice.address, toUnits(3000)))
        .to.emit(payroll, "EmployeeAdded")
        .withArgs(signers.alice.address);

      expect(await payroll.isEmployee(signers.alice.address)).to.equal(true);
      expect(await payroll.employeeCount()).to.equal(1);
      expect(await payroll.getEmployees()).to.deep.equal([signers.alice.address]);

      const salary = await payroll.getSalary(signers.alice.address);
      expect(await decrypt(salary, payrollAddress, signers.alice)).to.equal(toUnits(3000));
      expect(await decrypt(salary, payrollAddress, signers.owner)).to.equal(toUnits(3000));
      expect(await cannotDecrypt(salary, payrollAddress, signers.bob)).to.equal(true);
    });

    it("plafonne le salaire à 50 000 €", async function () {
      await addEmployee(signers.alice.address, toUnits(60000));
      const salary = await payroll.getSalary(signers.alice.address);
      expect(await decrypt(salary, payrollAddress, signers.alice)).to.equal(toUnits(50000));
    });

    it("refuse l'adresse 0, un doublon et un 11e employé", async function () {
      await expect(addEmployee(ethers.ZeroAddress, toUnits(1000))).to.be.revertedWithCustomError(
        payroll,
        "InvalidAddress",
      );

      await addEmployee(signers.alice.address, toUnits(1000));
      await expect(addEmployee(signers.alice.address, toUnits(1000))).to.be.revertedWithCustomError(
        payroll,
        "AlreadyEmployee",
      );

      // alice + 9 autres = 10 employés, le maximum
      for (let i = 0; i < 9; i++) {
        await addEmployee(signers.others[i].address, toUnits(1000));
      }
      await expect(addEmployee(signers.others[9].address, toUnits(1000))).to.be.revertedWithCustomError(
        payroll,
        "TooManyEmployees",
      );
    });

    it("seul l'employeur peut ajouter un employé", async function () {
      const input = await encrypt(payrollAddress, signers.bob, toUnits(1000));
      await expect(
        payroll.connect(signers.bob).addEmployee(signers.bob.address, input.handles[0], input.inputProof),
      ).to.be.revertedWithCustomError(payroll, "OwnableUnauthorizedAccount");
    });

    it("seul l'employeur peut modifier un salaire et retirer un employé", async function () {
      // 1. l'employeur ajoute Alice
      await addEmployee(signers.alice.address, toUnits(3000));

      // 2. Alice chiffre un nouveau salaire
      const input = await encrypt(payrollAddress, signers.alice, toUnits(5000));

      // 3. Alice essaie de changer son salaire : refusé
      await expect(
        payroll.connect(signers.alice).updateSalary(signers.alice.address, input.handles[0], input.inputProof),
      ).to.be.revertedWithCustomError(payroll, "OwnableUnauthorizedAccount");

      // 4. Alice essaie de se retirer de la liste : refusé
      await expect(payroll.connect(signers.alice).removeEmployee(signers.alice.address)).to.be.revertedWithCustomError(
        payroll,
        "OwnableUnauthorizedAccount",
      );
    });

    it("modifie le salaire d'un employé", async function () {
      await addEmployee(signers.alice.address, toUnits(3000));

      const input = await encrypt(payrollAddress, signers.owner, toUnits(3500));
      await expect(payroll.updateSalary(signers.alice.address, input.handles[0], input.inputProof))
        .to.emit(payroll, "SalaryUpdated")
        .withArgs(signers.alice.address);

      const salary = await payroll.getSalary(signers.alice.address);
      expect(await decrypt(salary, payrollAddress, signers.alice)).to.equal(toUnits(3500));
    });

    it("refuse de modifier le salaire de quelqu'un qui n'est pas employé", async function () {
      const input = await encrypt(payrollAddress, signers.owner, toUnits(3500));
      await expect(
        payroll.updateSalary(signers.bob.address, input.handles[0], input.inputProof),
      ).to.be.revertedWithCustomError(payroll, "NotEmployee");
    });

    it("retire un employé de la liste", async function () {
      await addEmployee(signers.alice.address, toUnits(3000));
      await addEmployee(signers.bob.address, toUnits(2000));

      await expect(payroll.removeEmployee(signers.alice.address))
        .to.emit(payroll, "EmployeeRemoved")
        .withArgs(signers.alice.address);

      expect(await payroll.isEmployee(signers.alice.address)).to.equal(false);
      expect(await payroll.getEmployees()).to.deep.equal([signers.bob.address]);
      await expect(payroll.removeEmployee(signers.alice.address)).to.be.revertedWithCustomError(payroll, "NotEmployee");
    });

    it("retire un employé qui n'est pas le premier de la liste", async function () {
      // 1. l'employeur ajoute Alice puis Bob
      await addEmployee(signers.alice.address, toUnits(3000));
      await addEmployee(signers.bob.address, toUnits(2000));

      // 2. l'employeur retire Bob (le deuxième de la liste)
      await expect(payroll.removeEmployee(signers.bob.address))
        .to.emit(payroll, "EmployeeRemoved")
        .withArgs(signers.bob.address);

      // 3. il ne reste qu'Alice, et Bob n'est plus employé
      expect(await payroll.getEmployees()).to.deep.equal([signers.alice.address]);
      expect(await payroll.isEmployee(signers.bob.address)).to.equal(false);
    });
  });

  describe("Paie", function () {
    beforeEach(async function () {
      await addEmployee(signers.alice.address, toUnits(3000));
      await addEmployee(signers.bob.address, toUnits(2000));
    });

    it("convertit les euros en cUSD avec le cours Chainlink et paie chaque employé", async function () {
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(10000));

      await expect(payroll.runPayroll()).to.emit(payroll, "PayrollExecuted").withArgs(1, PRICE, 2);

      // 3 000 € x 1,08 = 3 240 $   et   2 000 € x 1,08 = 2 160 $
      const aliceBalance = await cusd.confidentialBalanceOf(signers.alice.address);
      const bobBalance = await cusd.confidentialBalanceOf(signers.bob.address);
      expect(await decrypt(aliceBalance, cusdAddress, signers.alice)).to.equal(toUnits(3240));
      expect(await decrypt(bobBalance, cusdAddress, signers.bob)).to.equal(toUnits(2160));

      // bob ne peut pas voir le solde d'alice
      expect(await cannotDecrypt(aliceBalance, cusdAddress, signers.bob)).to.equal(true);

      // dernier paiement enregistré dans le contrat de paie
      const [lastPayment, paidAt] = await payroll.getLastPayment(signers.alice.address);
      expect(await decrypt(lastPayment, payrollAddress, signers.alice)).to.equal(toUnits(3240));
      expect(paidAt).to.be.greaterThan(0);
      expect(await payroll.payrollCount()).to.equal(1);

      // l'employeur voit ce qui reste : 10 000 - 3 240 - 2 160 = 4 600
      const treasury = await cusd.confidentialBalanceOf(payrollAddress);
      expect(await decrypt(treasury, cusdAddress, signers.owner)).to.equal(toUnits(4600));
    });

    it("paie 10 employés (le maximum) en une transaction, sans dépasser la limite de calcul FHE", async function () {
      // alice et bob sont déjà là : on en ajoute 8 autres à 1 000 €
      for (const other of signers.others.slice(0, 8)) {
        await addEmployee(other.address, toUnits(1000));
      }
      expect(await payroll.employeeCount()).to.equal(10);
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(20000));

      const tx = await payroll.runPayroll();
      const receipt = await tx.wait();
      console.log(`      gas pour 10 employés : ${receipt!.gasUsed}`);

      // le dernier employé a bien reçu 1 000 € x 1,08 = 1 080 cUSD
      const last = signers.others[7];
      const balance = await cusd.confidentialBalanceOf(last.address);
      expect(await decrypt(balance, cusdAddress, last)).to.equal(toUnits(1080));
    });

    it("si la trésorerie est insuffisante, l'employé reçoit 0 (pas de revert)", async function () {
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(1000));
      await payroll.runPayroll();

      const aliceBalance = await cusd.confidentialBalanceOf(signers.alice.address);
      expect(await decrypt(aliceBalance, cusdAddress, signers.alice)).to.equal(0n);
    });

    it("seul l'employeur peut lancer la paie à la main", async function () {
      await expect(payroll.connect(signers.alice).runPayroll()).to.be.revertedWithCustomError(
        payroll,
        "OwnableUnauthorizedAccount",
      );
    });

    it("refuse de payer sans employé", async function () {
      await payroll.removeEmployee(signers.alice.address);
      await payroll.removeEmployee(signers.bob.address);
      await expect(payroll.runPayroll()).to.be.revertedWithCustomError(payroll, "NoEmployees");
    });

    it("refuse un cours à 0 ou trop élevé", async function () {
      await feed.updateAnswer(0);
      await expect(payroll.runPayroll()).to.be.revertedWithCustomError(payroll, "InvalidPrice");

      await feed.updateAnswer(300_000_000n); // 1 € = 3 $ : pas crédible
      await expect(payroll.runPayroll()).to.be.revertedWithCustomError(payroll, "InvalidPrice");
    });

    it("refuse un cours trop vieux", async function () {
      const now = await time.latest();
      await feed.setUpdatedAt(now - 4 * 24 * 60 * 60); // il y a 4 jours
      await expect(payroll.runPayroll()).to.be.revertedWithCustomError(payroll, "StalePrice");
    });
  });

  describe("Chainlink Automation", function () {
    beforeEach(async function () {
      await addEmployee(signers.alice.address, toUnits(3000));
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(10000));
    });

    it("checkUpkeep dit false avant la date de paie, true après", async function () {
      const [before] = await payroll.checkUpkeep("0x");
      expect(before).to.equal(false);

      await time.increase(PAY_PERIOD);
      const [after] = await payroll.checkUpkeep("0x");
      expect(after).to.equal(true);
    });

    it("performUpkeep refuse de payer avant la date", async function () {
      await expect(payroll.performUpkeep("0x")).to.be.revertedWithCustomError(payroll, "PayDateNotReached");
    });

    it("performUpkeep paie après la date et repousse la prochaine paie", async function () {
      await time.increase(PAY_PERIOD);
      await feed.updateAnswer(PRICE); // le cours doit être récent

      // n'importe qui peut déclencher (c'est le rôle de Chainlink Automation)
      await expect(payroll.connect(signers.bob).performUpkeep("0x")).to.emit(payroll, "PayrollExecuted");

      const aliceBalance = await cusd.confidentialBalanceOf(signers.alice.address);
      expect(await decrypt(aliceBalance, cusdAddress, signers.alice)).to.equal(toUnits(3240));

      const now = await time.latest();
      expect(await payroll.nextPayDate()).to.equal(BigInt(now + PAY_PERIOD));
      const [needed] = await payroll.checkUpkeep("0x");
      expect(needed).to.equal(false);
    });
  });

  describe("Auditeur", function () {
    it("l'auditeur peut lire les salaires existants et les paiements suivants", async function () {
      await addEmployee(signers.alice.address, toUnits(3000));
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(10000));
      await payroll.runPayroll();

      const salary = await payroll.getSalary(signers.alice.address);
      expect(await cannotDecrypt(salary, payrollAddress, signers.auditor)).to.equal(true);

      await expect(payroll.setAuditor(signers.auditor.address))
        .to.emit(payroll, "AuditorChanged")
        .withArgs(signers.auditor.address);

      // salaire et dernier paiement déjà existants
      expect(await decrypt(salary, payrollAddress, signers.auditor)).to.equal(toUnits(3000));
      const [lastPayment] = await payroll.getLastPayment(signers.alice.address);
      expect(await decrypt(lastPayment, payrollAddress, signers.auditor)).to.equal(toUnits(3240));

      // nouvel employé ajouté après : l'auditeur le voit aussi
      await addEmployee(signers.bob.address, toUnits(2000));
      const bobSalary = await payroll.getSalary(signers.bob.address);
      expect(await decrypt(bobSalary, payrollAddress, signers.auditor)).to.equal(toUnits(2000));
    });

    it("on peut retirer l'auditeur (adresse 0)", async function () {
      await addEmployee(signers.alice.address, toUnits(3000));
      await payroll.setAuditor(signers.auditor.address);
      await payroll.setAuditor(ethers.ZeroAddress);
      expect(await payroll.auditor()).to.equal(ethers.ZeroAddress);

      // un nouveau salaire n'est plus partagé avec l'ancien auditeur
      await addEmployee(signers.bob.address, toUnits(2000));
      const bobSalary = await payroll.getSalary(signers.bob.address);
      expect(await cannotDecrypt(bobSalary, payrollAddress, signers.auditor)).to.equal(true);
    });
  });

  describe("Trésorerie", function () {
    it("l'employeur peut voir le solde de la trésorerie après un dépôt", async function () {
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(5000));
      const treasury = await cusd.confidentialBalanceOf(payrollAddress);
      expect(await cannotDecrypt(treasury, cusdAddress, signers.owner)).to.equal(true);

      await payroll.shareTreasuryBalance();
      expect(await decrypt(treasury, cusdAddress, signers.owner)).to.equal(toUnits(5000));
    });

    it("l'employeur peut récupérer des cUSD de la trésorerie", async function () {
      await fundTreasury(usdc, cusd, payrollAddress, signers.owner, toUnits(5000));

      const input = await encrypt(payrollAddress, signers.owner, toUnits(1500));
      await expect(payroll.withdrawTreasury(input.handles[0], input.inputProof))
        .to.emit(payroll, "TreasuryWithdrawn")
        .withArgs(signers.owner.address);

      const ownerBalance = await cusd.confidentialBalanceOf(signers.owner.address);
      expect(await decrypt(ownerBalance, cusdAddress, signers.owner)).to.equal(toUnits(1500));
      const treasury = await cusd.confidentialBalanceOf(payrollAddress);
      expect(await decrypt(treasury, cusdAddress, signers.owner)).to.equal(toUnits(3500));
    });

    it("seul l'employeur peut gérer la trésorerie et les réglages", async function () {
      // 1. Alice essaie de voir le solde de la trésorerie : refusé
      await expect(payroll.connect(signers.alice).shareTreasuryBalance()).to.be.revertedWithCustomError(
        payroll,
        "OwnableUnauthorizedAccount",
      );

      // 2. Alice essaie de vider la trésorerie : refusé (montant chiffré bidon)
      await expect(
        payroll.connect(signers.alice).withdrawTreasury(ethers.ZeroHash, "0x"),
      ).to.be.revertedWithCustomError(payroll, "OwnableUnauthorizedAccount");

      // 3. Alice essaie de changer l'âge max du cours Chainlink : refusé
      await expect(payroll.connect(signers.alice).setMaxPriceAge(3600)).to.be.revertedWithCustomError(
        payroll,
        "OwnableUnauthorizedAccount",
      );
    });

    it("shareTreasuryBalance ne fait rien si la trésorerie n'a jamais été remplie", async function () {
      await expect(payroll.shareTreasuryBalance()).to.not.be.reverted;
    });
  });

  describe("Réglages et lecture", function () {
    it("change la période de paie et l'âge max du cours", async function () {
      await expect(payroll.setPayPeriod(300)).to.emit(payroll, "PayPeriodChanged").withArgs(300);
      expect(await payroll.payPeriod()).to.equal(300);

      await expect(payroll.setMaxPriceAge(3600)).to.emit(payroll, "MaxPriceAgeChanged").withArgs(3600);
      expect(await payroll.maxPriceAge()).to.equal(3600);
    });

    it("refuse les valeurs à 0 et les appels qui ne viennent pas de l'employeur", async function () {
      await expect(payroll.setPayPeriod(0)).to.be.revertedWithCustomError(payroll, "InvalidValue");
      await expect(payroll.setMaxPriceAge(0)).to.be.revertedWithCustomError(payroll, "InvalidValue");
      await expect(payroll.connect(signers.alice).setPayPeriod(300)).to.be.revertedWithCustomError(
        payroll,
        "OwnableUnauthorizedAccount",
      );
      await expect(payroll.connect(signers.alice).setAuditor(signers.alice.address)).to.be.revertedWithCustomError(
        payroll,
        "OwnableUnauthorizedAccount",
      );
    });

    it("renvoie le cours EUR/USD (et 0 si l'oracle renvoie un prix négatif)", async function () {
      const [price, updatedAt] = await payroll.getEurUsdPrice();
      expect(price).to.equal(PRICE);
      expect(updatedAt).to.be.greaterThan(0);

      await feed.updateAnswer(-1);
      const [negative] = await payroll.getEurUsdPrice();
      expect(negative).to.equal(0);
    });
  });
});
