// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ILiddeRegistry {
    function owner(bytes32 node) external view returns (address);
    function resolver(bytes32 node) external view returns (address);
    function epoch(bytes32 node) external view returns (uint256);
    function setOwner(bytes32 node, address newOwner) external;
    function setSubnodeOwner(bytes32 parent, bytes32 label, address newOwner) external returns (bytes32);
    function setResolver(bytes32 node, address newResolver) external;
}
