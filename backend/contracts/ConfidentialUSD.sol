// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
// solhint-disable-next-line max-line-length
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @title Confidential USD (cUSD)
/// @notice Token confidentiel ERC-7984 : les soldes et les montants des transferts sont chiffrés.
/// On dépose des USDC avec wrap() et on reçoit le même nombre de cUSD.
/// On récupère ses USDC avec unwrap() puis finalizeUnwrap() (déchiffrement en deux temps).
/// Tout le code vient d'OpenZeppelin (ERC7984ERC20Wrapper), on choisit juste le nom et le symbole.
contract ConfidentialUSD is ERC7984ERC20Wrapper, ZamaEthereumConfig {
    constructor(IERC20 usdc) ERC7984ERC20Wrapper(usdc) ERC7984("Confidential USD", "cUSD", "") {}
}
