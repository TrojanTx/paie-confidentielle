// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/// @notice Interface Chainlink Automation (copie de l'interface officielle AutomationCompatibleInterface)
interface AutomationCompatibleInterface {
    /// @notice Appelée hors chaîne par les noeuds Chainlink pour savoir s'il faut agir
    function checkUpkeep(bytes calldata checkData) external returns (bool upkeepNeeded, bytes memory performData);

    /// @notice Appelée sur la chaîne par Chainlink quand checkUpkeep a répondu true
    function performUpkeep(bytes calldata performData) external;
}
