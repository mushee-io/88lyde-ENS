// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ILiddeRegistry} from "./interfaces/ILiddeRegistry.sol";
import {Namehash} from "./libraries/Namehash.sol";

/// @notice Phase I local prototype; not a production registrar.
contract LiddeRegistry is ILiddeRegistry {
    error Unauthorized();
    error ZeroOwner();
    error RootHandoverRequired();
    error InvalidRootNominee();
    address public pendingRootOwner;
    event RootOwnerProposed(address indexed nominee);

    mapping(bytes32 => address) public override owner;
    mapping(bytes32 => address) public override resolver;
    mapping(bytes32 => uint256) public override epoch;

    event OwnerChanged(bytes32 indexed node, address indexed newOwner, uint256 epoch);
    event ResolverChanged(bytes32 indexed node, address indexed newResolver);

    constructor(address rootOwner) {
        _setOwner(bytes32(0), rootOwner);
    }

    modifier onlyOwner(bytes32 node) {
        if (owner[node] != msg.sender) revert Unauthorized();
        _;
    }

    function setOwner(bytes32 node, address newOwner) external override onlyOwner(node) {
        if (node == bytes32(0)) revert RootHandoverRequired();
        _setOwner(node, newOwner);
    }

    /// @notice Root authority uses explicit two-step acceptance; no accidental one-step transfer.
    function proposeRootOwner(address nominee) external onlyOwner(bytes32(0)) {
        if (nominee == address(0) || nominee == address(this) || nominee == owner[bytes32(0)]) {
            revert InvalidRootNominee();
        }
        pendingRootOwner = nominee;
        emit RootOwnerProposed(nominee);
    }

    function cancelRootOwner() external onlyOwner(bytes32(0)) {
        delete pendingRootOwner;
        emit RootOwnerProposed(address(0));
    }

    function acceptRootOwner() external {
        if (msg.sender != pendingRootOwner) revert Unauthorized();
        delete pendingRootOwner;
        _setOwner(bytes32(0), msg.sender);
    }

    function setSubnodeOwner(bytes32 parent, bytes32 label, address newOwner)
        external
        override
        onlyOwner(parent)
        returns (bytes32 node)
    {
        node = Namehash.child(parent, label);
        _setOwner(node, newOwner);
    }

    function setResolver(bytes32 node, address newResolver) external override onlyOwner(node) {
        resolver[node] = newResolver;
        emit ResolverChanged(node, newResolver);
    }

    function _setOwner(bytes32 node, address newOwner) private {
        if (newOwner == address(0)) revert ZeroOwner();
        if (owner[node] == newOwner) return;
        owner[node] = newOwner;
        ++epoch[node];
        delete resolver[node];
        emit ResolverChanged(node, address(0));
        emit OwnerChanged(node, newOwner, epoch[node]);
    }
}
