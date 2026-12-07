// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {AggregatorV3Interface} from "./interfaces/AggregatorV3Interface.sol";
import {AutomationCompatibleInterface} from "./interfaces/AutomationCompatibleInterface.sol";

/// @title Paie confidentielle
/// @author Florent PENA
/// @notice L'employeur (owner) enregistre ses employés avec un salaire mensuel en euros, chiffré.
/// Au moment de la paie, le contrat lit le cours EUR/USD sur Chainlink, convertit chaque salaire
/// en dollars (toujours chiffré) et paie en cUSD, un token confidentiel ERC-7984.
/// Personne ne peut lire les montants sur la blockchain : seuls l'employeur, l'employé concerné
/// et l'auditeur (s'il y en a un) ont le droit de les déchiffrer.
/// @dev Les fonds de la paie (la trésorerie) sont les cUSD détenus par ce contrat.
/// L'employeur les dépose avec cUSD.wrap(adresseDuContratDePaie, montant).
contract ConfidentialPayroll is ZamaEthereumConfig, Ownable, AutomationCompatibleInterface {
    struct Employee {
        bool isActive;
        uint64 lastPaidAt; // date du dernier paiement (en clair, ce n'est pas un montant)
        euint64 salaryEur; // salaire mensuel en euros, 6 décimales, chiffré
        euint64 lastPayment; // dernier montant reçu en cUSD, 6 décimales, chiffré
    }

    /// @notice Salaire maximum : 50 000 € par mois (au-delà, le salaire est ramené à ce plafond)
    /// @dev Ce plafond évite que salaire x cours dépasse la taille max d'un euint64
    uint64 public constant MAX_SALARY_EUR = 50_000 * 10 ** 6;
    /// @notice Nombre maximum d'employés (chaque paiement chiffré coûte cher en calcul)
    uint256 public constant MAX_EMPLOYEES = 10;
    /// @notice Cours maximum accepté : 1 € = 2 $ (au-delà on considère que l'oracle est faux)
    uint256 public constant MAX_EUR_USD_PRICE = 2 * 10 ** 8;
    /// @dev Le feed Chainlink EUR/USD a 8 décimales
    uint8 private constant PRICE_DECIMALS = 8;
    uint64 private constant PRICE_PRECISION = 10 ** 8;

    IERC7984 public immutable token;
    AggregatorV3Interface public immutable priceFeed;

    mapping(address employee => Employee info) private employees;
    address[] private employeeList;

    address public auditor;
    uint256 public payPeriod; // temps entre deux paies, en secondes
    uint256 public nextPayDate; // date à partir de laquelle Chainlink Automation peut lancer la paie
    uint256 public maxPriceAge; // âge maximum du cours Chainlink accepté
    uint256 public payrollCount; // nombre de paies déjà faites

    event EmployeeAdded(address indexed employee);
    event EmployeeRemoved(address indexed employee);
    event SalaryUpdated(address indexed employee);
    event AuditorChanged(address indexed auditor);
    event PayrollExecuted(uint256 indexed payrollId, uint256 eurUsdPrice, uint256 employeesPaid);
    event TreasuryWithdrawn(address indexed to);
    event PayPeriodChanged(uint256 payPeriod);
    event MaxPriceAgeChanged(uint256 maxPriceAge);

    error InvalidAddress();
    error InvalidValue();
    error WrongPriceDecimals();
    error AlreadyEmployee();
    error NotEmployee();
    error TooManyEmployees();
    error NoEmployees();
    error InvalidPrice();
    error StalePrice();
    error PayDateNotReached();

    constructor(address _token, address _priceFeed, uint256 _payPeriod) Ownable(msg.sender) {
        if (_token == address(0) || _priceFeed == address(0)) revert InvalidAddress();
        if (_payPeriod == 0) revert InvalidValue();
        if (AggregatorV3Interface(_priceFeed).decimals() != PRICE_DECIMALS) revert WrongPriceDecimals();

        token = IERC7984(_token);
        priceFeed = AggregatorV3Interface(_priceFeed);
        payPeriod = _payPeriod;
        nextPayDate = block.timestamp + _payPeriod;
        // le cours EUR/USD n'est pas mis à jour le week-end, donc on accepte 3 jours
        maxPriceAge = 3 days;
    }

    // ::::::::::::::::::::::::::::: EMPLOYES ::::::::::::::::::::::::::::: //

    /// @notice Ajoute un employé avec son salaire mensuel en euros, chiffré dans le navigateur
    /// @param _employee adresse de l'employé
    /// @param _salaryEur salaire chiffré (6 décimales : 3 000 € = 3 000 000 000)
    /// @param _proof preuve qui accompagne la valeur chiffrée
    function addEmployee(address _employee, externalEuint64 _salaryEur, bytes calldata _proof) external onlyOwner {
        if (_employee == address(0)) revert InvalidAddress();
        if (employees[_employee].isActive) revert AlreadyEmployee();
        if (employeeList.length >= MAX_EMPLOYEES) revert TooManyEmployees();

        employees[_employee].isActive = true;
        employeeList.push(_employee);
        _setSalary(_employee, FHE.fromExternal(_salaryEur, _proof));

        emit EmployeeAdded(_employee);
    }

    /// @notice Change le salaire d'un employé
    function updateSalary(address _employee, externalEuint64 _salaryEur, bytes calldata _proof) external onlyOwner {
        if (!employees[_employee].isActive) revert NotEmployee();

        _setSalary(_employee, FHE.fromExternal(_salaryEur, _proof));

        emit SalaryUpdated(_employee);
    }

    /// @notice Retire un employé (il ne sera plus payé)
    function removeEmployee(address _employee) external onlyOwner {
        if (!employees[_employee].isActive) revert NotEmployee();

        employees[_employee].isActive = false;

        // on remplace l'employé par le dernier de la liste puis on supprime le dernier
        uint256 length = employeeList.length;
        for (uint256 i = 0; i < length; ++i) {
            if (employeeList[i] == _employee) {
                employeeList[i] = employeeList[length - 1];
                employeeList.pop();
                break;
            }
        }

        emit EmployeeRemoved(_employee);
    }

    /// @notice Donne à un auditeur le droit de déchiffrer les salaires et les paiements
    /// @dev Un droit de lecture déjà donné ne peut pas être retiré avec FHE :
    /// si on change d'auditeur, l'ancien garde l'accès aux anciennes valeurs, pas aux nouvelles.
    function setAuditor(address _auditor) external onlyOwner {
        auditor = _auditor;

        if (_auditor != address(0)) {
            uint256 length = employeeList.length;
            for (uint256 i = 0; i < length; ++i) {
                Employee storage employee = employees[employeeList[i]];
                FHE.allow(employee.salaryEur, _auditor);
                if (FHE.isInitialized(employee.lastPayment)) {
                    FHE.allow(employee.lastPayment, _auditor);
                }
            }
        }

        emit AuditorChanged(_auditor);
    }

    // ::::::::::::::::::::::::::::: PAIE ::::::::::::::::::::::::::::: //

    /// @notice L'employeur lance la paie quand il veut
    function runPayroll() external onlyOwner {
        _payAll();
    }

    /// @notice Chainlink Automation : dit si c'est le moment de payer
    function checkUpkeep(bytes calldata) external view override returns (bool upkeepNeeded, bytes memory) {
        upkeepNeeded = block.timestamp >= nextPayDate && employeeList.length > 0;
        return (upkeepNeeded, "");
    }

    /// @notice Chainlink Automation : lance la paie automatiquement quand la date est passée
    /// @dev Tout le monde peut appeler cette fonction, mais seulement après nextPayDate
    function performUpkeep(bytes calldata) external override {
        if (block.timestamp < nextPayDate) revert PayDateNotReached();
        _payAll();
    }

    /// @dev Paie tous les employés : salaire en euros x cours EUR/USD = montant en cUSD
    function _payAll() private {
        uint256 length = employeeList.length;
        if (length == 0) revert NoEmployees();

        uint256 price = _getValidPrice();
        ++payrollCount;
        nextPayDate = block.timestamp + payPeriod;

        for (uint256 i = 0; i < length; ++i) {
            address employeeAddress = employeeList[i];
            Employee storage employee = employees[employeeAddress];

            // calcul sur des valeurs chiffrées : (salaire x cours) / 10^8
            // le cours est en clair, seul le salaire est chiffré
            euint64 amountUsd = FHE.div(FHE.mul(employee.salaryEur, uint64(price)), PRICE_PRECISION);

            // le token doit avoir le droit d'utiliser ce montant chiffré pendant la transaction
            FHE.allowTransient(amountUsd, address(token));
            // attention : si la trésorerie est insuffisante, le token envoie 0 (sans revert)
            euint64 paid = token.confidentialTransfer(employeeAddress, amountUsd);

            employee.lastPayment = paid;
            employee.lastPaidAt = uint64(block.timestamp);
            _allowRead(paid, employeeAddress);
        }

        // l'employeur peut voir ce qu'il reste dans la trésorerie après la paie
        _shareTreasuryWithOwner();

        emit PayrollExecuted(payrollCount, price, length);
    }

    // ::::::::::::::::::::::::::::: TRESORERIE ::::::::::::::::::::::::::::: //

    /// @notice Donne à l'employeur le droit de déchiffrer le solde de la trésorerie
    /// @dev À appeler après un dépôt (wrap), car chaque mouvement crée un nouveau solde chiffré
    function shareTreasuryBalance() external onlyOwner {
        _shareTreasuryWithOwner();
    }

    /// @notice L'employeur récupère des cUSD de la trésorerie (montant chiffré)
    function withdrawTreasury(externalEuint64 _amount, bytes calldata _proof) external onlyOwner {
        euint64 amount = FHE.fromExternal(_amount, _proof);
        FHE.allowTransient(amount, address(token));
        token.confidentialTransfer(owner(), amount);
        _shareTreasuryWithOwner();

        emit TreasuryWithdrawn(owner());
    }

    // ::::::::::::::::::::::::::::: REGLAGES ::::::::::::::::::::::::::::: //

    /// @notice Change le temps entre deux paies automatiques (ex : 30 jours, ou 5 minutes pour la démo)
    function setPayPeriod(uint256 _payPeriod) external onlyOwner {
        if (_payPeriod == 0) revert InvalidValue();
        payPeriod = _payPeriod;
        nextPayDate = block.timestamp + _payPeriod;
        emit PayPeriodChanged(_payPeriod);
    }

    /// @notice Change l'âge maximum accepté pour le cours Chainlink
    function setMaxPriceAge(uint256 _maxPriceAge) external onlyOwner {
        if (_maxPriceAge == 0) revert InvalidValue();
        maxPriceAge = _maxPriceAge;
        emit MaxPriceAgeChanged(_maxPriceAge);
    }

    // ::::::::::::::::::::::::::::: LECTURE ::::::::::::::::::::::::::::: //

    /// @notice Dernier cours EUR/USD de Chainlink (8 décimales) et sa date, pour l'afficher dans le front
    function getEurUsdPrice() external view returns (uint256 price, uint256 updatedAt) {
        (, int256 answer, , uint256 updated, ) = priceFeed.latestRoundData();
        if (answer < 0) answer = 0;
        return (uint256(answer), updated);
    }

    function getEmployees() external view returns (address[] memory) {
        return employeeList;
    }

    function employeeCount() external view returns (uint256) {
        return employeeList.length;
    }

    function isEmployee(address _employee) external view returns (bool) {
        return employees[_employee].isActive;
    }

    /// @notice Salaire chiffré : tout le monde peut lire le "handle", mais seuls les ayants droit peuvent le déchiffrer
    function getSalary(address _employee) external view returns (euint64) {
        return employees[_employee].salaryEur;
    }

    /// @notice Dernier paiement chiffré et sa date
    function getLastPayment(address _employee) external view returns (euint64 amount, uint64 paidAt) {
        Employee storage employee = employees[_employee];
        return (employee.lastPayment, employee.lastPaidAt);
    }

    // ::::::::::::::::::::::::::::: INTERNE ::::::::::::::::::::::::::::: //

    /// @dev Plafonne le salaire, l'enregistre et donne les droits de lecture
    function _setSalary(address _employee, euint64 _salary) private {
        euint64 salary = FHE.min(_salary, MAX_SALARY_EUR);
        employees[_employee].salaryEur = salary;
        _allowRead(salary, _employee);
    }

    /// @dev Qui peut déchiffrer une valeur : ce contrat, l'employeur, l'employé et l'auditeur
    function _allowRead(euint64 _value, address _employee) private {
        FHE.allowThis(_value);
        FHE.allow(_value, owner());
        FHE.allow(_value, _employee);
        if (auditor != address(0)) {
            FHE.allow(_value, auditor);
        }
    }

    function _shareTreasuryWithOwner() private {
        euint64 balance = token.confidentialBalanceOf(address(this));
        if (FHE.isInitialized(balance)) {
            FHE.allow(balance, owner());
        }
    }

    /// @dev Lit Chainlink et vérifie que le cours est utilisable
    function _getValidPrice() private view returns (uint256) {
        (, int256 answer, , uint256 updatedAt, ) = priceFeed.latestRoundData();
        if (answer <= 0 || uint256(answer) > MAX_EUR_USD_PRICE) revert InvalidPrice();
        if (updatedAt + maxPriceAge < block.timestamp) revert StalePrice();
        return uint256(answer);
    }
}
